import fcntl
import hashlib
import io
import os
import stat
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import Mock

import publish

A, B, C = (c * 40 for c in "abc")


def bundle(sha=A, *, extras=None, omit="", css=b"body{}"):
    script = f"assets/main-{sha[:8]}.js"
    data = {
        "index.html": (f'<script type="module" src="/{script}"></script>'
                       '<link rel="stylesheet" href="/assets/main-12345678.css">'
                       '<link rel="icon" href="/assets/icon-12345678.svg">').encode(),
        script: sha.encode(),
        "assets/main-12345678.css": css,
        "assets/icon-12345678.svg": b"<svg/>",
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("assets/", b"")
        for name, content in data.items():
            if name != omit:
                archive.writestr(name, content)
        for name, content in (extras or {}).items():
            archive.writestr(name, content)
    return out.getvalue()


def packet(sha=A, data=None):
    if data is None:
        data = bundle(sha)
    return io.BytesIO(f"{sha} {hashlib.sha256(data).hexdigest()}\n".encode() + data)


class Publishing(unittest.TestCase):
    def test_pwa_assets(self):
        allowed = {
            "assets/pwa-manifest-0123456789ab.json": b"{}",
            "assets/pwa-maskable-512-0123456789ab.png": b"image",
            "assets/pwa-startup-1206x2622-0123456789ab.png": b"image",
        }
        _, files = publish.receive(packet(data=bundle(extras=allowed)))
        self.assertTrue(allowed.keys() <= files.keys())
        for name in ("assets/pwa-manifest.json", "assets/pwa-icon-512.png",
                     "assets/other-0123456789ab.png", "assets/pwa-icon-192-0123456789ab.json",
                     "assets/pwa-manifest-0123456789ab.png", "assets/pwa-startup-500x600-bad.png"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                publish.receive(packet(data=bundle(extras={name: b"unexpected"})))

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.site = self.root / "site"
        self.work = self.root / "work"
        self.site.mkdir()
        self.work.mkdir()
        self.health = Mock()
        self.app = publish.Publisher(self.site, self.work, self.health)

    def state(self, current, previous=None):
        for name, expected in (("current", current), ("previous", previous)):
            path = self.site / ("current" if name == "current" else "current/previous")
            if expected:
                if name == "current":
                    self.assertEqual(os.readlink(path), f"releases/{expected}")
                    path = path / "dist"
                else:
                    self.assertEqual(os.readlink(path), f"../{expected}/dist")
                self.assertEqual((path / f"assets/main-{expected[:8]}.js").read_text(), expected)
            else:
                self.assertFalse(os.path.lexists(path))
        self.assertEqual({p.name for p in (self.site / "releases").iterdir()},
                         set(filter(None, (current, previous))))

    def test_rotate_retry_and_rollback(self):
        self.app.publish(packet(A))
        self.state(A)
        self.app.publish(packet(B))
        self.app.publish(packet(B))
        self.state(B, A)
        self.app.publish(packet(C))
        self.state(C, B)
        self.app.rollback(C)
        self.state(B, C)
        with self.assertRaises(ValueError):
            self.app.rollback(C)
        self.state(B, C)
        self.app.publish(packet(C))
        self.state(C, B)

    def test_rollback_even_when_current_asset_is_missing(self):
        self.app.publish(packet(A))
        self.app.publish(packet(B))
        (self.site / "current/dist/assets/main-bbbbbbbb.js").unlink()
        self.app.rollback(B)
        self.assertEqual(os.readlink(self.site / "current"), f"releases/{A}")
        self.app.publish(packet(C))
        self.state(C, A)

    def test_health_failure_restores_both_links(self):
        def fail(files):
            self.assertEqual((self.site / "current/dist/index.html").read_bytes(), files["index.html"])
            raise RuntimeError("健康检查失败")

        self.health.side_effect = fail
        with self.assertRaises(RuntimeError):
            self.app.publish(packet())
        self.state(None)
        self.health.side_effect = None
        self.app.publish(packet(A))
        self.app.publish(packet(B))
        self.health.side_effect = fail
        for switch in (lambda: self.app.publish(packet(C)), lambda: self.app.rollback(B)):
            with self.assertRaises(RuntimeError):
                switch()
            self.state(B, A)

    def test_fingerprint_must_match_previous_even_after_gap(self):
        self.app.publish(packet(A))
        self.app.publish(packet(B))
        content = bundle(C, extras={"assets/main-aaaaaaaa.js": b"changed"})
        with self.assertRaises(ValueError):
            self.app.publish(packet(C, content))
        self.state(B, A)

    def test_interruption_restores_previous_pair(self):
        self.app.publish(packet(A))
        self.app.publish(packet(B))
        self.health.side_effect = KeyboardInterrupt
        with self.assertRaises(KeyboardInterrupt):
            self.app.publish(packet(C))
        self.state(B, A)
        self.health.side_effect = None
        self.app.rollback(B)
        self.state(A, B)

    def test_bad_release_never_switches(self):
        self.app.publish(packet())
        link = zipfile.ZipInfo("assets/link-12345678.js")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        for bad in (
            io.BytesIO(b"malformed\n"), io.BytesIO(packet(B).getvalue()[:-1]),
            packet(B, b"not zip"), packet(B, bundle(B, omit="index.html")),
            packet(B, bundle(B, omit="assets/icon-12345678.svg")),
            packet(B, bundle(B, omit="assets/main-bbbbbbbb.js")),
            packet(B, bundle(B, css=b"")), packet(A, bundle(B)),
            packet(B, bundle(B, extras={"../other": b"x"})),
            packet(B, bundle(B, extras={"assets/.env": b"x"})),
            packet(B, bundle(B, extras={link: b"/tmp"})),
            packet(B, bundle(B, css=b"colliding css")),
            packet(B, bundle(B, extras={"index.php": b"x"})),
        ):
            with self.subTest(data=bad), self.assertRaises(ValueError):
                self.app.publish(bad)
            self.state(A)
        self.assertFalse((self.root / "other").exists())
        self.health.assert_called_once()

    def test_unmanaged_directory_and_links_are_not_overwritten(self):
        self.app.publish(packet())
        other = self.root / "forest"
        other.mkdir()
        (other / "index.html").write_text("forest")
        (self.site / "releases" / B).symlink_to(other)
        with self.assertRaises(ValueError):
            self.app.publish(packet(B))
        (self.site / "current/previous").symlink_to(other)
        with self.assertRaises(ValueError):
            self.app.publish(packet(C))
        self.assertEqual((other / "index.html").read_text(), "forest")
        self.assertEqual(os.readlink(self.site / "current"), f"releases/{A}")

    def test_lock_excludes_parallel_publish_and_rollback(self):
        self.app.publish(packet(A))
        with (self.work / "deploy.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            with self.assertRaises(BlockingIOError):
                self.app.publish(packet(B))
            with self.assertRaises(BlockingIOError):
                self.app.rollback(A)
        self.state(A)
