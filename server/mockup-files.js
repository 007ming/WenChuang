const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {dimensions}=require('./material-files.js')

const DEFAULT_PREVIEW_DIR=path.join(__dirname,'data','work-previews')
function writePreview(base64,dir=DEFAULT_PREVIEW_DIR){
  if(typeof base64!=='string'||base64.length>5*1024*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))
    throw new Error('效果图格式不正确或文件过大')
  const buffer=Buffer.from(base64,'base64'),info=dimensions(buffer)
  if(!info||!info.width||!info.height||info.width>2048||info.height>2048||buffer.length>3*1024*1024)
    throw new Error('效果图必须为不超过 3MB 的 JPG 或 PNG 图片')
  const filename='preview-'+crypto.randomBytes(16).toString('hex')+'.'+info.extension
  fs.mkdirSync(dir,{recursive:true})
  const file=path.join(dir,filename)
  fs.writeFileSync(file,buffer,{flag:'wx'})
  return {file,url:'/api/work-previews/'+filename}
}
function readPreview(url,dir=DEFAULT_PREVIEW_DIR){
  const match=/^\/api\/work-previews\/(preview-[a-f0-9]{32}\.(?:jpg|png))$/.exec(url||'')
  if(!match)return null
  const file=path.join(dir,match[1])
  if(!fs.existsSync(file))return null
  return {data:fs.readFileSync(file),mime:file.endsWith('.png')?'image/png':'image/jpeg'}
}
module.exports={writePreview,readPreview,DEFAULT_PREVIEW_DIR}
