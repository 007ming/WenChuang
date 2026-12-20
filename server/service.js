const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const D = require('../utils/design.js')
const {createCommunityHandler}=require('./community-service.js')
const {asset,DEFAULT_UPLOAD}=require('./material-files.js')
const {writePreview,readPreview,DEFAULT_PREVIEW_DIR}=require('./mockup-files.js')
const { PALETTES } = require('../utils/mock.js')

const ok = (data, message = 'ok') => ({ status:200, body:{code:0,message,data} })
const fail = (status, message) => ({ status, body:{code:status,message,data:null} })
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
function sign(user, secret) {
  const data = encode({alg:'HS256',typ:'JWT'})+'.'+encode({...user,exp:Math.floor(Date.now()/1000)+7*86400})
  return data+'.'+crypto.createHmac('sha256',secret).update(data).digest('base64url')
}
function verify(token, secret) {
  try {
    const [header,payload,signature,...rest] = token.split('.')
    if (rest.length || !signature || JSON.parse(Buffer.from(header,'base64url')).alg !== 'HS256') return null
    const expected=crypto.createHmac('sha256',secret).update(header+'.'+payload).digest()
    const actual=Buffer.from(signature,'base64url')
    if (actual.length!==expected.length || !crypto.timingSafeEqual(actual,expected)) return null
    const user=JSON.parse(Buffer.from(payload,'base64url'))
    return user.openid && user.exp>Math.floor(Date.now()/1000) ? {openid:user.openid,nickname:user.nickname} : null
  } catch { return null }
}
async function authenticateCode(code, allowDemo, demoName = '') {
  if (code === 'demo') {
    if (!allowDemo) throw new Error('当前服务未开启课程体验登录')
    const nickname=String(demoName||'').trim().slice(0,24)
    return nickname ? {openid:'demo_'+crypto.createHash('sha256').update(nickname).digest('hex').slice(0,24),nickname} : {openid:'demo_openid_001',nickname:'纹创体验用户'}
  }
  if (!code) throw new Error('缺少微信登录凭证')
  if (!process.env.WECHAT_APPID || !process.env.WECHAT_SECRET) throw new Error('尚未配置微信登录参数，请使用课程体验登录')
  const params=new URLSearchParams({appid:process.env.WECHAT_APPID,secret:process.env.WECHAT_SECRET,js_code:code,grant_type:'authorization_code'})
  const response=await fetch('https://api.weixin.qq.com/sns/jscode2session?'+params,{signal:AbortSignal.timeout(10000)})
  const info=await response.json()
  if (!info.openid) throw new Error('微信登录凭证无效，请重新授权')
  return {openid:info.openid,nickname:'纹创用户'}
}
function posterSvg(work, uploadDir=DEFAULT_UPLOAD, previewDir=DEFAULT_PREVIEW_DIR) {
  const esc = text => String(text).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))
  const design=work.design, carrier=design.carrier
  const w=600,h=740
  const assets=new Map()
  const productPhoto=readPreview(work.previewUrl,previewDir)
  const images=(productPhoto?[]:D.renderItems(design)).map(item=>{
    if (!assets.has(item.patternId)) { const file=asset(item.img,uploadDir); if(!file) throw new Error("素材图片不存在"); assets.set(item.patternId,file) }
    const x=100+item.x*4,y=155+item.y*4
    const scale=item.scale, color=D.FILTERS[item.color]
    const use='<use style="filter:'+color+'" href="#asset-'+esc(item.patternId)+'"/>'
    const crop=item.crop
    const graphic=crop?'<svg x="-76" y="-76" width="152" height="152" viewBox="'+Number((-76+crop.x*152).toFixed(4))+' '+Number((-76+crop.y*152).toFixed(4))+' '+Number((crop.size*152).toFixed(4))+' '+Number((crop.size*152).toFixed(4))+'" overflow="hidden">'+use+'</svg>':use
    return '<g opacity="'+(item.ghost ? 0.65 : 1)+'" transform="translate('+x+' '+y+') rotate('+item.rotation+') scale('+(item.mirror?-scale:scale)+' '+scale+')">'+graphic+'</g>'
  }).join('')
  const definitions=[...assets].map(([id,file])=>'<image id="asset-'+esc(id)+'" x="-76" y="-76" width="152" height="152" href="data:'+file.mime+';base64,'+file.data.toString('base64')+'"/>').join('')
  const transform='translate('+(carrier.x-50)*4+' '+(carrier.y-50)*4+') translate(300 355) scale('+carrier.scale+') translate(-300 -355)'
  const graphic=productPhoto?'<image x="60" y="140" width="480" height="430" preserveAspectRatio="xMidYMid meet" href="data:'+productPhoto.mime+';base64,'+productPhoto.data.toString('base64')+'"/>':'<g transform="'+transform+'">'+images+'</g>'
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 600 740"><defs>'+definitions+'<clipPath id="design"><rect x="60" y="140" width="480" height="430" rx="24"/></clipPath></defs><rect width="600" height="740" fill="#F4EFE3"/><rect x="18" y="18" width="564" height="704" rx="22" fill="none" stroke="#D4AF6A" stroke-width="3"/><text x="300" y="78" text-anchor="middle" font-size="42" fill="#36574F">纹创</text><text x="300" y="116" text-anchor="middle" font-size="21" fill="#36574F">'+esc(work.name)+'</text><rect x="60" y="140" width="480" height="430" rx="24" fill="#FFFDF7" stroke="#D4AF6A"/><g clip-path="url(#design)">'+graphic+'</g><text x="300" y="620" text-anchor="middle" font-size="24" fill="#36574F">'+esc(work.product+' · '+work.pal)+'</text><text x="300" y="663" text-anchor="middle" font-size="19" fill="#805E45">传统纹样数字化创作 · 作品 '+esc(work.id)+'</text></svg>'
}
function createService(store, options = {}) {
  const secret=options.secret||process.env.JWT_SECRET||crypto.randomBytes(32).toString('hex')
  const allowDemo=options.allowDemo ?? process.env.ALLOW_DEMO_LOGIN !== 'false'
  const getLogin=options.authenticateCode||((code,name)=>authenticateCode(code,allowDemo,name))
  const posterDir=options.posterDir||path.join(__dirname,'data','posters')
  const previewDir=options.previewDir||DEFAULT_PREVIEW_DIR
  const community=createCommunityHandler(store,options)
  async function dispatch({method='GET',url='/',headers={},body={},query={}}) {
    try {
      const auth=headers.authorization||headers.Authorization||''
      const user=auth.startsWith('Bearer ')?verify(auth.slice(7),secret):null
      if (method==='GET' && url==='/health') return ok(await store.health())
      if (method==='POST' && url==='/api/auth/login') {
        let current
        try { current=await getLogin(String(body.code||''),body.demoName) }
        catch(error) { return fail(401,error.message) }
        await store.ensureUser(current)
        return { ...ok(current,'登录成功'), body:{code:0,message:'登录成功',data:current,token:sign(current,secret)} }
      }
      if(method==='GET'&&url.startsWith('/api/work-previews/')){
        const image=readPreview(url,previewDir)
        return image?{status:200,headers:{'content-type':image.mime,'cache-control':'public,max-age=86400'},raw:image.data}:fail(404,'效果图不存在')
      }
      const communityResult=await community.dispatch({method,url,body,query,user})
      if(communityResult)return communityResult
      if (method==='GET' && url==='/api/palettes') return ok(PALETTES)
      if (method==='GET' && url==='/api/challenges') return ok(await store.challenges(user))
      if (method==='GET' && /^\/api\/posters\/[a-f0-9]{32}\.svg$/.test(url)) {
        const filename=path.join(posterDir,path.basename(url))
        if (!fs.existsSync(filename)) return fail(404,'海报不存在')
        return {status:200,headers:{'content-type':'image/svg+xml; charset=utf-8'},raw:fs.readFileSync(filename)}
      }
      if (url==='/api/works' || url==='/api/challenges/join' || url==='/api/poster') {
        if (!user) return fail(401,'请先登录，当前设计可以保留后重新保存')
        if (url==='/api/works' && method==='GET') return ok(await store.works(user))
        if (url==='/api/works' && method==='POST') {
          let design
          try {
            if (typeof body.name!=='string'||!body.name.trim()||body.name.length>128) throw new Error('作品名称不能为空且不能超过128字')
            design=D.validateDesign(body.design,await community.allMaterials(user),PALETTES)
            if(design.challengeId && !(await store.challenges(user)).some(c=>c.id===design.challengeId&&c.joined)) throw new Error('请先参与所选挑战')
          } catch(error) { return fail(400,error.message) }
          let preview
          if(body.mockupImage){
            try{preview=writePreview(body.mockupImage,previewDir)}
            catch(error){return fail(400,error.message)}
          }
          try{
            const work=await store.saveWork(user,design,body.name.trim(),preview?preview.url:'')
            return ok(work,'保存成功，作品编号 '+work.id)
          }catch(error){
            if(preview)fs.unlinkSync(preview.file)
            throw error
          }
        }
        if (method==='POST' && url==='/api/challenges/join') {
          const joined=await store.join(user,String(body.id||''))
          return joined?ok(joined,joined.newJoin?'参与成功':'你已经参与过该挑战'):fail(404,'挑战不存在')
        }
        if (method==='POST' && url==='/api/poster') {
          if (!Number.isSafeInteger(Number(body.workId)) || Number(body.workId)<=0) return fail(400,'请先保存作品，再生成海报')
          const work=await store.work(user,Number(body.workId))
          if (!work) return fail(404,'没有找到你的已保存作品')
          if (!work.design) return fail(400,'早期作品缺少完整设计，请重新保存')
          const file=crypto.randomBytes(16).toString('hex')+'.svg'
          fs.mkdirSync(posterDir,{recursive:true})
          fs.writeFileSync(path.join(posterDir,file),posterSvg(work,options.uploadDir||DEFAULT_UPLOAD,previewDir),'utf8')
          return ok({posterUrl:'/posters/'+file,workId:work.id,generated:true},'海报生成成功')
        }
      }
      return fail(404,'接口不存在')
    } catch(error) {
      if (options.logErrors!==false) console.error(error)
      return fail(500,'服务处理失败，请稍后重试。已编辑内容可保留。')
    }
  }
  return {dispatch}
}
module.exports = { createService, sign, verify, posterSvg }
