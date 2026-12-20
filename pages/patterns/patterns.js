const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{filters:['全部','盘扣纹','织锦纹','刺绣纹'],filter:'全部',source:'',search:'',list:[],visible:[],count:0,loading:false,error:''},
  onShow(){
    const filter=app.globalData.materialFilter
    if(filter){this.setData({filter:filter==='favorites'?'全部':filter,source:filter==='favorites'?'favorites':''});app.globalData.materialFilter=''}
    this.load()
  },
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())},
  onReachBottom(){this.more()},
  async load(){
    const serial=(this._serial||0)+1;this._serial=serial
    this.setData({loading:true,error:''})
    try{
      let response
      if(this.data.source==='favorites')response=await api.getFavoriteMaterials()
      else response=await api.getPatterns(this.data.filter,this.data.source,this.data.search)
      if(serial!==this._serial)return
      let list=await L.hydrate(response.data.map(I.material))
      if(this.data.source==='favorites')list=list.filter(m=>(this.data.filter==='全部'||m.cat===this.data.filter)&&(!this.data.search||m.name.includes(this.data.search)))
      this.setData({list,visible:list.slice(0,24),count:list.length})
    }catch(error){
      if(serial!==this._serial)return
      this.setData({error:error.message,list:[],visible:[],count:0})
    }finally{if(serial===this._serial)this.setData({loading:false})}
  },
  filter(e){this.setData({filter:e.currentTarget.dataset.cat});this.load()},
  source(e){const source=e.currentTarget.dataset.src;if(source==='favorites'&&!app.globalData.userInfo)return F.loginRequired({status:401});this.setData({source});this.load()},
  input(e){this.setData({search:e.detail.value})},
  search(){this.load()},
  clearSearch(){this.setData({search:''});this.load()},
  more(){if(this.data.visible.length<this.data.list.length)this.setData({visible:this.data.list.slice(0,this.data.visible.length+24)})},
  open(e){wx.navigateTo({url:'/pages/pattern-detail/pattern-detail?id='+e.currentTarget.dataset.id})},
  async favorite(e){
    const id=e.currentTarget.dataset.id
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(this._favorite)return
    const item=this.data.list.find(m=>m.id===id);if(!item)return
    this._favorite=true
    try{
      const res=await api.favoriteMaterial(id,!item.favorited)
      if(this.data.source==='favorites'){await this.load()}
      else{
        const list=this.data.list.map(m=>m.id===id?{...m,favorited:res.data.favorited}:m)
        this.setData({list,visible:list.slice(0,this.data.visible.length)})
      }
      F.toast(res.message)
    }catch(error){if(!F.loginRequired(error))F.explain('收藏失败',error)}
    finally{this._favorite=false}
  },
  upload(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/upload/upload'})}
})
