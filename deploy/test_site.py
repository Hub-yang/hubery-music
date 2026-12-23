"""只启动隔离的回环 Nginx 和模拟曲库，不访问公网。"""

import http.client
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import publish
from test_publish import A, B, C, packet

HERE = Path(__file__).resolve().parent
TRACKS = "/public/v1/music/tracks"
QUERY = "?page=1&pageSize=100&snapshot=new"
ID = "a" * 64


class Catalog(BaseHTTPRequestHandler):
    def do_GET(self):
        self.server.requests.append((self.path, self.headers))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Lyrics-Index", "partial")
        self.end_headers()
        self.wfile.write(b'{"items":[]}')

    def log_message(self, *_):
        pass


class Site(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.site = base / "site"
        self.work = base / "work"
        self.site.mkdir()
        self.work.mkdir()
        (base / "logs").mkdir()
        music = base / "music"
        music.mkdir()
        shutil.copy(HERE / "music-site.conf", music)
        shutil.copy(HERE / "access.conf", music)
        if self._testMethodName == "test_deny":
            policy = music / "access.conf"
            policy.write_text(policy.read_text().replace("allow 127.0.0.1;", "allow 192.0.2.1;"))

        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        api = HTTPServer(("127.0.0.1", 0), Catalog)
        self.addCleanup(api.server_close)
        self.requests = api.requests = []
        threading.Thread(target=api.serve_forever, args=(0.03,), daemon=True).start()
        self.addCleanup(api.shutdown)
        # 仅替换监听、证书与站点根目录，加载正式 location 和访问策略。
        server = (HERE / "music.conf").read_text()
        server = server.replace("listen 443 ssl;", f"listen 127.0.0.1:{self.port};")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.http_port = sock.getsockname()[1]
        server = server.replace("listen 80;", f"listen 127.0.0.1:{self.http_port};")
        server = server.replace("include music/tls.conf;", "")
        server = server.replace(str(publish.SITE), str(self.site))
        (base / "nginx.conf").write_text(f"""
            daemon off;
            master_process off;
            pid logs/nginx.pid;
            error_log logs/error.log;
            events {{}}
            http {{
                access_log logs/access.log;
                client_body_temp_path body;
                proxy_temp_path proxy;
                fastcgi_temp_path fastcgi;
                uwsgi_temp_path uwsgi;
                scgi_temp_path scgi;
                upstream qiniu_music {{ server 127.0.0.1:{api.server_port}; }}
                {server}
            }}
        """)
        command = [os.getenv("NGINX_BIN", "nginx"), "-p", str(base), "-c", "nginx.conf", "-e", "stderr"]
        subprocess.run(command + ["-t"], check=True)
        nginx = subprocess.Popen(command)
        self.addCleanup(nginx.wait, timeout=5)
        self.addCleanup(nginx.terminate)
        for _ in range(100):
            try:
                self.get("/missing")
                break
            except ConnectionRefusedError:
                time.sleep(0.02)
        else:
            self.fail("隔离 Nginx 未就绪")
        self.app = publish.Publisher(self.site, self.work, self.check_files)
        self.base = base

    def get(self, path, method="GET", **headers):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            conn.request(method, path, headers={"Host": publish.DOMAIN, **headers})
            response = conn.getresponse()
            return response.status, response.headers, response.read()
        finally:
            conn.close()

    def check_files(self, files):
        for name, content in files.items():
            status, headers, body = self.get("/" if name == "index.html" else "/" + name)
            self.assertEqual(status, 200)
            self.assertEqual(body, content)
            self.assertIn("no-cache" if name == "index.html" else "immutable", headers["Cache-Control"])

    def test_redirect(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.http_port, timeout=3)
        self.addCleanup(conn.close)
        conn.request("GET", "/?test=1", headers={"Host": publish.DOMAIN})
        result = conn.getresponse()
        self.assertEqual(result.status, 308)
        self.assertEqual(result.headers["Location"], "https://music.huberyyang.site/?test=1")

    def test_static(self):
        self.app.publish(packet(A))
        self.app.publish(packet(B))
        previous = "/assets/main-aaaaaaaa.js"
        self.assertEqual(self.get(previous)[2], A.encode())
        self.assertIn("immutable", self.get(previous)[1]["Cache-Control"])
        self.assertIn("no-cache", self.get("/index.html")[1]["Cache-Control"])
        self.app.publish(packet(C))
        self.app.rollback(C)
        for path in (previous, "/assets/gone.js", "/internal/v1/music/tracks", "/api/music", "/.env"):
            status, headers, _ = self.get(path)
            self.assertEqual(status, 404, path)
            self.assertEqual(headers["Cache-Control"], "no-store", path)
        self.assertEqual(self.get("/assets/main-cccccccc.js")[2], C.encode())

    def test_failed_release_keeps_two_known_versions_readable(self):
        self.app.publish(packet(A))
        self.app.publish(packet(B))

        def reject(files):
            self.check_files(files)
            for sha in (A, B):
                self.assertEqual(self.get(f"/assets/main-{sha[:8]}.js")[2], sha.encode())
            raise RuntimeError("模拟切换失败")

        self.app.check = reject
        with self.assertRaises(RuntimeError):
            self.app.publish(packet(C))
        self.assertEqual(self.get("/assets/main-aaaaaaaa.js")[2], A.encode())
        self.assertEqual(self.get("/assets/main-cccccccc.js")[0], 404)

    def test_public_contract(self):
        for path in (TRACKS + QUERY, TRACKS + "/" + ID):
            status, headers, _ = self.get(path, Cookie="private", Authorization="private", Origin="private")
            self.assertEqual(status, 200)
            self.assertEqual(headers["X-Lyrics-Index"], "partial")
            self.assertEqual(headers["Cache-Control"], "no-store")
            url, forwarded = self.requests[-1]
            self.assertEqual(url, path)
            self.assertEqual(forwarded["Host"], "localhost")
            self.assertEqual(forwarded["X-Forwarded-Proto"], "http")
            for key in ("Authorization", "Cookie", "Origin"):
                self.assertNotIn(key, forwarded)
        for path in (TRACKS + "/" + ID + "/download", TRACKS + "/short", TRACKS + "/",
                     TRACKS.replace("tracks", "%74racks"), "/" + TRACKS, "/internal/../" + TRACKS[1:]):
            self.assertEqual(self.get(path)[0], 404, path)
        for method in ("HEAD", "POST", "PUT", "DELETE"):
            self.assertEqual(self.get(TRACKS, method)[0], 405)
        self.assertEqual(len(self.requests), 2)
        self.assertNotIn("snapshot=new", (self.base / "logs/access.log").read_text())

    def test_deny(self):
        for path in ("/", "/assets/main-aaaaaaaa.js", TRACKS + QUERY):
            self.assertEqual(self.get(path)[0], 403)
        self.assertFalse(self.requests)

    def test_real_build(self):
        archive = Path(os.environ.get("MUSIC_ARCHIVE", "music.zip"))
        self.app.publish(packet(A, archive.read_bytes()))
        self.assertIn(b"Hubery Music", self.get("/")[2])
