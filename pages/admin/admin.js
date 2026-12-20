const api=require('../../api/index.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{logged:false,nickname:'未登录',avatar:'纹',busy:false,counts:{works:0,materials:0,favorites:0,uploads:0}},
  onShow(){this.refresh()},
  async refresh(){
    const user=app.globalData.userInfo
    this.setData({logged:!!user,nickname:user?user.nickname:'未登录',avatar:user?user.nickname.slice(0,1):'纹'})
    if(!user){this.setData({counts:{works:0,materials:0,favorites:0,uploads:0}});return}
    const owner=user.openid
    try{
      const [works,materials,favorites,uploads]=await Promise.all([api.getWorks(),api.getFavoriteMaterials(),api.getCommunity('favorite'),api.getMyMaterials()])
      if(!app.globalData.userInfo||app.globalData.userInfo.openid!==owner)return
      app.saveWorks(works.data);this.setData({counts:{works:works.data.length,materials:materials.data.length,favorites:favorites.data.length,uploads:uploads.data.length}})
    }catch(error){if(error.status===401)this.refresh();else F.toast(error.message)}
  },
  toggleLogin(){
    if(this.data.busy)return
    if(this.data.logged){
      wx.showModal({title:'退出登录',content:'退出将清除当前本地草稿，已保存作品仍保留。',success:r=>{if(r.confirm){app.clearSession(true);this.refresh();F.toast('已退出登录')}}})
      return
    }
    wx.showActionSheet({itemList:['微信授权登录','课程体验登录'],success:r=>{
      if(r.tapIndex===0)this.wechatLogin()
      else wx.showModal({title:'课程体验身份',editable:true,placeholderText:'昵称，留空为默认体验账号',success:res=>{
        if(res.confirm){const nickname=String(res.content||'').trim().slice(0,24);this.performLogin('demo',nickname)}
      }})
    }})
  },
  wechatLogin(){wx.login({success:r=>r.code?this.performLogin(r.code):F.explain('登录失败','微信未返回有效凭证'),fail:()=>F.explain('登录失败','请检查微信 AppID 或选择课程体验登录')})},
  async performLogin(code,demoName){
    this.setData({busy:true})
    try{const res=await api.login(code,demoName);if(!res.token||!res.data)throw new Error('服务器未返回凭证');app.setSession(res.data,res.token);await this.refresh();F.toast('登录成功','success');if(app.globalData.resumeMockup)wx.navigateTo({url:'/pages/preview/preview'})}
    catch(error){F.explain('登录失败',error)}
    finally{this.setData({busy:false})}
  },
  goWorks(){wx.navigateTo({url:'/pages/works/works'})},
  goMaterials(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/favorites/favorites?type=favorites'})},
  goFavoritePosts(){if(!app.globalData.userInfo)return F.loginRequired({status:401});app.globalData.communityFilter='favorite';wx.switchTab({url:'/pages/community/community'})},
  goMyMaterials(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/favorites/favorites?type=mine'})},
  upload(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/upload/upload'})},
  goChallenge(){app.globalData.communityFilter='challenge';wx.switchTab({url:'/pages/community/community'})}
})
