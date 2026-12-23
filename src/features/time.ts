export function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0)
    return '--:--'
  return [
    Math.floor(value / 60),
    Math.floor(value % 60),
  ].map(n => String(n).padStart(2, '0')).join(':')
}
