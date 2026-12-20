const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {openStore}=require('../server/store')
const {createService}=require('../server/service')
const {seedShowcase}=require('../server/showcase')
const {dimensions}=require('../server/material-files')
const D=require('../utils/design')
const {PALETTES}=require('../utils/mock')
async function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wc-community-'))
  const store=await openStore({file:':memory:'})
  t.after(async()=>{await store.close();fs.rmSync(dir,{recursive:true,force:true})})
  const service=createService(store,{secret:'test-secret',allowDemo:true,uploadDir:dir,posterDir:dir,logErrors:false})
  const request=(method,url,headers={},body={},query={})=>service.dispatch({method,url,headers,body,query})
  const login=async(name)=>{
    const response=await request('POST','/api/auth/login',{},{code:'demo',demoName:name})
    assert.equal(response.status,200)
    return {header:{authorization:'Bearer '+response.body.token},user:response.body.data}
  }
  const save=async(user,patterns)=>{
    let design=D.createDesign(patterns[0])
    for(const p of patterns.slice(1))design=D.addElement(design,p)
    const result=await request('POST','/api/works',user.header,{name:'测试设计',design})
    assert.equal(result.status,200)
    return result.body.data
  }
  return {store,request,login,save,dir}
}
test('MT01 用户提供的152张素材分类准确且图片实际存在',async t=>{
  const f=await fixture(t)
  const all=(await f.request('GET','/api/patterns')).body.data
  assert.equal(all.length,152);assert.equal(new Set(all.map(p=>p.id)).size,152)
  for(const [cat,count] of [['盘扣纹',44],['织锦纹',57],['刺绣纹',51]]){
    const items=(await f.request('GET','/api/patterns',{}, {},{cat})).body.data
    assert.equal(items.length,count)
    for(const item of items)for(const url of [item.img,item.thumb]) assert.ok(fs.existsSync(path.join(__dirname,'../server/materials',path.basename(url))))
    const image=await f.request('GET',items[0].img)
    assert.equal(image.status,200);assert.equal(image.headers['content-type'],'image/jpeg');assert.ok(dimensions(image.raw))
  }
  const found=(await f.request('GET','/api/patterns',{}, {},{search:'蝴蝶扣'})).body.data
  assert.ok(found.length>=3);assert.ok(found.every(p=>p.name.includes('蝴蝶扣')))
})
test('MT02 裁取原图局部能保存、恢复、并实际生成 JPEG 素材海报',async t=>{
  const f=await fixture(t);const user=await f.login('裁取测试')
  const pattern=(await f.request('GET','/api/patterns/pk-019')).body.data
  let design=D.createDesign({...pattern,crop:{x:.2,y:.1,size:.5}})
  design=D.addElement(design,(await f.request('GET','/api/patterns/cx-010')).body.data,1)
  assert.deepEqual(design.elements[0].crop,{x:.2,y:.1,size:.5})
  const visual=D.renderItems(design)[0];assert.equal(visual.cropMode,'scaleToFill');assert.match(visual.imageStyle,/width:200%/)
  const saved=await f.request('POST','/api/works',user.header,{name:'局部创作',design})
  assert.equal(saved.status,200);assert.deepEqual(saved.body.data.design.elements[0].crop,design.elements[0].crop)
  const poster=await f.request('POST','/api/poster',user.header,{workId:saved.body.data.id})
  assert.equal(poster.status,200)
  const image=await f.request('GET','/api'+poster.body.data.posterUrl)
  assert.match(image.raw.toString(),/data:image\/jpeg;base64/);assert.ok(/viewBox="-45.6 -60.8 76 76"/.test(image.raw.toString()),"cropped SVG uses the chosen region")
  design.elements[0].crop={x:.8,y:.1,size:.5}
  assert.equal((await f.request('POST','/api/works',user.header,{name:'无效裁取',design})).status,400)
})
test('MT03 上传真实PNG并共享，另一用户能收藏并将它用于创作',async t=>{
  const f=await fixture(t),a=await f.login('上传者'),b=await f.login('另一纹友')
  const base64=fs.readFileSync(path.join(__dirname,'../server/legacy-assets/patterns/flower.png')).toString('base64')
  const uploaded=await f.request('POST','/api/materials/upload',a.header,{name:'我的传统纹样',cat:'刺绣纹',desc:'测试真实上传',base64})
  assert.equal(uploaded.status,200)
  const item=uploaded.body.data;assert.equal(item.source,'user');assert.equal(item.author,'上传者')
  const response=await f.request('GET',item.img)
  assert.equal(response.status,200);assert.equal(response.headers['content-type'],'image/png')
  const other=(await f.request('GET','/api/patterns',b.header,{}, {source:'user'})).body.data
  assert.equal(other.length,1);assert.equal(other[0].id,item.id)
  await f.request('POST','/api/materials/favorite',b.header,{id:item.id,favorited:true})
  await f.request('POST','/api/materials/favorite',b.header,{id:item.id,favorited:true})
  assert.equal((await f.request('GET','/api/materials/favorites',b.header)).body.data.length,1)
  assert.equal((await f.request('GET','/api/materials/favorites',a.header)).body.data.length,0)
  const work=await f.save(b,[item]);assert.equal(work.design.elements[0].patternId,item.id)
  assert.equal((await f.request('GET','/api/materials/mine',a.header)).body.data.length,1)
  assert.equal((await f.request('GET','/api/materials/mine',b.header)).body.data.length,0)
})
test('MT04 非法上传、无权限收藏、任意路径读取均被拒绝',async t=>{
  const f=await fixture(t),a=await f.login('校验用户')
  assert.equal((await f.request('POST','/api/materials/upload',a.header,{name:'错误',cat:'刺绣纹',base64:'YWJj'})).status,400)
  assert.equal((await f.request('POST','/api/materials/upload',{},{})).status,401)
  assert.equal((await f.request('POST','/api/materials/favorite',a.header,{id:'missing',favorited:true})).status,404)
  assert.equal((await f.request('GET','/api/material-images/../../.env')).status,404)
})
test('CT01 两个独立体验身份，发布、点赞收藏评论、素材收藏、撤回',async t=>{
  const f=await fixture(t),a=await f.login('创作者甲'),b=await f.login('纹友乙')
  assert.notEqual(a.user.openid,b.user.openid)
  const p1=(await f.request('GET','/api/patterns/pk-019')).body.data,p2=(await f.request('GET','/api/patterns/zj-009')).body.data
  const work=await f.save(a,[p1,p2])
  const result=await f.request('POST','/api/community/publish',a.header,{workId:work.id,title:'纹样搭配',caption:'创作说明'})
  assert.equal(result.status,200)
  const id=result.body.data.id,url='/api/community/'+id
  const feed=(await f.request('GET','/api/community',b.header)).body.data
  assert.equal(feed.length,1);assert.equal(feed[0].author,'创作者甲');assert.equal(feed[0].mine,false)
  const detail=(await f.request('GET',url,b.header)).body.data
  assert.equal(detail.materials.length,2)
  assert.deepEqual(new Set(detail.materials.map(m=>m.id)),new Set(['pk-019','zj-009']))
  assert.equal(detail.likeCount,0);assert.equal(detail.favoriteCount,0)
  await f.request('POST',url+'/like',b.header,{active:true})
  const liked=await f.request('POST',url+'/like',b.header,{active:true})
  assert.equal(liked.body.data.likeCount,1);assert.equal(liked.body.data.liked,true)
  await f.request('POST',url+'/favorite',b.header,{active:true})
  const comment=await f.request('POST',url+'/comments',b.header,{content:'这个搭配很有意思'})
  assert.equal(comment.body.data.comments[0].author,'纹友乙');assert.equal(comment.body.data.commentCount,1)
  await f.request('POST','/api/materials/favorite',b.header,{id:'pk-019',favorited:true})
  const saved=(await f.request('GET','/api/community',b.header,{}, {favorite:1})).body.data
  assert.equal(saved.length,1);assert.equal(saved[0].favorited,true)
  assert.equal((await f.request('GET','/api/materials/favorites',b.header)).body.data[0].id,'pk-019')
  const after=(await f.request('GET',url,b.header)).body.data
  assert.equal(after.materials.find(m=>m.id==='pk-019').favorited,true)
  const unlike=await f.request('POST',url+'/like',b.header,{active:false})
  assert.equal(unlike.body.data.likeCount,0)
  assert.equal((await f.request('DELETE',url,b.header)).status,404)
  assert.equal((await f.request('DELETE',url,a.header)).status,200)
  assert.equal((await f.request('GET',url,b.header)).status,404)
  assert.equal((await f.request('GET','/api/works',a.header)).body.data.length,1)
})
test('CT02 发布需作品归属，评论长度与互动状态校验，重复发布不重复新增',async t=>{
  const f=await fixture(t),a=await f.login('甲'),b=await f.login('乙')
  const work=await f.save(a,[(await f.request('GET','/api/patterns/cx-010')).body.data])
  assert.equal((await f.request('POST','/api/community/publish',b.header,{workId:work.id,title:'盗用'})).status,404)
  const p=await f.request('POST','/api/community/publish',a.header,{workId:work.id,title:'作品名'})
  const p2=await f.request('POST','/api/community/publish',a.header,{workId:work.id,title:'新作品名'})
  assert.equal(p.body.data.id,p2.body.data.id)
  const url='/api/community/'+p.body.data.id
  assert.equal((await f.request('POST',url+'/comments',b.header,{content:'   '})).status,400)
  assert.equal((await f.request('POST',url+'/comments',b.header,{content:'x'.repeat(281)})).status,400)
  assert.equal((await f.request('POST',url+'/like',b.header,{active:'true'})).status,400)
  assert.equal((await f.request('POST',url+'/like',{}, {active:true})).status,401)
})
test('CT03 本机示范作品明确标注、真实设计可查且不会重复生成',async t=>{
  const f=await fixture(t)
  await seedShowcase(f.store);await seedShowcase(f.store)
  const feed=(await f.request('GET','/api/community')).body.data
  assert.equal(feed.length,3);assert.ok(feed.every(p=>p.author.includes('示范作品')&&p.caption.includes('示范作品')&&p.likeCount===0&&p.commentCount===0))
  for(const p of feed){const detail=(await f.request('GET','/api/community/'+p.id)).body.data;assert.ok(detail.materials.length>=1)}
})
test('CT04 数据库重新连接后作品互动和素材收藏持久存在',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'wc-persist-')),file=path.join(folder,'community.sqlite')
  let store=await openStore({file})
  try{
    let service=createService(store,{secret:'persist',allowDemo:true})
    const l=await service.dispatch({method:'POST',url:'/api/auth/login',body:{code:'demo',demoName:'持久化验证'}})
    const headers={authorization:'Bearer '+l.body.token}
    const pattern=(await service.dispatch({url:'/api/patterns/pk-019'})).body.data
    const w=await service.dispatch({method:'POST',url:'/api/works',headers,body:{name:'持久化',design:D.createDesign(pattern)}})
    const p=await service.dispatch({method:'POST',url:'/api/community/publish',headers,body:{workId:w.body.data.id,title:'持久化'}})
    const id=p.body.data.id,url='/api/community/'+id
    await service.dispatch({method:'POST',url:url+'/like',headers,body:{active:true}})
    await service.dispatch({method:'POST',url:url+'/comments',headers,body:{content:'保存评论'}})
    await service.dispatch({method:'POST',url:'/api/materials/favorite',headers,body:{id:'pk-019',favorited:true}})
    await store.close();store=await openStore({file});service=createService(store,{secret:'persist',allowDemo:true})
    const detail=(await service.dispatch({url,headers})).body.data
    assert.equal(detail.likeCount,1);assert.equal(detail.comments[0].content,'保存评论');assert.equal(detail.materials[0].favorited,true)
  }finally{await store.close();fs.rmSync(folder,{recursive:true,force:true})}
})
