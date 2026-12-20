const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const {createRequire}=require('node:module')
const root=process.env.WC_TEST_FRONTEND||path.join(__dirname,'..')
const app={globalData:{userInfo:null,baseUrl:'http://127.0.0.1:3001/api',useMock:false,design:null},saveDraft(design){this.globalData.design=design},saveMockupDraft(){}}
const storage=new Map(),calls={network:[],navigation:[],preview:[],messages:[]}
global.getApp=()=>app
global.wx={
  getStorageSync:key=>storage.get(key),setStorageSync:(key,value)=>storage.set(key,value),
  request:options=>{calls.network.push(options.url);options.fail({errMsg:'request:fail network unavailable'})},
  navigateTo:options=>calls.navigation.push(options.url),switchTab:options=>calls.navigation.push(options.url),
  previewImage:options=>calls.preview.push(options.current),navigateBack:()=>{},
  showToast:options=>calls.messages.push(options.title),showModal:options=>calls.messages.push(options.title)
}
const api=require(path.join(root,'api/index.js'))
function page(relative){
  const filename=path.join(root,relative)
  let definition
  vm.runInNewContext(fs.readFileSync(filename,'utf8'),{Page:c=>definition=c,getApp:global.getApp,wx:global.wx,require:createRequire(filename),setTimeout,console})
  return {...definition,data:structuredClone(definition.data),setData(patch,callback){Object.assign(this.data,patch);if(callback)callback()}}
}
const event=dataset=>({currentTarget:{dataset}})
test('OF01 断网本地素材完整、分类、寓意搜索及图片路径可用',async()=>{
  const before=calls.network.length
  const response=await api.getPatterns()
  assert.equal(response.data.length,152)
  assert.equal(new Set(response.data.map(item=>item.id)).size,152)
  for(const [cat,count] of [['盘扣纹',44],['织锦纹',57],['刺绣纹',51]])assert.equal((await api.getPatterns(cat)).data.length,count)
  const found=(await api.getPatterns('全部','','团聚')).data
  assert.ok(found.length>0)
  for(const item of response.data){
    assert.ok(item.knowledge.meaning&&item.knowledge.origin)
    assert.equal(item.img,item.localImg);assert.equal(item.thumb,item.localImg)
    const bytes=fs.readFileSync(path.join(root,item.img))
    assert.equal(bytes[0],0xff);assert.equal(bytes[1],0xd8)
  }
  assert.equal(calls.network.length,before)
})
test('OF02 首页精选、分类跳转、纹样库分页和详情在无网络时可用',async()=>{
  const home=page('pages/index/index.js')
  await home.load()
  assert.deepEqual(Array.from(home.data.featured,item=>item.id),['pk-019','zj-009','cx-010'])
  assert.ok(home.data.featured.every(item=>item.viewThumb.startsWith('/images/offline-materials/')))
  assert.equal(home.data.error,'')
  home.goCategory(event({cat:'织锦纹'}))
  assert.equal(app.globalData.materialFilter,'织锦纹')
  assert.equal(calls.navigation.at(-1),'/pages/patterns/patterns')
  const library=page('pages/patterns/patterns.js')
  library.setData({filter:'织锦纹'})
  await library.load()
  assert.equal(library.data.count,57)
  assert.equal(library.data.visible.length,24)
  library.more()
  assert.equal(library.data.visible.length,48)
  library.open(event({id:'zj-009'}))
  assert.match(calls.navigation.at(-1),/pattern-detail\?id=zj-009/)
  const detail=page('pages/pattern-detail/pattern-detail.js');detail._id='zj-009'
  await detail.load()
  assert.ok(detail.data.item.knowledge.meaning)
  detail.previewImage()
  assert.equal(calls.preview.at(-1),'/images/offline-materials/zj-009.jpg')
  const crop=page('pages/crop/crop.js')
  await crop.onLoad({id:'zj-009'})
  assert.equal(crop.data.item.id,'zj-009')
  assert.ok(crop.data.frameStyle.includes('width:'))
})
test('OF03 无账号离线收藏、取消收藏、收藏源与创作页面实际交互',async()=>{
  const detail=page('pages/pattern-detail/pattern-detail.js');detail._id='cx-010'
  await detail.load()
  await detail.favorite()
  assert.equal(detail.data.item.favorited,true)
  const library=page('pages/patterns/patterns.js');library.setData({source:'favorites'})
  await library.load()
  assert.equal(library.data.count,1)
  assert.equal(library.data.visible[0].id,'cx-010')
  const picker=page('pages/mockup-source/mockup-source.js');picker.setData({tab:'material'})
  await picker.load()
  assert.equal(picker.data.list[0].id,'cx-010')
  picker.choose(event({id:'cx-010'}))
  assert.equal(app.globalData.mockupSelection.material.id,'cx-010')
  await library.favorite(event({id:'cx-010'}))
  assert.equal(library.data.count,0)
  detail.useIt()
  assert.equal(app.globalData.currentPattern.id,'cx-010')
  const studio=page('pages/studio/studio.js')
  await studio.loadResources()
  assert.equal(studio.data.ready,true)
  assert.equal(studio.data.count,1)
  assert.equal(app.globalData.design.elements[0].img,'/images/offline-materials/cx-010.jpg')
  studio.toPreview()
  assert.equal(calls.navigation.at(-1),'/pages/preview/preview')
})

test('OF04 离线共享素材和首页社区显示明确的联网提示',async()=>{
  const home=page('pages/index/index.js');await home.load()
  assert.equal(home.data.communityOffline,true)
  assert.equal(home.data.featured.length,3)
  const library=page('pages/patterns/patterns.js')
  library.setData({source:'user'})
  await library.load()
  assert.equal(library.data.offlineShared,true)
  assert.equal(library.data.error,'')
  assert.equal(library.data.count,0)
})

test('OF05 本地创作的图片路径可通过真实后端校验并保存为原素材地址',async t=>{
  const {openStore}=require('../server/store')
  const {createService}=require('../server/service')
  const D=require('../utils/design')
  const store=await openStore({file:':memory:'})
  t.after(()=>store.close())
  const service=createService(store,{secret:'offline-test',allowDemo:true})
  const login=await service.dispatch({method:'POST',url:'/api/auth/login',body:{code:'demo'}})
  const headers={authorization:'Bearer '+login.body.token}
  const item=(await api.getPatternDetail('cx-010')).data
  const design=D.createDesign(item)
  assert.equal(design.elements[0].img,'/images/offline-materials/cx-010.jpg')
  const result=await service.dispatch({method:'POST',url:'/api/works',headers,body:{name:'离线演示作品',design}})
  assert.equal(result.status,200)
  assert.equal(result.body.data.design.elements[0].img,'/api/material-images/cx-010.jpg')
})
