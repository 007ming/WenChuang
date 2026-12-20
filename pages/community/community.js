const api=require('../../api/index.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{filter:'',tabs:[{key:'',name:'发现'},{key:'challenge',name:'创意挑战'},{key:'favorite',name:'收藏'},{key:'mine',name:'我的发布'}],
    challenges:[],selectedChallenge:'',challengeTitle:'',posts:[],loading:false,error:''},
  onShow(){
    if(app.globalData.communityFilter){this.setData({filter:app.globalData.communityFilter});app.globalData.communityFilter=''}
    if(app.globalData.communityChallengeId){this.setData({filter:'challenge',selectedChallenge:app.globalData.communityChallengeId});app.globalData.communityChallengeId=''}
    this.load()
  },
  onPullDownRefresh(){this.load().finally(()=>wx.stopPullDownRefresh())},
  async load(){
    const seq=(this._seq||0)+1;this._seq=seq;this.setData({loading:true,error:''})
    const filter=this.data.filter
    try{
      if(filter==='challenge'){
        const res=await api.getChallenges()
        if(seq!==this._seq)return
        const challenges=res.data
        const selected=challenges.find(c=>c.id===this.data.selectedChallenge)||challenges[0]
        this.setData({challenges,selectedChallenge:selected?selected.id:'',challengeTitle:selected?selected.title:''})
        const feed=selected?await api.getCommunity('challenge',selected.id):{data:[]}
        if(seq===this._seq)this.setData({posts:feed.data.map(p=>({...p,avatar:p.author.slice(0,1)}))})
      }else{
        const res=await api.getCommunity(filter)
        if(seq===this._seq)this.setData({posts:res.data.map(p=>({...p,avatar:p.author.slice(0,1)}))})
      }
    }catch(error){if(seq===this._seq)this.setData({error:error.message,posts:[]})}
    finally{if(seq===this._seq)this.setData({loading:false})}
  },
  select(e){
    const filter=e.currentTarget.dataset.key
    if((filter==='favorite'||filter==='mine')&&!app.globalData.userInfo)return F.loginRequired({status:401})
    this.setData({filter,posts:[]});this.load()
  },
  goChallenges(){this.setData({filter:'challenge',posts:[]});this.load()},
  async viewChallenge(e){this.setData({filter:'challenge',selectedChallenge:e.currentTarget.dataset.id,posts:[]});await this.load();if(!this.data.error)wx.pageScrollTo({selector:'.challenge-feed-title',duration:250})},
  async joinChallenge(e){
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(this._joining)return
    const id=e.currentTarget.dataset.id,challenge=this.data.challenges.find(c=>c.id===id)
    if(!challenge)return
    this._joining=true
    try{
      const res=await api.joinChallenge(id)
      app.globalData.challengeId=id
      this.setData({selectedChallenge:id})
      F.toast(res.message)
      wx.switchTab({url:'/pages/studio/studio'})
    }catch(error){if(!F.loginRequired(error))F.explain('参与挑战失败',error)}
    finally{this._joining=false}
  },
  open(e){wx.navigateTo({url:'/pages/community-detail/community-detail?id='+e.currentTarget.dataset.id})},
  publish(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/works/works?publish=1'})},
  goStudio(){wx.switchTab({url:'/pages/studio/studio'})},
  async react(e){
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(this._reacting)return
    const id=Number(e.currentTarget.dataset.id),kind=e.currentTarget.dataset.kind,post=this.data.posts.find(p=>p.id===id)
    if(!post)return
    this._reacting=true
    try{
      const res=await api.react(id,kind,kind==='like'?!post.liked:!post.favorited)
      if(this.data.filter==='favorite'&&!res.data.favorited)this.setData({posts:this.data.posts.filter(p=>p.id!==id)})
      else this.setData({posts:this.data.posts.map(p=>p.id===id?{...res.data,avatar:res.data.author.slice(0,1)}:p)})
    }catch(error){if(!F.loginRequired(error))F.explain('互动失败',error)}
    finally{this._reacting=false}
  }
})
