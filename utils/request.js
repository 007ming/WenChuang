const app = getApp()
const mock = require('./mock.js')
const designTools = require('./design.js')

function request(options) {
  const { url, method = 'GET', data = {} } = options
  if (app.globalData.useMock) return Promise.resolve().then(() => mockRequest(url, method, data))
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('wc_token_v2')
    wx.request({
      url: app.globalData.baseUrl + url, method, data, timeout: options.timeout || 12000,
      header: { 'content-type': 'application/json', Authorization: token ? 'Bearer ' + token : '' },
      success(res) {
        const payload = res.data || {}
        if (res.statusCode >= 200 && res.statusCode < 300 && payload.code === 0) resolve(payload)
        else {
          if (res.statusCode === 401) app.clearSession()
          reject(Object.assign(new Error(payload.message || '服务请求失败，请稍后重试'), { status: res.statusCode }))
        }
      },
      fail(error) {
        const detail=String(error&&error.errMsg||'')
        const base=app.globalData.baseUrl
        let message='无法连接纹创后端，请确认电脑后端正在运行，并与手机连接同一 Wi-Fi'
        if(/domain|合法域名/i.test(detail))message='微信未允许当前后端地址，请检查合法域名配置或在同一 Wi-Fi 下开启调试模式'
        else if(/timeout/i.test(detail))message='后端响应超时，请确认服务器在线且手机与电脑可以相互访问'
        else if(/127\.0\.0\.1|localhost/i.test(base))message='无法连接本机纹创后端，请确认电脑已启动服务'
        reject(Object.assign(new Error(message), { network: true, detail }))
      }
    })
  })
}

function mockRequest(url, method, data) {
  const success = (data, message = 'ok') => ({ code: 0, data, message })
  if (url === '/auth/login') return { ...success({ openid: 'mock_openid_001', nickname: '纹创体验用户' }), token: 'mock-token' }
  if (url === '/patterns') return success(mock.PATTERNS.filter(p => !data.cat || data.cat === '全部' || p.cat === data.cat))
  if (url.startsWith('/patterns/')) {
    const pattern = mock.PATTERNS.find(p => p.id === url.split('/')[2])
    if (!pattern) throw new Error('没有找到这枚纹样')
    return success(pattern)
  }
  if (url === '/elements') return success(mock.PATTERNS)
  if (url === '/palettes') return success(mock.PALETTES)
  if (url === '/challenges') return success(mock.CHALLENGES)
  if (url === '/challenges/join') return success({ joined: true }, '参与成功')
  if (url === '/works' && method === 'GET') return success(wx.getStorageSync('wc_mock_works') || [])
  if (url === '/works' && method === 'POST') {
    if (!app.globalData.userInfo) throw Object.assign(new Error('请先登录再保存'), { status: 401 })
    const design = designTools.validateDesign(data.design, mock.PATTERNS, mock.PALETTES)
    const works = wx.getStorageSync('wc_mock_works') || []
    const previous = works.find(w => w.design.clientId === design.clientId)
    const first = design.elements[0]
    const work = { id: previous ? previous.id : Date.now(), name: data.name, type: first.name, img: first.img,
      product: designTools.CARRIERS.find(c => c.key === design.carrier.id).name, pal: mock.PALETTES[first.color].name,
      design, createdAt: previous ? previous.createdAt : new Date().toISOString() }
    wx.setStorageSync('wc_mock_works', [work, ...works.filter(w => w.id !== work.id)])
    return success(work, '已保存到模拟作品库')
  }
  if (url === '/poster') throw new Error('模拟模式下无法生成服务器海报，请连接后端')
  throw new Error('接口不存在')
}

module.exports = { request }
