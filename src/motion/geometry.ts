// 锚点与主体分开。offset 尺寸不受正在进行的 transform 影响。
export function box(node: HTMLElement) {
  const w = node.offsetWidth
  const h = node.offsetHeight
  let x = w / 2
  let y = h / 2
  let el: HTMLElement | null = node
  while (el) {
    x += el.offsetLeft
    y += el.offsetTop
    el = el.offsetParent as HTMLElement | null
  }
  return { x, y, w, h }
}

export function translate(x: number, y: number, scale = 1) {
  return `translate3d(${x}px,${y}px,0) scale(${scale})`
}
