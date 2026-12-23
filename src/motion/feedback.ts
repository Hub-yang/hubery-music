import { translate } from './geometry'

const ease = 'cubic-bezier(.2,.78,.16,1)'
// 只替换本站创建的反馈，避免在刚写入样式后用 getAnimations 强制刷新布局。
const effects = new WeakMap<Element, Animation>()

export function feedback(el: Element | null, frames: Keyframe[], duration: number, delay = 0) {
  if (!el)
    return
  effects.get(el)?.cancel()
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return
  const animation = el.animate(frames, {
    id: 'feedback',
    duration,
    delay,
    easing: ease,
    fill: 'backwards',
  })
  effects.set(el, animation)
  return animation
}

export function weatherFeedback(card: HTMLElement, sunrise: boolean) {
  const rainbow = card.querySelector('.rainbow')
  if (sunrise) {
    feedback(rainbow, [
      { opacity: 0, clipPath: 'inset(0 100% 0 0)' },
      { opacity: 0.87, clipPath: 'inset(0)', offset: 0.47 },
      { opacity: 0, clipPath: 'inset(0)' },
    ], 1860)
  }
  else if (rainbow) {
    effects.get(rainbow)?.cancel()
  }
  feedback(card.querySelector('.skylight'), [
    { opacity: 0.88 },
    { opacity: 0.56, offset: 0.3 },
    { opacity: 1 },
  ], 480)
  feedback(card.querySelector('.peaks'), [
    { translate: '0 0' },
    { translate: '0 2%', offset: 0.34 },
    { translate: '0 0' },
  ], 480)
  feedback(card.querySelector('.wisps'), [
    { translate: '-9% 0', opacity: 0 },
    { translate: '0 0', opacity: 1 },
  ], 540)
  feedback(card.querySelector('.lake'), [
    { scale: 1 },
    { scale: '1.035 1.04', offset: 0.34 },
    { scale: 1 },
  ], 520)
}

// 退场时收藏行可能已被虚拟列表回收，装饰层只保留本次点击坐标。
export function heartBurst(button: HTMLElement, on: boolean) {
  const room = button.closest<HTMLElement>('.room')
  if (!room || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return
  const r = button.getBoundingClientRect()
  const base = room.getBoundingClientRect()
  room.querySelector('.heartBurst')?.remove()
  const burst = document.createElement('span')
  burst.className = 'heartBurst'
  burst.setAttribute('aria-hidden', 'true')
  burst.style.left = `${r.x + r.width / 2 - base.x}px`
  burst.style.top = `${r.y + r.height / 2 - base.y}px`
  const ring = document.createElement('b')
  burst.append(ring)
  const animations = [
    feedback(ring, on
      ? [
          { scale: 0.35, opacity: 0 },
          { scale: 1, opacity: 0.94, offset: 0.18 },
          { scale: 2.05, opacity: 0 },
        ]
      : [
          { opacity: 0.79, scale: 1.72 },
          { opacity: 0, scale: 0.3 },
        ], on ? 540 : 420),
  ]
  for (let i = 0; i < (on ? 10 : 7); i++) {
    const dot = document.createElement('i')
    dot.style.background = i % 3
      ? 'var(--pink)'
      : on ? '#ffbd76' : 'var(--foil)'
    burst.append(dot)
    const angle = i * 2.4 + 0.12
    const radius = on
      ? (i % 2
          ? 27
          : 20)
      : 16
    const x = Math.sin(angle) * radius
    const y = Math.cos(angle) * radius
    animations.push(feedback(dot, on
      ? [
          {
            transform: translate(0, 0, 0.2),
            opacity: 0.15,
          },
          { transform: `${translate(x * 0.73, y * 0.73, 1.24)} rotate(45deg)`, opacity: 1, offset: 0.28 },
          { transform: `${translate(x * 1.25, y * 1.23 + 3, 0.02)} rotate(100deg)`, opacity: 0 },
        ]
      : [
          {
            transform: translate(x * 0.16, y * 0.18),
            opacity: 0.8,
          },
          { transform: `${translate(x * 0.77, y * 0.65 - 0.8, 0.72)} rotate(55deg)`, opacity: 0.67, offset: 0.36 },
          { transform: `${translate(x * 0.88, y * 0.51 + 19, 0.14)} rotate(120deg)`, opacity: 0 },
        ], on ? 640 : 520, 20 + i * 9))
  }
  room.append(burst)
  void Promise.allSettled(animations.map(a => a?.finished)).then(() => burst.remove())
}
