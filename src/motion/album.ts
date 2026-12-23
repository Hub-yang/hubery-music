import { translate } from './geometry'
import { clamp, curve, mix, phase } from './timing'

const bias = 0.32

export function turnFraction(delta: number, steps: number, sideChange: number, count: number) {
  const fraction = 1 - Math.exp(-delta / 92)
  if (count !== 4 || !sideChange)
    return fraction
  // 四张反向翻页时，封套与换边界线相向移动。慢帧也要采到淡出区的中心。
  const travel = Math.abs(steps + bias * sideChange)
  return travel * fraction > 0.14
    ? 0.14 / travel
    : fraction
}

function wrap(i: number, count: number) {
  return ((i % count) + count) % count
}
export function nearby(center: number, count: number, radius: number) {
  const slots = Math.min(count, radius * 2 + 1)
  const start = center - Math.floor((slots - 1) / 2)
  return Array.from({ length: slots }, (_, i) => wrap(start + i, count))
}

// 偶数张的最远封套只出现一次，把换边的位置移到低透明度区间。
export function distance(offset: number, count: number, direction: number) {
  if (count <= 1)
    return 0
  const half = count / 2
  const shift = count % 2
    ? 0
    : bias * direction
  return offset - Math.floor((offset + half - shift) / count) * count
}

interface Anchor { x: number, y: number, h: number }
export function rack(small: Anchor, big: Anchor, width: number, shelf: number, margin: number, z: number, wide: boolean) {
  const f = curve(z)
  const arch = 4 * f * (1 - f)
  const fan = phase(z, 0.12, 0.97)
  const start = Math.min(small.h * (wide ? 0.96 : 0.973), shelf * (wide ? 0.687 : 0.63), 156)
  const end = Math.min(big.h * 0.81, width * (wide ? 0.285 : 0.613), 313)
  const size = mix(start, end, f)
  const x = mix(small.x - start * 0.087, big.x - end * 0.159, f)
  const y = mix(small.y - 1, big.y - 2, f) - arch * (wide ? 31 : 10)
  const mid = mix(small.x, big.x, f)
  const gap = mix(shelf * 0.5 + margin - start * 0.438, wide
    ? Math.min(width * 0.218, end * 0.86)
    : width * 0.403, fan)
  const spill = clamp((shelf * 0.5 + margin - 6) / start - 0.393, 0.26, 0.43)
  const diameter = mix(wide ? 32 : 27, wide ? 43 : 37, f)
  function pose(d: number, count: number, direction: number) {
    const a = Math.abs(d)
    const k = Math.min(1, a)
    const lead = 1 - phase(k, 0, 1)
    const far = clamp(a - 1)
    const offset = d * gap * (1 - far * 0.197 * fan)
    const rise = (k * mix(wide ? 0.109 : 0.079, 0.086, fan) + far * 0.074 * fan) * size
    const angle = d * mix(17, 10, fan) + (-2.8 * (1 - f) - arch * 3.5) * lead
    const lean = -(wide ? 15 : 13) * Math.sign(d) * k + arch * 5 * lead
    const scale = size / 288 * (1 - k * mix(0.265, 0.24, fan) - far * 0.165 * fan)
    const cx = mix(x, mid, 1 - lead) + offset
    const cy = y + rise + arch * k * 19
    const pull = lead * mix(spill, wide ? 0.525 : 0.422, phase(z, 0.06, 0.89))
    const seam = count / 2 + (count % 2
      ? 0
      : bias * direction * Math.sign(d))
    const opacity = phase((wide
      ? 1 + fan
      : 1) + 0.86 - a, 0, 0.86) * (1 - phase(a, seam - 0.3, seam))
    return {
      transform: `${translate(cx - 144, cy - 144, scale)} perspective(1160px) rotateZ(${angle}deg) rotateY(${lean}deg)`,
      disc: `translate3d(${pull * 100}%,${-lead * 1.35}%,0) rotate(${(f * 53 + 12) * lead}deg)`,
      opacity,
      scale,
      diameter,
      depth: Math.round(500 - a * 100),
    }
  }
  return { gap, x, y, f, arch, size, pose }
}
