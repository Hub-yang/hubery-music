import { clamp, mix, phase } from './timing'

const tau = 2 * Math.PI
const rainbow = [
  '#a897e900',
  '#b39ae5b0',
  '#85bafbd9',
  '#84dacae3',
  '#fae9a6ee',
  '#ffc599db',
  '#ffa299b8',
  '#ff9a9500',
]

function afterRain(g: CanvasRenderingContext2D, w: number, h: number, life: number, intensity: number) {
  if (life < 0 || life >= 1.86)
    return
  const radius = w * 0.54
  g.save()
  g.translate(w * 0.545, h * 0.687)
  g.scale(1, h * 0.653 / radius)
  const width = radius * 0.069
  const arc = g.createRadialGradient(0, 0, radius - width, 0, 0, radius)
  rainbow.forEach((color, i) => arc.addColorStop(i / 7, color))
  g.strokeStyle = arc
  g.lineWidth = width * 1.02
  const start = Math.PI * 1.17
  const angle = start + 0.807 * Math.PI * clamp(life / 0.72)
  const edge = Math.max(start, angle - 0.23)
  const alpha = intensity * phase(life, 0, 0.34) * (1 - phase(life, 0.82, 1.86))
  g.globalAlpha = alpha
  g.beginPath()
  g.arc(0, 0, radius - width / 2, start, edge)
  g.stroke()
  for (let j = 0; j < 26; j++) {
    g.globalAlpha = alpha * (1 - j / 26)
    g.beginPath()
    g.arc(0, 0, radius - width / 2, mix(edge, angle, j / 26), mix(edge, angle, (j + 1) / 26) + 0.0015)
    g.stroke()
  }
  g.restore()
}

export function createWeather(g: CanvasRenderingContext2D, veil: CanvasRenderingContext2D, initial: number) {
  const particles = Array.from({ length: 162 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
    Math.random(),
  ] as const)
  const weights = [0, 1, 2, 3].map(i => Number(i === initial))
  let sky = initial
  let since = -10
  let origin = { x: 0, y: 0 }
  let cleared = true
  let showArc = false
  function change(next: number, now: number, point: typeof origin) {
    showArc = sky === 1 && next === 0
    since = now
    sky = next
    origin = point
    cleared = false
  }

  function ripple(w: number, h: number, elapsed: number, dark: boolean) {
    if (cleared)
      return
    veil.clearRect(0, 0, w, h)
    if (elapsed >= 0.84) {
      cleared = true
      return
    }
    const { x, y } = origin
    const p = clamp(elapsed / 0.84)
    const r = Math.hypot(w - x, Math.max(y, h - y)) * (0.025 + 0.99 * (1 - (1 - p) ** 2.08))
    const tone = [
      '#ffe2ab',
      '#b6e4d6',
      '#e7f6ff',
      '#d7cef1',
    ][sky]!
    const wash = veil.createRadialGradient(x, y, 0, x, y, r)
    wash.addColorStop(0, `${tone}00`)
    wash.addColorStop(0.52, `${tone}07`)
    wash.addColorStop(0.79, `${tone}31`)
    wash.addColorStop(0.93, `${tone}0d`)
    wash.addColorStop(1, `${tone}00`)
    veil.globalAlpha = phase(p, 0, 0.12) * (1 - phase(p, 0.41, 1)) * (dark ? 0.76 : 0.97)
    veil.fillStyle = wash
    veil.fillRect(0, 0, w, h)
    veil.fillStyle = sky === 0 || sky === 3
      ? '#fff7d2'
      : 'white'
    for (let i = 0; i < (w >= 700
      ? 51
      : 24); i++) {
      const [a, b, size, lag] = particles[i]!
      const q = clamp((p - lag * 0.16) / 0.835)
      if (!q || q === 1)
        continue
      const reach = (1 - (1 - q) ** 2.2) * Math.min(w, 970) * (0.16 + b * 0.73)
      const cx = x + Math.cos(tau * a) * reach
      const cy = y + Math.sin(tau * a) * reach + q * (sky === 1
        ? 110
        : sky === 2
          ? 64
          : -56)
      veil.globalAlpha = Math.sin(q * Math.PI) * (0.33 + 0.58 * lag)
      veil.beginPath()
      veil.ellipse(cx, cy, 0.48 + 1.67 * size, sky === 1
        ? 4
        : 1.8, 0.28, 0, tau)
      veil.fill()
    }
  }
  function glow(x: number, y: number, r: number, rgb: string, strength: number) {
    const gradient = g.createRadialGradient(x, y, 0, x, y, r)
    gradient.addColorStop(0, `rgba(${rgb},${strength})`)
    gradient.addColorStop(0.48, `rgba(${rgb},${strength * 0.45})`)
    gradient.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = gradient
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function draw(w: number, h: number, time: number, dt: number, dark: boolean, pulse: number, quality: number) {
    for (let i = 0; i < 4; i++) {
      weights[i] = mix(weights[i]!, Number(i === sky), 1 - Math.exp(-dt * (sky === 0 && i === 1
        ? 9.6
        : 7.8)))
    }
    const [sun = 0, rain = 0, snow = 0, night = 0] = weights
    const life = time - since
    g.clearRect(0, 0, w, h)
    ripple(w, h, life, dark)
    if (sun > 0.01) {
      const x = w * (0.67 + Math.sin(time * 0.085) * 0.06)
      const y = h * (0.04 + (1 - sun) * 0.27)
      g.globalAlpha = sun
      glow(x, y, w * 0.34, dark ? '252,195,111' : '255,218,146', dark ? 0.115 : 0.35)
      glow(x, y, w * 0.135, '255,255,231', dark ? 0.28 : 0.72)
      g.save()
      g.translate(x, y)
      g.rotate(0.15 + 0.3 * Math.sin(time * 0.12))
      const beam = g.createRadialGradient(0, 0, 0, 0, 0, h * 1.4)
      beam.addColorStop(0, dark ? '#ffe5be10' : '#fffeec46')
      beam.addColorStop(1, '#fff0')
      g.fillStyle = beam
      for (let i = 0; i < 7; i++) {
        g.rotate(0.25 + 0.023 * i)
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(h * 1.6, 0)
        g.lineTo(h * 1.6, 16 + i * 10)
        g.fill()
      }
      g.restore()
      if (showArc)
        afterRain(g, w, h, life, sun * (dark ? 0.35 : 0.48))
    }
    if (night > 0.01) {
      g.globalAlpha = night * 0.62
      const x = w * (0.52 + 0.22 * Math.cos(time * 0.15))
      glow(x, h * 0.07, w * 0.59, '173,154,206', dark ? 0.17 : 0.12)
      glow(w - x, h * 0.95, w * 0.6, '154,188,209', 0.11 + pulse * 0.048)
      const p = (time % 8) / 1.8
      if (p < 1) {
        const sx = w * (1 - p * 0.56)
        const sy = p * 170
        const tail = g.createLinearGradient(sx, sy, sx + 110, sy - 47)
        tail.addColorStop(0, 'white')
        tail.addColorStop(1, '#ffffff00')
        g.strokeStyle = tail
        g.lineWidth = 1.4
        g.beginPath()
        g.moveTo(sx, sy)
        g.lineTo(sx + 110, sy - 47)
        g.stroke()
      }
    }
    for (let i = 0; i < particles.length * quality; i++) {
      const [a, b, r, s] = particles[i]!
      const base = a * w
      if (rain > 0.01) {
        const y = (b * h + time * (296 + 255 * r)) % (h + 35) - 25
        const x = (base + w - y * 0.2) % w
        g.globalAlpha = rain * (0.14 + s * 0.38)
        g.lineWidth = 0.6 + r
        g.strokeStyle = dark ? '#b5d8ff' : '#f4fdff'
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x - 3 * r - 1, y + 6 + 14 * r)
        g.stroke()
        if (i < 14) {
          const p = (r + time * 0.53) % 1
          g.globalAlpha = rain * (1 - p) * 0.58
          g.beginPath()
          g.ellipse(base, (0.7 + b * 0.3) * h, 2 + p * 34, 1 + p * 5, 0, 0, tau)
          g.stroke()
        }
      }
      if (snow > 0.01) {
        g.globalAlpha = snow * (0.39 + 0.53 * s)
        g.fillStyle = 'white'
        g.beginPath()
        g.arc(base + 19 * Math.sin(time * 0.7 + b * 18), (b * h + time * (18 + 33 * r)) % (h + 12) - 6, r * 2.13 + 0.63, 0, tau)
        g.fill()
      }
      if (night > 0.01 || a < 0.18) {
        g.globalAlpha = clamp((night + 0.56 * sun + 0.1) * (0.5 + 0.41 * Math.sin(time * (0.65 + s) + r * 12) + pulse * 0.18))
        g.fillStyle = r > 0.74
          ? '#ffdf9f'
          : 'white'
        g.beginPath()
        g.arc(base + Math.sin(time * 0.27 + b * 17) * 8, (b * h + h - time * 3 % h) % h, 0.47 + r * 1.64, 0, tau)
        g.fill()
      }
    }
  }
  return { change, draw }
}
