const I=require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
Component({
  properties:{design:{type:Object,value:null},fallback:{type:String,value:''},preview:{type:String,value:''}},
  data:{items:[],groupStyle:'',fallbackUrl:'',previewUrl:''},
  observers:{
    'design,fallback,preview': function(design,fallback,preview){
      const c=design&&design.carrier
      const items=I.render(design),fallbackUrl=I.assetUrl(fallback),previewUrl=I.assetUrl(preview)
      this.setData({items,fallbackUrl,previewUrl,
        groupStyle:c?'left:'+c.x+'%;top:'+c.y+'%;transform:translate(-50%,-50%) scale('+c.scale+')':'left:50%;top:50%;transform:translate(-50%,-50%)'})
      Promise.all([L.hydrate(items,['img']),L.local(fallbackUrl),L.local(previewUrl)]).then(([hi,fb,pv])=>this.setData({items:hi,fallbackUrl:fb,previewUrl:pv}))
    }
  }
})
