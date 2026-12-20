const api = require('../../api/index.js')
const F = require('../../utils/feedback.js')
const app = getApp()
Page({
  data: { list: [], loading: false },
  onShow() { app.globalData.communityFilter="challenge";wx.switchTab({url:"/pages/community/community"}) },
  async load() {
    this.setData({ loading:true })
    try { const response = await api.getChallenges(); this.setData({list:response.data}) }
    catch(error) { F.explain('挑战加载失败',error) }
    finally { this.setData({loading:false}) }
  },
  async join(e) {
    if (!app.globalData.userInfo) return F.loginRequired({status:401})
    if (this._joining) return
    const id = e.currentTarget.dataset.id
    this._joining = true
    try {
      const res = await api.joinChallenge(id)
      app.globalData.challengeId = id
      const title = this.data.list.find(c => c.id === id).title
      wx.showModal({title:'参与挑战', content:res.message + '。挑战「' + title + '」将关联到当前设计。',
        showCancel:false, success:() => wx.switchTab({url:'/pages/studio/studio'})})
    } catch(error) { if (!F.loginRequired(error)) F.explain('挑战参与失败',error) }
    finally { this._joining = false }
  }
})
