const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const D=require('../utils/design')
const E=require('../utils/mockup-engine')
const {PROFILES,getProfile}=require('../utils/mockup-profiles')
const {openStore}=require('../server/store')
const {createService}=require('../server/service')
const {PALETTES,PATTERNS}=require('../utils/mock')

function pixels(width,height,rgba){
  const data=new Uint8ClampedArray(width*height*4)
  for(let i=0;i<data.length;i+=4)data.set(rgba,i)
  return {width,height,data}
}

test('MP01 五种实物模板存在，印花区域有效，旧载体可继续使用',()=>{
  assert.equal(PROFILES.length,5)
  for(const p of PROFILES){
    assert.ok(fs.existsSync(path.join(__dirname,'..',p.template)))
    assert.ok(p.zone.x+p.zone.w<=1&&p.zone.y+p.zone.h<=1)
    const d=D.createMockupDesign({type:'current'},D.createDesign(PATTERNS[0]),p.key)
    assert.equal(D.validateDesign(d,PATTERNS,PALETTES).carrier.id,p.key)
  }
})

test('MP02 当前组合保留原元素，收藏作品和上传素材独立生成草稿',()=>{
  const original=D.addElement(D.createDesign(PATTERNS[0]),PATTERNS[1],1)
  original.elements[0].rotation=45
  const current=D.createMockupDesign({type:'current'},original,'bag')
  assert.equal(current.clientId,original.clientId)
  assert.deepEqual(current.elements,original.elements)
  const favorite=D.createMockupDesign({type:'favorite',design:original,label:'纹样',author:'纹友'},null,'hoodie')
  assert.notEqual(favorite.clientId,original.clientId)
  assert.notEqual(favorite.elements[0].id,original.elements[0].id)
  assert.match(favorite.sourceAttribution,/纹友/)
  favorite.elements[0].rotation=90
  assert.equal(original.elements[0].rotation,45)
  for(const type of ['material','upload']){
    const design=D.createMockupDesign({type,material:PATTERNS[1]},original,'cup')
    assert.equal(design.elements[0].patternId,PATTERNS[1].id)
    assert.equal(design.elements[0].scale,2)
    assert.equal(design.carrier.id,'cup')
    assert.notEqual(design.clientId,original.clientId)
  }
})

test('MP03 合成保留载体外部及透明区域，图案在印花区域发生变化',()=>{
  const base=pixels(96,96,[230,221,209,255])
  const art=pixels(16,16,[120,30,30,255])
  const blank=pixels(16,16,[0,0,0,0])
  const c={x:50,y:50,scale:1}
  for(const profile of PROFILES){
    const out=E.compositeMockup(base,art,profile,c)
    assert.deepEqual(out.slice(0,4),base.data.slice(0,4))
    assert.notDeepEqual(out,base.data)
    assert.deepEqual(E.compositeMockup(base,blank,profile,c),base.data)
    assert.equal(out[3],255)
  }
})

test('MP04 弧形、织物和纸面投影不同，位置缩放可独立调整',()=>{
  const flat=E.projectUV(.2,.3,getProfile('bookmark'))
  assert.deepEqual(flat,{u:.2,v:.3})
  assert.notDeepEqual(E.projectUV(.2,.3,getProfile('cup')),flat)
  assert.notDeepEqual(E.projectUV(.2,.3,getProfile('hoodie')),flat)
  assert.notEqual(E.inkStrength(25,30,.95,getProfile('cup')),E.inkStrength(25,30,.95,getProfile('bag')))
  const base=pixels(96,96,[238,232,220,255]),art=pixels(16,16,[130,20,30,255]),p=getProfile('bag')
  assert.notDeepEqual(E.compositeMockup(base,art,p,{x:50,y:50,scale:1}),E.compositeMockup(base,art,p,{x:65,y:64,scale:1.5}))
})

test('MP05 效果图真实文件可保存、读取、发布、生成海报，拒绝无效图片',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wc-mockup-'))
  const store=await openStore({file:':memory:'})
  t.after(async()=>{await store.close();fs.rmSync(dir,{recursive:true,force:true})})
  const service=createService(store,{secret:'mockup-test',allowDemo:true,previewDir:dir,posterDir:dir})
  const send=(method,url,body={},headers={})=>service.dispatch({method,url,body,headers})
  const login=await send('POST','/api/auth/login',{code:'demo',demoName:'实物测试'})
  const headers={authorization:'Bearer '+login.body.token}
  const material=(await send('GET','/api/patterns/pk-019')).body.data
  const design=D.createMockupDesign({type:'material',material},null,'hoodie')
  const jpg=fs.readFileSync(path.join(__dirname,'../images/mockups/hoodie.jpg'))
  const invalid=await send('POST','/api/works',{name:'无效',design,mockupImage:'AAAA'},headers)
  assert.equal(invalid.status,400)
  const saved=await send('POST','/api/works',{name:'实物设计',design,mockupImage:jpg.toString('base64')},headers)
  assert.equal(saved.status,200)
  const work=saved.body.data
  assert.equal(work.design.carrier.id,'hoodie')
  assert.match(work.previewUrl,/\/api\/work-previews\/preview-/)
  const read=await send('GET',work.previewUrl)
  assert.equal(read.headers['content-type'],'image/jpeg')
  assert.deepEqual(read.raw,jpg)
  const published=await send('POST','/api/community/publish',{workId:work.id,title:'实物设计'},headers)
  assert.equal(published.status,200)
  const post=await send('GET','/api/community/'+published.body.data.id)
  assert.equal(post.body.data.previewUrl,work.previewUrl)
  const poster=await send('POST','/api/poster',{workId:work.id},headers)
  const svg=await send('GET','/api'+poster.body.data.posterUrl)
  assert.ok(svg.raw.toString().includes(jpg.toString('base64')))
})