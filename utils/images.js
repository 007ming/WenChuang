const D=require('./design.js')
function assetUrl(value){
  if(!value)return ''
  const app=getApp(),base=app.globalData.baseUrl
  if(value.startsWith('/api/'))return base+value.slice(4)
  if(value.startsWith('/images/patterns/'))return base+'/legacy-images/patterns/'+value.split('/').pop()
  return value
}
function material(item){
  return {...item,viewImg:assetUrl(item.img),viewThumb:assetUrl(item.img),sourceLabel:item.source==='user'?(item.author?item.author+' · 共享素材':'用户共享'):item.source==='legacy'?'原版素材':'纹创素材库'}
}
function render(design,selected=''){
  return design&&Array.isArray(design.elements)?D.renderItems(design,selected).map(item=>({...item,img:assetUrl(item.img)})):[]
}
module.exports={assetUrl,material,render}
