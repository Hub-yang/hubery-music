import type { Queue } from './queue'

export function* candidates({ ids, index }: Queue): Iterable<string> {
  const seen = new Set<string>()
  for (let offset = 0; offset < ids.length; offset++) {
    const id = ids[(index + offset) % ids.length]!
    if (!seen.has(id)) {
      seen.add(id)
      yield id
    }
  }
}

// 仅出现坏曲时才构造剩余候选。随机选择后与末项换位，避免逐一删除和重复抽取。
export function fallback(queue: Queue, failed: ReadonlySet<string>, random: boolean, wrap: boolean) {
  const indexes = new Map(queue.ids.map((id, index) => [id, index]))
  const pending: number[] = []
  for (const id of candidates(queue)) {
    const index = indexes.get(id)!
    if (!failed.has(id) && (wrap || index > queue.index))
      pending.push(index)
  }
  let offset = 0
  return () => {
    if (!random)
      return pending[offset++]
    if (!pending.length)
      return
    const draw = Math.floor(Math.random() * pending.length)
    const index = pending[draw]
    pending[draw] = pending[pending.length - 1]!
    pending.pop()
    return index
  }
}
