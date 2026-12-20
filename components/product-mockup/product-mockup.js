const I=require('../../utils/images.js')
const {getProfile}=require('../../utils/mockup-profiles.js')
const {drawMockup}=require('../../utils/mockup-engine.js')

Component({
  properties:{design:{type:Object,value:null}},
  data:{template:'/images/mockups/bookmark.jpg',items:[],printStyle:'',groupStyle:'',rendered:false,rendering:false,error:''},
  observers:{design(design){this.prepare(design)}},
  lifetimes:{
    ready(){
      this._alive=true
      this._images=new Map()
      const q=wx.createSelectorQuery().in(this)
      q.select('#mockupCanvas').fields({node:true,size:true})
      q.select('#artCanvas').fields({node:true,size:true})
      q.select('#scratchCanvas').fields({node:true,size:true})
      q.exec(results=>{
        if(!this._alive)return
        if(!results||results.some(result=>!result||!result.node)){
          this.setData({error:'当前环境不支持精细合成，可先查看基础贴图效果。'})
          this.triggerEvent('renderstate',{ready:false,error:true})
          return
        }
        this._canvas=results[0].node;this._artCanvas=results[1].node;this._scratchCanvas=results[2].node
        this.prepare(this.properties.design)
      })
    },
    detached(){this._alive=false;clearTimeout(this._timer)}
  },
  methods:{
    prepare(design){
      if(!design||!design.carrier||!design.elements)return
      const profile=getProfile(design.carrier.id),c=design.carrier,zone=profile.zone
      const changed=profile.template!==this.data.template
      // Approximate fallback remains usable while the photographic composition loads.
      this.setData({template:profile.template,items:I.render(design),
        printStyle:'left:'+zone.x*100+'%;top:'+zone.y*100+'%;width:'+zone.w*100+'%;height:'+zone.h*100+'%',
        groupStyle:'left:'+c.x+'%;top:'+c.y+'%;transform:translate(-50%,-50%) scale('+c.scale+')',
        rendered:changed?false:this.data.rendered,error:''})
      if(!this._canvas)return
      const version=(this._version||0)+1
      this._version=version;clearTimeout(this._timer)
      this.setData({rendering:true})
      this.triggerEvent('renderstate',{ready:false,rendering:true})
      this._timer=setTimeout(()=>this.renderDesign(design,profile,version),75)
    },
    loadImage(src){
      if(this._images.has(src))return this._images.get(src)
      const promise=new Promise((resolve,reject)=>{
        const decode=local=>{
          const img=this._canvas.createImage()
          img.onload=()=>resolve(img)
          img.onerror=()=>reject(new Error('无法读取图片，请重试'))
          img.src=local
        }
        if(/^https?:/.test(src)){
          wx.getImageInfo({src,success:result=>decode(result.path),fail:()=>reject(new Error('网络纹样图片加载失败'))})
        }else decode(src)
      }).catch(error=>{this._images.delete(src);throw error})
      this._images.set(src,promise)
      return promise
    },
    async renderDesign(design,profile,version){
      try{
        const items=I.render(design)
        const sources=[...new Set(items.map(item=>item.img))]
        const [photo,...images]=await Promise.all([profile.template,...sources].map(src=>this.loadImage(src)))
        if(!this._alive||version!==this._version)return
        drawMockup(this._canvas,this._artCanvas,this._scratchCanvas,photo,items,new Map(sources.map((src,i)=>[src,images[i]])),profile,design.carrier)
        this._renderedVersion=version
        this.setData({rendered:true,rendering:false,error:''})
        this.triggerEvent('renderstate',{ready:true,rendering:false})
      }catch(error){
        if(!this._alive||version!==this._version)return
        this.setData({rendered:false,rendering:false,error:error.message+'，已保留基础贴图效果。'})
        this.triggerEvent('renderstate',{ready:false,error:true})
      }
    },
    retry(){this.prepare(this.properties.design)},
    exportImage(){
      if(!this._canvas||!this.data.rendered||this._renderedVersion!==this._version)return Promise.reject(new Error('实物效果图尚未完成'))
      return new Promise((resolve,reject)=>{
        wx.canvasToTempFilePath({canvas:this._canvas,fileType:'jpg',quality:.91,destWidth:768,destHeight:768,
          success:result=>resolve(result.tempFilePath),fail:()=>reject(new Error('效果图导出失败'))},this)
      })
    }
  }
})
