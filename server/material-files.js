const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const CATEGORIES=['盘扣纹','织锦纹','刺绣纹']
const root=path.join(__dirname,'materials')
const legacy=path.join(__dirname,'legacy-assets','patterns')
const DEFAULT_UPLOAD=path.join(__dirname,'data','uploads')
function asset(filename,uploadDir=DEFAULT_UPLOAD) {
  const material=/^\/api\/material-images\/([a-z0-9-]+\.(?:jpg|jpeg|png))$/.exec(filename)
  const old=/^(?:\/api\/legacy-images|\/images)\/patterns\/([a-z0-9-]+\.png)$/.exec(filename)
  const file=material?path.join(material[1].startsWith('up-')?uploadDir:root,material[1]):old?path.join(legacy,old[1]):null
  if(!file||!fs.existsSync(file))return null
  return {data:fs.readFileSync(file),mime:file.endsWith('.png')?'image/png':'image/jpeg'}
}
function dimensions(buffer) {
  if(buffer.length>=45&&buffer.subarray(-8,-4).toString('ascii')==='IEND'&&buffer.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&buffer.toString('ascii',12,16)==='IHDR'){
    return {extension:'png',width:buffer.readUInt32BE(16),height:buffer.readUInt32BE(20)}
  }
  if(buffer.length>4&&buffer[0]===255&&buffer[1]===216&&buffer[buffer.length-2]===255&&buffer[buffer.length-1]===217){
    let offset=2
    while(offset+4<=buffer.length){
      if(buffer[offset++]!==255)break
      while(buffer[offset]===255)offset++
      const marker=buffer[offset++]
      if(marker===0xd9||marker===0xda)break
      const length=buffer.readUInt16BE(offset)
      if(length<2||offset+length>buffer.length)break
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=7)
        return {extension:'jpg',height:buffer.readUInt16BE(offset+3),width:buffer.readUInt16BE(offset+5)}
      offset+=length
    }
  }
  return null
}
async function saveUpload(store,user,body,uploadDir=DEFAULT_UPLOAD){
  const name=typeof body.name==='string'?body.name.trim():''
  if(!name||name.length>60)throw new Error('请输入 1–60 字的素材名称')
  if(!CATEGORIES.includes(body.cat))throw new Error('请选择素材所属纹样分类')
  if(typeof body.base64!=='string'||body.base64.length>8*1024*1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64))throw new Error('请选择有效的 JPG 或 PNG 图片（不超过 5MB）')
  const buffer=Buffer.from(body.base64,'base64')
  const info=dimensions(buffer)
  if(!info||!info.width||!info.height||info.width>4096||info.height>4096||buffer.length>5*1024*1024)
    throw new Error('请上传不超过 5MB、边长不超过 4096 像素的 JPG 或 PNG 图片')
  const id='up-'+crypto.randomBytes(12).toString('hex')
  const filename=id+'.'+info.extension
  fs.mkdirSync(uploadDir,{recursive:true})
  fs.writeFileSync(path.join(uploadDir,filename),buffer)
  const img='/api/material-images/'+filename
  try {
    return await store.community.addMaterial(user,{id,name,cat:body.cat,img,thumb:img,desc:String(body.desc||'').trim().slice(0,280)||'用户共享的创作素材',originalName:'',knowledge:{motif:body.cat,visual:'用户分享的纹样素材',meaning:String(body.meaning||'').trim().slice(0,280),origin:String(body.origin||'').trim().slice(0,280),provenance:'用户上传、自行说明，具体来源及寓意未经项目组核实。',sources:[]}})
  } catch(error) {
    fs.unlinkSync(path.join(uploadDir,filename))
    throw error
  }
}
module.exports={asset,saveUpload,dimensions,DEFAULT_UPLOAD}
