const api=require('../../api/index.js')
const D=require('../../utils/design.js')
const F=require('../../utils/feedback.js')
const {findChallenge}=require('../../utils/challenges.js')
const {getProfile}=require('../../utils/mockup-profiles.js')
const app=getApp()
Page({
  data:{products:D.CARRIERS,product:'bookmark',profile:getProfile('bookmark'),palettes:[],pal:0,design:null,
    sourceType:'current',sourceLabel:'当前组合设计',saving:false,challenge:null,lastSaved:null,
    loading:false,loadError:'',renderReady:false,rendering:false,renderError:false},
  onLoad(){this.syncDesign();this.loadPalettes()},
  onShow(){this.syncDesign()},
  async loadPalettes(){
    if(this.data.loading)return
    this.setData({loading:true,loadError:''})
    try{const response=await F.retryLoad(()=>api.getPalettes(),(attempt,max)=>F.toast('重试加载配色 '+attempt+'/'+max));this.setData({palettes:response.data});this.syncDesign()}
    catch(error){this.setData({loadError:error.message});F.explain('配色加载失败',error)}
    finally{this.setData({loading:false})}
  },
  syncDesign(){
    const g=app.globalData,selection=g.mockupSelection
    if(selection){
      g.mockupSelection=null
      try{
        const design=D.createMockupDesign(selection,g.design,this.data.product)
        const sourceLabel=selection.type==='current'?'当前组合设计':selection.label||'所选图案'
        this.setData({sourceType:selection.type,sourceLabel})
        this.updateDesign(design,true)
        F.toast('已应用'+sourceLabel)
      }catch(error){F.explain('无法应用图案',error)}
      return
    }
    if(this.data.design)return
    const fromStudio=g.mockupEntry==='studio';g.mockupEntry=''
    if((g.resumeMockup||!fromStudio)&&g.mockupDraft&&g.mockupDraft.design){
      this.setData({sourceType:g.mockupDraft.sourceType,sourceLabel:g.mockupDraft.sourceLabel})
      g.resumeMockup=false
      this.updateDesign(D.copy(g.mockupDraft.design),false)
      return
    }
    if(g.design&&Array.isArray(g.design.elements)&&g.design.elements.length){
      this.setData({sourceType:'current',sourceLabel:'当前组合设计'})
      this.updateDesign(D.copy(g.design),false)
    }else if(g.mockupDraft&&g.mockupDraft.design){
      this.setData({sourceType:g.mockupDraft.sourceType,sourceLabel:g.mockupDraft.sourceLabel})
      this.updateDesign(D.copy(g.mockupDraft.design),false)
    }
  },
  updateDesign(design,changed=true){
    const c=design.carrier
    if(this.data.sourceType==='current')app.saveDraft(design)
    if(app.saveMockupDraft)app.saveMockupDraft(design,this.data.sourceType,this.data.sourceLabel)
    const patch={design,challenge:findChallenge(design.challengeId)||null,product:c.id,profile:getProfile(c.id),
      pal:design.elements.length?design.elements[0].color:0,renderReady:false}
    if(changed||(this.data.lastSaved&&JSON.stringify(this.data.lastSaved.design)!==JSON.stringify(design)))patch.lastSaved=null
    this.setData(patch)
  },
  chooseSource(){if(!this.data.saving)wx.navigateTo({url:'/pages/mockup-source/mockup-source'})},
  pickProduct(e){
    const product=D.CARRIERS.find(c=>c.key===e.currentTarget.dataset.k)
    if(!product||this.data.saving)return
    if(!this.data.design){this.setData({product:product.key,profile:product});return}
    this.updateDesign({...this.data.design,carrier:{...this.data.design.carrier,id:product.key}})
  },
  pickPal(e){
    const color=Number(e.currentTarget.dataset.i)
    if(!this.data.design||!this.data.palettes[color]||this.data.saving)return
    this.updateDesign({...this.data.design,elements:this.data.design.elements.map(item=>({...item,color}))})
    F.toast('已同步'+this.data.palettes[color].name+'配色')
  },
  adjust(e){
    if(!this.data.design||this.data.saving)return
    const op=e.currentTarget.dataset.op,c=this.data.design.carrier
    let next={...c}
    if(op==='plus'||op==='minus')next.scale=D.clamp(Math.round((c.scale+(op==='plus' ? .1 : -.1))*100)/100,.5,2)
    if(op==='reset')next={id:c.id,x:50,y:50,scale:1}
    this.updateDesign({...this.data.design,carrier:next})
    F.toast(op==='reset'?'已重置印花位置和大小':'图案比例 '+next.scale)
  },
  onTouchStart(e){
    if(!this.data.design||this.data.saving||!e.touches.length)return
    const c=this.data.design.carrier,touch=e.touches[0]
    const drag={x:c.x,y:c.y,startX:touch.clientX,startY:touch.clientY,zone:this.data.profile.zone}
    this._drag=drag
    wx.createSelectorQuery().in(this).select('.mockup-canvas-wrap').boundingClientRect().exec(r=>{
      if(this._drag===drag&&r[0])drag.rect=r[0]
    })
  },
  onTouchMove(e){
    const drag=this._drag;if(!drag||!drag.rect||!this.data.design||!e.touches.length)return
    const t=e.touches[0]
    this.updateDesign({...this.data.design,carrier:{...this.data.design.carrier,
      x:D.clamp(drag.x+(t.clientX-drag.startX)/(drag.rect.width*drag.zone.w)*100,8,92),
      y:D.clamp(drag.y+(t.clientY-drag.startY)/(drag.rect.height*drag.zone.h)*100,8,92)}})
  },
  onTouchEnd(){this._drag=null},
  onRenderState(e){this.setData({renderReady:!!e.detail.ready,rendering:!!e.detail.rendering,renderError:!!e.detail.error})},
  async viewLarge(){
    if(this.data.renderError)return F.explain('暂无法查看大图','请点击预览中的重试，重新生成精细效果。')
    if(!this.data.renderReady)return F.toast('请稍候，等待实物效果生成')
    try{const file=await this.selectComponent('#mockup').exportImage();wx.previewImage({urls:[file],current:file})}
    catch(error){F.explain('查看效果图失败',error)}
  },
  goStudio(){
    if(this.data.sourceType==='current'||!this.data.design)return wx.switchTab({url:'/pages/studio/studio'})
    wx.showModal({title:'用于创作',content:'将当前实物图案作为新的创作草稿？已有保存的作品仍保留。',success:r=>{
      if(r.confirm){app.globalData.pendingDesign=D.copy(this.data.design);wx.switchTab({url:'/pages/studio/studio'})}
    }})
  },
  async saveWork(){
    if(this.data.saving)return
    const design=this.data.design
    if(!design||!design.elements.length)return F.explain('暂不能保存','请先选择图案。')
    if(!this.data.palettes.length)return F.explain('暂不能保存','请先加载配色。当前设计已保留。')
    if(!app.globalData.userInfo){app.globalData.resumeMockup=true;return F.loginRequired({status:401})}
    if(this.data.rendering)return F.toast('实物效果正在更新，请稍后保存')
    this.setData({saving:true})
    if(this.data.sourceType==='current')app.saveDraft(design)
    const name=getProfile(design.carrier.id).name+' · '+design.elements[0].name
    let mockupImage
    if(this.data.renderReady&&typeof this.selectComponent==='function'){
      try{
        const file=await this.selectComponent('#mockup').exportImage()
        mockupImage=await new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({filePath:file,encoding:'base64',success:r=>resolve(r.data),fail:reject}))
      }catch{F.toast('效果图未能导出，将保存设计数据')}
    }
    try{
      const response=await api.saveWork({name,design,mockupImage})
      this.setData({lastSaved:response.data})
      wx.showModal({title:'保存成功',content:'作品「'+response.data.name+'」已保存，'+(response.data.previewUrl?'包含实物效果图。':'包含完整图案与载体设计。'),
        confirmText:'发布社区',cancelText:'继续预览',success:r=>{if(r.confirm)this.publish()}})
    }catch(error){if(!F.loginRequired(error))F.explain('保存失败',error.message+'。设计草稿已保留，可再次保存。')}
    finally{this.setData({saving:false})}
  },
  publish(){
    if(!this.data.lastSaved)return F.explain('请先保存作品','保存当前效果后，即可发布到社区。')
    wx.navigateTo({url:'/pages/publish/publish?workId='+this.data.lastSaved.id})
  },
  goWorks(){wx.navigateTo({url:'/pages/works/works'})},
  async poster(){
    if(!this.data.lastSaved)return F.explain('请先保存作品','保存当前效果后即可生成该作品的海报。')
    try{
      const result=await api.createPoster(this.data.lastSaved.id)
      if(!result.data.generated||!result.data.posterUrl)return F.explain('海报未生成',result.message)
      const url=app.globalData.baseUrl+result.data.posterUrl
      wx.showModal({title:'分享海报',content:'已生成作品海报，可复制图片地址，在浏览器查看与保存。',confirmText:'复制地址',success:r=>{if(r.confirm)wx.setClipboardData({data:url})}})
    }catch(error){if(!F.loginRequired(error))F.explain('海报生成失败',error)}
  }
})
