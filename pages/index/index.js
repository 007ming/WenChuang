const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{categories:[{name:'盘扣纹',img:'/images/featured/pk.jpg',count:44,subtitle:'结扣与衣襟'},{name:'织锦纹',img:'/images/featured/zj.jpg',count:57,subtitle:'经纬之间'},{name:'刺绣纹',img:'/images/featured/cx.jpg',count:51,subtitle:'针线有诗'}],
    featured:[],posts:[],loading:false,error:''},
  onShow(){this.load()},
  async load(){
    if(this.data.loading)return
    this.setData({loading:true,error:''})
    try{
      const res=await api.getPatterns()
      const materials=res.data.map(I.material)
      const priority=['pk-019','zj-009','cx-010']
      const featured=await L.hydrate(priority.map(id=>materials.find(m=>m.id===id)).filter(Boolean))
      this.setData({categories:this.data.categories.map(c=>({...c,count:materials.filter(m=>m.cat===c.name).length})),featured})
    }catch(error){this.setData({error:error.message})}
    finally{this.setData({loading:false})}
    try{const result=await api.getCommunity();this.setData({posts:result.data.slice(0,2)})}catch{}
  },
  goLibrary(){app.globalData.materialFilter='全部';wx.switchTab({url:'/pages/patterns/patterns'})},
  goCategory(e){app.globalData.materialFilter=e.currentTarget.dataset.cat;wx.switchTab({url:'/pages/patterns/patterns'})},
  goDetail(e){wx.navigateTo({url:'/pages/pattern-detail/pattern-detail?id='+e.currentTarget.dataset.id})},
  goStudio(){wx.switchTab({url:'/pages/studio/studio'})},
  goCommunity(){wx.switchTab({url:'/pages/community/community'})},
  goPost(e){wx.navigateTo({url:'/pages/community-detail/community-detail?id='+e.currentTarget.dataset.id})},
  upload(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/upload/upload'})}
})
