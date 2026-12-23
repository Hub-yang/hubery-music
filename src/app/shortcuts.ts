import { useEventListener } from '@vueuse/core'
import { useBrowseStore } from '../stores/browse'
import { usePlayerStore } from '../stores/player'

export function useShortcuts() {
  const player = usePlayerStore()
  const browse = useBrowseStore()
  useEventListener(document, 'keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return
    const key = event.key
    if (key === 'Escape' && (browse.pane || browse.expanded || browse.gallery)) {
      event.preventDefault()
      if (event.repeat)
        return
      browse.back()
      return
    }
    const target = event.target
    if (target instanceof HTMLElement && (target.isContentEditable
      || target.closest('input, select, textarea, .plainWords')
      || (key === ' ' && target.closest('button:focus-visible, [role="button"]:focus-visible')))) {
      return
    }
    if (browse.pane && (key === 'ArrowLeft' || key === 'ArrowRight'))
      return
    if (![
      ' ',
      '/',
      'ArrowRight',
      'ArrowLeft',
      'ArrowUp',
      'ArrowDown',
    ].includes(key)) {
      return
    }
    event.preventDefault()
    if (key === 'ArrowUp' || key === 'ArrowDown') {
      if (player.adjustable) {
        const volume = player.muted
          ? 0
          : Math.round(player.volume * 100)
        player.setVolume((volume + (key === 'ArrowUp'
          ? 5
          : -5)) / 100)
      }
    }
    else if (!event.repeat) {
      if (key === '/') {
        browse.open('search')
      }
      else if (key === ' ') {
        player.toggle()
      }
      else {
        const direction = key === 'ArrowRight'
          ? 1
          : -1
        if (browse.gallery && !browse.expanded)
          browse.turn(direction)
        else player.step(direction)
      }
    }
  })
}
