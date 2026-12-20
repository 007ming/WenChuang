const api=require('../../api/index.js')
const F=require('../../utils/feedback.js')
const {findChallenge,validateChallenge}=require('../../utils/challenges.js')
const D=require('../../utils/design.js')
const app=getApp()
Page({
  data:{work:null,title:'',caption:'',captionCount:0,challenge:null,loading:false,publishing:false,error:''},
  onLoad(opt){this._id=Number(opt.workId);this.load()},
  async load(){
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    this.setData({loading:true,error:''})
    try{const res=await api.getWorks();const work=res.data.find(w=>w.id===this._id)
      if(!work||!work.design)throw new Error('未找到可发布的完整作品，请先保存设计')
      this.setData({work,title:work.name.slice(0,80),challenge:findChallenge(work.design.challengeId)||null})
    }catch(error){this.setData({error:error.message})}
    finally{this.setData({loading:false})}
  },
  title(e){this.setData({title:e.detail.value})},
  caption(e){this.setData({caption:e.detail.value,captionCount:Array.from(e.detail.value.replace(/\s/g,"")).length})},
  editWork(){if(this.data.work){app.globalData.pendingDesign=D.copy(this.data.work.design);wx.switchTab({url:"/pages/studio/studio"})}},
  async publish(){
    if(!this.data.work||this.data.publishing)return
    if(!this.data.title.trim())return F.toast('请填写作品标题')
    if(this.data.challenge)try{validateChallenge(this.data.challenge.id,this.data.work.design,this.data.caption)}catch(error){F.explain('未满足挑战要求',error);return}
    this.setData({publishing:true})
    try{const res=await api.publishWork({workId:this.data.work.id,title:this.data.title.trim(),caption:this.data.caption.trim()})
      F.toast(this.data.challenge?'挑战作品发布成功':'作品发布成功','success');wx.redirectTo({url:'/pages/community-detail/community-detail?id='+res.data.id})
    }catch(error){if(!F.loginRequired(error))F.explain('发布失败',error)}
    finally{this.setData({publishing:false})}
  }
})
