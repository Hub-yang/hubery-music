export function clamp(value: number, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value))
}
export function mix(a: number, b: number, progress: number) {
  return a + (b - a) * progress
}
function smooth(t: number) {
  return t * t * (3 - 2 * t)
}
export function curve(t: number) {
  return smooth(t) * 0.76 + t ** 3 * (10 + t * (6 * t - 15)) * 0.24
}
export function phase(t: number, start: number, end: number) {
  return smooth(clamp((t - start) / (end - start)))
}
// 延迟帧和后台恢复都不能让唱片瞬移越过中段。
export function advance(value: number, target: number, delta: number) {
  const step = clamp(delta, 0, 46) / 1010
  return value + clamp(target - value, -step, step)
}
