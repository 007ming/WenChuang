const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{tabs:[{key:'current',name:'当前创作'},{key:'upload',name:'我的上传'},{key:'material',name:'收藏素材'},{key:'favorite',name:'收藏作品'},{key:'work',name:'我的作品'}],
    tab:'current',current:null,list:[],loading:false,error:''},
  onLoad(){this.setData({current:app.globalData.design})},
  onShow(){if(this.data.tab!=='current')this.load()},
  select(e){const tab=e.currentTarget.dataset.key;if(tab===this.data.tab)return;this.setData({tab,list:[],error:''});this.load()},
  async load(){
    const tab=this.data.tab,request=(this._request||0)+1;this._request=request
    if(tab==='current'){this.setData({current:app.globalData.design,loading:false});return}
    if(!app.globalData.userInfo){this.setData({error:'请先登录查看个人素材或作品',loading:false});return}
    this.setData({loading:true,error:''})
    try{
      const res=await ({upload:api.getMyMaterials,material:api.getFavoriteMaterials,favorite:()=>api.getCommunity('favorite'),work:api.getWorks})[tab]()
      if(request!==this._request)return
      const list=tab==='upload'||tab==='material'?res.data.map(I.material):res.data.map(item=>({...item,label:item.title||item.name,source:item.author||'个人作品'}))
      this.setData({list:await L.hydrate(list,['viewThumb','viewImg','previewUrl'])})
    }catch(error){if(request===this._request)this.setData({error:error.message})}
    finally{if(request===this._request)this.setData({loading:false})}
  },
  current(){
    if(!app.globalData.design||!app.globalData.design.elements.length)return F.toast('当前还没有组合图案')
    app.globalData.mockupSelection={type:'current'}
    wx.navigateBack()
  },
  choose(e){
    const item=this.data.list.find(m=>String(m.id)===String(e.currentTarget.dataset.id))
    if(!item)return
    if(this.data.tab==='upload'||this.data.tab==='material')app.globalData.mockupSelection={type:this.data.tab,material:item,label:item.name}
    else{
      if(!item.design||!item.design.elements.length)return F.explain('无法使用作品','此作品缺少完整的纹样设计数据')
      app.globalData.mockupSelection={type:this.data.tab,design:item.design,label:item.title||item.name,author:item.author||''}
    }
    wx.navigateBack()
  },
  upload(){
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    wx.navigateTo({url:'/pages/upload/upload?purpose=mockup'})
  },
  login(){wx.switchTab({url:'/pages/admin/admin'})}
})
