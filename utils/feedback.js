function toast(title, icon = 'none') { wx.showToast({ title, icon, duration: 2200 }) }
function explain(title, error) {
  wx.showModal({ title, content: error && error.message ? error.message : String(error), showCancel: false })
}
function loginRequired(error) {
  if (error && error.status === 401) {
    wx.showModal({ title: '需要登录', content: '当前设计已保留，请登录后返回文创页继续保存。',
      confirmText: '去登录', success(res) { if (res.confirm) wx.switchTab({ url: '/pages/admin/admin' }) } })
    return true
  }
  return false
}
async function retryLoad(load, onRetry, maxAttempts = 3, delay = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  let lastError
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try { return await load() } catch (error) {
      lastError = error
      if (error.status && error.status < 500) throw error
      if (attempt < maxAttempts) {
        onRetry(attempt + 1, maxAttempts)
        await delay(500 * attempt)
      }
    }
  }
  throw lastError
}
module.exports = { toast, explain, loginRequired, retryLoad }
