const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{post:null,loading:false,error:'',comment:'',sending:false},
  onLoad(opt){this._id=Number(opt.id);this.load()},
  onShow(){if(this.data.post)this.load()},
  async setPost(post){const materials=await L.hydrate((post.materials||[]).map(I.material));this.setData({post:{...post,avatar:post.author.slice(0,1),materials,comments:(post.comments||[]).map(c=>({...c,avatar:c.author.slice(0,1)}))}})},
  async load(){
    this.setData({loading:true,error:''})
    try{const res=await api.getPost(this._id);this.setPost(res.data)}
    catch(error){this.setData({error:error.message,post:null})}
    finally{this.setData({loading:false})}
  },
  async react(e){
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(!this.data.post||this._busy)return
    const kind=e.currentTarget.dataset.kind,post=this.data.post;this._busy=true
    try{const res=await api.react(post.id,kind,kind==='like'?!post.liked:!post.favorited);this.setData({post:{...post,...res.data}})}
    catch(error){if(!F.loginRequired(error))F.explain('互动失败',error)}
    finally{this._busy=false}
  },
  seeChallenge(){if(this.data.post&&this.data.post.challengeId){app.globalData.communityFilter="challenge";app.globalData.communityChallengeId=this.data.post.challengeId;wx.switchTab({url:"/pages/community/community"})}},
  openMaterial(e){wx.navigateTo({url:'/pages/pattern-detail/pattern-detail?id='+e.currentTarget.dataset.id})},
  async favoriteMaterial(e){
    const id=e.currentTarget.dataset.id
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    const post=this.data.post,item=post&&post.materials.find(m=>m.id===id)
    if(!item||this._busy)return
    this._busy=true
    try{const res=await api.favoriteMaterial(id,!item.favorited);this.setData({post:{...post,avatar:post.author.slice(0,1),materials:post.materials.map(m=>m.id===id?{...m,favorited:res.data.favorited}:m)}});F.toast(res.message)}
    catch(error){if(!F.loginRequired(error))F.explain('收藏失败',error)}
    finally{this._busy=false}
  },
  input(e){this.setData({comment:e.detail.value})},
  async send(){
    const content=this.data.comment.trim()
    if(!content)return F.toast('请输入评论内容')
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(this.data.sending||!this.data.post)return
    this.setData({sending:true})
    try{const res=await api.comment(this.data.post.id,content);this.setPost(res.data);this.setData({comment:''});F.toast('评论发布成功')}
    catch(error){if(!F.loginRequired(error))F.explain('评论未发送',error)}
    finally{this.setData({sending:false})}
  },
  remove(){
    wx.showModal({title:'撤回社区作品',content:'撤回后社区中的这条发布和互动将被删除，个人作品库中的设计仍保留。',confirmText:'撤回',success:async r=>{
      if(!r.confirm)return
      try{await api.unpublish(this._id);F.toast('作品已撤回');wx.navigateBack()}
      catch(error){F.explain('撤回失败',error)}
    }})
  }
})
