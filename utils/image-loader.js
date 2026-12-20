const cache = new Map()
function local(url) {
  if (!url || !/^https?:\/\//.test(url)) return Promise.resolve(url || '')
  if (cache.has(url)) return cache.get(url)
  const p = new Promise(resolve => {
    wx.downloadFile({
      url,
      success(r) { resolve(r.statusCode === 200 ? r.tempFilePath : url) },
      fail() { resolve(url) }
    })
  })
  cache.set(url, p)
  return p
}
async function hydrate(list, keys = ['viewThumb', 'viewImg']) {
  if (!list || !list.length) return list
  const urls = new Set()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    for (const k of keys) {
      const v = item[k]
      if (typeof v === 'string' && /^https?:\/\//.test(v)) urls.add(v)
    }
  }
  if (!urls.size) return list
  const map = {}
  await Promise.all([...urls].map(async u => { map[u] = await local(u) }))
  return list.map(item => {
    if (!item || typeof item !== 'object') return item
    const next = { ...item }
    for (const k of keys) {
      if (typeof next[k] === 'string' && map[next[k]]) next[k] = map[next[k]]
    }
    return next
  })
}
module.exports = { local, hydrate }
