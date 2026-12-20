const api=require('../../api/index.js')
const I=require('../../utils/images.js')
const D=require('../../utils/design.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{item:null,crop:{x:.15,y:.15,size:.7},size:70,frameStyle:'',loading:true,error:''},
  async onLoad(opt){
    try{const res=await api.getPatternDetail(opt.id);this.setData({item:I.material(res.data)});this.update(this.data.crop)}
    catch(error){this.setData({error:error.message})}
    finally{this.setData({loading:false})}
  },
  update(crop){
    const round=n=>Math.round(n*10000)/10000
    const size=round(D.clamp(crop.size,.2,1)),x=round(D.clamp(crop.x,0,1-size)),y=round(D.clamp(crop.y,0,1-size))
    this.setData({crop:{x,y,size},size:Math.round(size*100),frameStyle:'left:'+x*100+'%;top:'+y*100+'%;width:'+size*100+'%;height:'+size*100+'%'})
  },
  resize(e){
    const size=Number(e.detail.value)/100,c=this.data.crop
    this.update({size,x:c.x+(c.size-size)/2,y:c.y+(c.size-size)/2})
  },
  start(e){
    if(!e.touches.length)return
    const c=this.data.crop,t=e.touches[0],drag={x:c.x,y:c.y,startX:t.clientX,startY:t.clientY}
    this._drag=drag
    wx.createSelectorQuery().in(this).select('.crop-photo').boundingClientRect().exec(r=>{if(this._drag===drag&&r[0])drag.rect=r[0]})
  },
  move(e){
    const drag=this._drag;if(!drag||!drag.rect||!e.touches.length)return
    const t=e.touches[0]
    this.update({size:this.data.crop.size,x:drag.x+(t.clientX-drag.startX)/drag.rect.width,y:drag.y+(t.clientY-drag.startY)/drag.rect.height})
  },
  end(){this._drag=null},
  reset(){this.update({size:1,x:0,y:0})},
  use(){
    if(!this.data.item)return
    if(app.globalData.design&&app.globalData.design.elements.length>=D.MAX_ELEMENTS){F.explain('元素数量已达上限','请返回工作台删除一个纹样后再添加');return}
    app.globalData.currentPattern={...this.data.item,crop:{...this.data.crop}}
    app.globalData.addPattern=!!app.globalData.design
    wx.switchTab({url:'/pages/studio/studio'})
  }
})
