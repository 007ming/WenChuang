const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const {openStore}=require('../server/store.js')
const {createService}=require('../server/service.js')
const D=require('../utils/design.js')
const {PATTERNS,PALETTES}=require('../utils/mock.js')
const feedback=require('../utils/feedback.js')
const root=path.join(__dirname,'..')

function harness(app,api) {
  const calls={toast:[],modal:[],switchTab:[]}
  const wx={showToast:options=>calls.toast.push(options),showModal:options=>calls.modal.push(options),
    switchTab:options=>calls.switchTab.push(options),navigateTo:options=>calls.switchTab.push(options), showActionSheet:options=>calls.modal.push(options),
    createSelectorQuery:()=>({in:()=>({select:()=>({boundingClientRect:()=>({exec:fn=>fn([{width:100,height:100}])})})})})}
  const context={wx,module:{exports:{}},setTimeout}
  vm.runInNewContext(fs.readFileSync(path.join(root,'utils/feedback.js'),'utf8'),context)
  const F=context.module.exports
  F.retryLoad=(load,onRetry,max=3)=>feedback.retryLoad(load,onRetry,max,async()=>{})
  const load=(relative)=>{
    let definition
    vm.runInNewContext(fs.readFileSync(path.join(root,relative),'utf8'),{Page:c=>definition=c,getApp:()=>app,wx,
      require:r=>r.includes('utils/image-loader')?require('../utils/image-loader.js'):r.includes('api/index')?api:r.includes('utils/design')?D:r.includes('utils/feedback')?F:r.includes('utils/challenges')?require('../utils/challenges.js'):r.includes('utils/mockup-profiles')?require('../utils/mockup-profiles.js'):r.includes('utils/images')?{material:m=>({...m,viewThumb:m.img,viewImg:m.img}),render:D.renderItems,assetUrl:s=>s}:require(r),setTimeout,console})
    return {...definition,data:structuredClone(definition.data),setData(patch,cb){Object.assign(this.data,patch);if(cb)cb()}}
  }
  return {load,calls,wx}
}
function makeApp() {
  return {globalData:{userInfo:null,design:null,works:[],pendingDesign:null,currentPattern:null,challengeId:''},
    saveDraft(d){this.globalData.design=d},saveWorks(w){this.globalData.works=w},
    setSession(user,token){this.globalData.userInfo=user;this.token=token},
    clearSession(){this.globalData.userInfo=null;this.token='';this.globalData.works=[]}}
}
function apiFor(app,service) {
  async function call(method,url,body={}){
    const res=await service.dispatch({method,url,body,headers:{authorization:app.token?'Bearer '+app.token:''}})
    if(res.status!==200)throw Object.assign(new Error(res.body.message),{status:res.status})
    return res.body
  }
  return {login:code=>call('POST','/api/auth/login',{code}),getElements:()=>call('GET','/api/elements'),
    getPalettes:()=>call('GET','/api/palettes'),getPatternDetail:id=>call('GET','/api/patterns/'+id),
    saveWork:data=>call('POST','/api/works',data),getWorks:()=>call('GET','/api/works')}
}
const event=data=>({currentTarget:{dataset:data}})
test('FT01 真实页面方法贯通选择、组合、配色、预览、登录、后端保存、个人作品恢复',async t=>{
  const store=await openStore({file:':memory:'});t.after(()=>store.close())
  const service=createService(store,{secret:'flow-test',allowDemo:true})
  const app=makeApp(),api=apiFor(app,service),h=harness(app,api)
  const studio=h.load('pages/studio/studio.js')
  await studio.loadResources()
  assert.equal(studio.data.count,1)
  await studio.pickElement(event({id:'pk-019'}))
  assert.equal(studio.data.count,2)
  studio.pickPalette(event({i:3}))
  studio.op(event({op:'flip'}))
  studio.op(event({op:'rot'}))
  studio.pickComp(event({k:'b2'}))
  const id=studio.data.selectedId
  studio.onTouchStart({...event({id}),touches:[{clientX:20,clientY:20}]})
  studio.onTouchMove({touches:[{clientX:30,clientY:10}]})
  studio.onTouchEnd()
  studio.toPreview()
  assert.equal(h.calls.switchTab.at(-1).url,'/pages/preview/preview')
  const preview=h.load('pages/preview/preview.js')
  await preview.loadPalettes()
  preview.pickProduct(event({k:'bag'}))
  preview.adjust(event({op:'plus'}))
  const draft=D.copy(app.globalData.design)
  await preview.saveWork()
  assert.equal(h.calls.modal.at(-1).title,'需要登录')
  assert.deepEqual(D.copy(app.globalData.design),draft)
  const admin=h.load('pages/admin/admin.js')
  await admin.performLogin('demo')
  assert.equal(admin.data.logged,true)
  await preview.saveWork()
  assert.equal(h.calls.modal.at(-1).title,'保存成功')
  const works=h.load('pages/works/works.js')
  await works.loadWorks()
  assert.equal(works.data.works.length,1)
  assert.deepEqual(JSON.parse(JSON.stringify(works.data.works[0].design)),draft)
  works.detail(event({id:works.data.works[0].id}))
  h.calls.modal.at(-1).success({confirm:true})
  studio.onShow()
  assert.equal(studio.data.count,2)
  assert.equal(studio.data.comp,'b2')
  assert.equal(app.globalData.design.carrier.id,'bag')
})
test('FT02 素材连续加载失败三次保留草稿并提供重试提示',async()=>{
  const app=makeApp();app.saveDraft(D.createDesign(PATTERNS[0]))
  const before=D.copy(app.globalData.design);let attempts=0
  const h=harness(app,{getElements:async()=>{attempts++;throw new Error('网络异常')},getPalettes:async()=>({data:PALETTES})})
  const studio=h.load('pages/studio/studio.js')
  await studio.loadResources()
  assert.equal(attempts,3);assert.match(studio.data.loadError,/重新加载/)
  assert.equal(h.calls.modal.at(-1).title,'素材加载失败')
  assert.deepEqual(D.copy(app.globalData.design),before)
})
test('FT03 元素达上限、清空画布时显示明确提示',async()=>{
  const app=makeApp(),h=harness(app,{getElements:async()=>({data:PATTERNS}),getPalettes:async()=>({data:PALETTES}),getPatternDetail:async()=>({data:PATTERNS[0]})})
  const s=h.load('pages/studio/studio.js')
  await s.loadResources()
  for(let i=1;i<D.MAX_ELEMENTS;i++)await s.pickElement(event({id:'p1'}))
  await s.pickElement(event({id:'p1'}))
  assert.equal(s.data.count,D.MAX_ELEMENTS)
  assert.equal(h.calls.modal.at(-1).title,'已达到纹样上限')
  while(s.data.count)s.op(event({op:'delete'}))
  s.toPreview()
  assert.equal(h.calls.modal.at(-1).title,'暂不能预览')
})
test('FT04 保存异常保留完整设计且允许再次提交',async()=>{
  const app=makeApp();app.globalData.userInfo={openid:'test'};app.saveDraft(D.createDesign(PATTERNS[0]))
  let attempts=0
  const h=harness(app,{getPalettes:async()=>({data:PALETTES}),saveWork:async data=>{
    if(++attempts===1)throw new Error('网络异常')
    return {data:{id:101,name:data.name,design:data.design}}
  }})
  const p=h.load('pages/preview/preview.js')
  await p.loadPalettes();const before=D.copy(app.globalData.design)
  await p.saveWork()
  assert.equal(h.calls.modal.at(-1).title,'保存失败')
  assert.deepEqual(D.copy(app.globalData.design),before)
  assert.equal(p.data.saving,false)
  await p.saveWork()
  assert.equal(h.calls.modal.at(-1).title,'保存成功');assert.equal(attempts,2)
})
test('FT05 未保存时生成海报明确提示先保存',async()=>{
  const app=makeApp(),h=harness(app,{})
  const p=h.load('pages/preview/preview.js')
  await p.poster()
  assert.equal(h.calls.modal.at(-1).title,'请先保存作品')
})

test('FT06 收藏作品与上传素材可直接进入实物工坊，保留当前创作',async()=>{
  const app=makeApp()
  app.globalData.userInfo={openid:'test'}
  const original=D.createDesign(PATTERNS[0])
  app.saveDraft(original)
  app.saveMockupDraft=function(design,sourceType,sourceLabel){this.globalData.mockupDraft={design,sourceType,sourceLabel}}
  const favoriteDesign=D.createDesign(PATTERNS[1])
  const h=harness(app,{getPalettes:async()=>({data:PALETTES}),getCommunity:async()=>({data:[{id:1,title:'收藏示例',author:'纹友',design:favoriteDesign}]})})
  h.wx.navigateBack=()=>{}
  const p=h.load('pages/preview/preview.js')
  await p.loadPalettes()
  const picker=h.load('pages/mockup-source/mockup-source.js')
  picker.setData({tab:'favorite'})
  await picker.load()
  picker.choose(event({id:1}))
  p.onShow()
  assert.equal(p.data.sourceType,'favorite')
  assert.match(p.data.design.sourceAttribution,/纹友/)
  assert.notEqual(p.data.design.clientId,favoriteDesign.clientId)
  p.pickProduct(event({k:'hoodie'}))
  p.adjust(event({op:'plus'}))
  assert.equal(p.data.design.carrier.id,'hoodie')
  assert.equal(p.data.design.carrier.scale,1.1)
  assert.deepEqual(app.globalData.design,original)
  app.globalData.mockupSelection={type:'upload',material:PATTERNS[1],label:'上传示例'}
  p.onShow()
  assert.equal(p.data.sourceType,'upload')
  assert.equal(p.data.design.carrier.id,'hoodie')
  assert.equal(p.data.design.elements[0].patternId,PATTERNS[1].id)
  assert.deepEqual(app.globalData.design,original)
})
