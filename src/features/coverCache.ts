// 同一封套在唱片、封面与背景同时出现，解码期间也只发起一次加载。
export function createCoverCache<T>(decode: (url: string) => Promise<T>, capacity: number) {
  const entries = new Map<string, Promise<T>>()
  return (url: string) => {
    const hit = entries.get(url)
    const image = hit ?? decode(url).catch((error: unknown) => {
      if (entries.get(url) === image)
        entries.delete(url)
      throw error
    })
    if (hit)
      entries.delete(url)
    entries.set(url, image)
    if (entries.size > capacity)
      entries.delete(entries.keys().next().value!)
    return image
  }
}

export const loadCover = createCoverCache(async (url) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}, 12)
