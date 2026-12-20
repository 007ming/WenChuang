const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{item:null,loading:false,error:''},
  onLoad(opt){this._id=opt.id;this.load()},
  onShow(){if(this._id&&this.data.item)this.load()},
  async load(){
    this.setData({loading:true,error:''})
    try{const res=await api.getPatternDetail(this._id);this.setData({item:(await L.hydrate([I.material(res.data)]))[0]})}
    catch(error){this.setData({error:error.message})}
    finally{this.setData({loading:false})}
  },
  previewImage(){if(this.data.item)wx.previewImage({urls:[this.data.item.viewImg],current:this.data.item.viewImg})},
  async favorite(){
    const item=this.data.item;if(!item)return
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(this._busy)return
    this._busy=true
    try{const res=await api.favoriteMaterial(item.id,!item.favorited);this.setData({item:{...item,favorited:res.data.favorited}});F.toast(res.message)}
    catch(error){if(!F.loginRequired(error))F.explain('素材收藏失败',error)}
    finally{this._busy=false}
  },
  copySource(e){const url=e.currentTarget.dataset.url;if(url)wx.setClipboardData({data:url,success:()=>F.toast("参考链接已复制")})},
  crop(){if(this.data.item)wx.navigateTo({url:"/pages/crop/crop?id="+this.data.item.id})},
  useIt(){
    if(!this.data.item)return F.toast('请先加载纹样')
    const begin=add=>{app.globalData.currentPattern=this.data.item;app.globalData.addPattern=add;wx.switchTab({url:'/pages/studio/studio'})}
    if(app.globalData.design&&app.globalData.design.elements.length){
      wx.showActionSheet({itemList:['添加到当前设计','用此纹样新建作品'],success:res=>{
        if(res.tapIndex===0)begin(true)
        else wx.showModal({title:'新建作品',content:'当前未保存的草稿将被替换，已保存作品仍在作品库。',success:r=>{if(r.confirm)begin(false)}})
      }})
    }else begin(false)
  }
})
