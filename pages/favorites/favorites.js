const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
Page({
  data:{mode:'favorites',title:'收藏素材',items:[],loading:false,error:''},
  onLoad(opt){const mode=opt.type==='mine'?'mine':'favorites';this.setData({mode,title:mode==='mine'?'我上传的素材':'收藏素材'});wx.setNavigationBarTitle({title:this.data.title})},
  onShow(){this.load()},
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())},
  async load(){this.setData({loading:true,error:''});try{const res=await (this.data.mode==='mine'?api.getMyMaterials():api.getFavoriteMaterials());this.setData({items:await L.hydrate(res.data.map(I.material))})}catch(error){this.setData({error:error.message})}finally{this.setData({loading:false})}},
  open(e){wx.navigateTo({url:'/pages/pattern-detail/pattern-detail?id='+e.currentTarget.dataset.id})},
  async remove(e){try{await api.favoriteMaterial(e.currentTarget.dataset.id,false);this.load();F.toast('已取消收藏')}catch(error){F.explain('取消收藏失败',error)}},
  go(){if(this.data.mode==='mine')wx.navigateTo({url:'/pages/upload/upload'});else wx.switchTab({url:'/pages/patterns/patterns'})}
})
