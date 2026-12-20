const api=require('../../api/index.js')
const F=require('../../utils/feedback.js')
const D=require('../../utils/design.js')
const app=getApp()
Page({
  data:{works:[],loading:false,loadError:'',logged:false,publishMode:false},
  onLoad(opt){this.setData({publishMode:opt.publish==='1'})},
  onShow(){this.loadWorks()},
  async loadWorks(){
    this.setData({logged:!!app.globalData.userInfo,works:[],loadError:''})
    if(!app.globalData.userInfo)return
    const owner=app.globalData.userInfo.openid
    this.setData({loading:true})
    try{const res=await api.getWorks();if(app.globalData.userInfo&&app.globalData.userInfo.openid===owner){app.saveWorks(res.data);this.setData({works:res.data})}}
    catch(error){this.setData({loadError:error.message,logged:!!app.globalData.userInfo})}
    finally{this.setData({loading:false})}
  },
  goStudio(){wx.switchTab({url:'/pages/studio/studio'})},
  goLogin(){wx.switchTab({url:'/pages/admin/admin'})},
  detail(e){
    const work=this.data.works.find(w=>String(w.id)===String(e.currentTarget.dataset.id))
    if(!work||!work.design)return F.explain('作品详情','当前作品缺少完整的设计数据。')
    wx.showModal({title:work.name,content:'包含 '+work.design.elements.length+' 个纹样 · '+work.product,
      confirmText:'继续编辑',cancelText:'关闭',success:r=>{if(r.confirm){app.globalData.pendingDesign=D.copy(work.design);wx.switchTab({url:'/pages/studio/studio'})}}})
  },
  publish(e){wx.navigateTo({url:'/pages/publish/publish?workId='+e.currentTarget.dataset.id})}
})
