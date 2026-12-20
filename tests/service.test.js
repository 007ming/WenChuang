const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {openStore}=require('../server/store.js')
const {createService,sign,verify}=require('../server/service.js')
const D=require('../utils/design.js')
const {PATTERNS}=require('../utils/mock.js')
async function fixture(t, file=':memory:') {
  const store=await openStore({file})
  t.after(()=>store.close())
  const posterDir=fs.mkdtempSync(path.join(os.tmpdir(),'wenchuang-posters-'))
  t.after(()=>fs.rmSync(posterDir,{recursive:true,force:true}))
  const api=createService(store,{secret:'unit-secret',posterDir,allowDemo:true,logErrors:false,
    authenticateCode:async code=>({openid:code,nickname:'测试用户 '+code})})
  const login=async code=>{
    const res=await api.dispatch({method:'POST',url:'/api/auth/login',body:{code}})
    assert.equal(res.status,200)
    return {authorization:'Bearer '+res.body.token}
  }
  const request=(method,url,headers={},body={},query={})=>api.dispatch({method,url,headers,body,query})
  return {store,request,login,posterDir}
}
test('IT01 SQLite 初始化与完整素材数据、分类详情及配色',async t=>{
  const f=await fixture(t)
  const health=await f.request('GET','/health')
  assert.equal(health.body.data.database,'sqlite')
  assert.equal((await f.request('GET','/api/patterns')).body.data.length,152)
  const flowers=await f.request('GET','/api/patterns',{}, {},{cat:'植物纹'})
  assert.equal(flowers.body.data.length,3)
  assert.equal((await f.request('GET','/api/patterns/p8')).body.data.type,'dragon')
  assert.equal((await f.request('GET','/api/patterns/unknown')).status,404)
  assert.equal((await f.request('GET','/api/palettes')).body.data.length,5)
})
test('IT02 鉴权必要、篡改或过期令牌拒绝',async t=>{
  const f=await fixture(t)
  assert.equal((await f.request('GET','/api/works')).status,401)
  const h=await f.login('u1')
  assert.equal((await f.request('GET','/api/works',h)).status,200)
  assert.equal((await f.request('GET','/api/works',{authorization:h.authorization+'x'})).status,401)
  assert.equal(verify(sign({openid:'u1',nickname:'u'},'x'),'y'),null)
})
test('IT03 作品保存、完整设计查询、同草稿重复保存幂等更新',async t=>{
  const f=await fixture(t);const h=await f.login('u1')
  let design=D.addElement(D.createDesign(PATTERNS[0]),PATTERNS[7],3)
  design=D.moveElement(design,design.elements[1].id,72,36)
  design=D.transformElement(design,design.elements[1].id,'flip')
  design.arrangement='b4';design.carrier={id:'bag',x:62,y:46,scale:1.4}
  const first=await f.request('POST','/api/works',h,{name:'书签作品',design})
  assert.equal(first.status,200)
  assert.deepEqual(first.body.data.design,design)
  design.elements[0].rotation=90
  const second=await f.request('POST','/api/works',h,{name:'修改后作品',design})
  assert.equal(second.body.data.id,first.body.data.id)
  const list=(await f.request('GET','/api/works',h)).body.data
  assert.equal(list.length,1);assert.equal(list[0].name,'修改后作品');assert.equal(list[0].design.elements[0].rotation,90)
})
test('IT04 保存失败不落库，非法参数返回详细错误',async t=>{
  const f=await fixture(t);const h=await f.login('u1')
  const d=D.createDesign(PATTERNS[0])
  d.elements[0].x=999
  const bad=await f.request('POST','/api/works',h,{name:'invalid',design:d})
  assert.equal(bad.status,400);assert.match(bad.body.message,/超出/)
  assert.equal((await f.request('GET','/api/works',h)).body.data.length,0)
})
test('IT05 不同用户作品隔离和跨账号海报拒绝',async t=>{
  const f=await fixture(t);const a=await f.login('alice');const b=await f.login('bob')
  const first=await f.request('POST','/api/works',a,{name:'A',design:D.createDesign(PATTERNS[0])})
  assert.equal((await f.request('GET','/api/works',b)).body.data.length,0)
  assert.equal((await f.request('POST','/api/poster',b,{workId:first.body.data.id})).status,404)
  assert.equal((await f.request('GET','/api/works',a)).body.data.length,1)
})
test('IT06 挑战存在校验、重复参加去重、进度返回',async t=>{
  const f=await fixture(t);const h=await f.login('u1')
  const before=(await f.request('GET','/api/challenges',h)).body.data.find(c=>c.id==='c1')
  const joined=await f.request('POST','/api/challenges/join',h,{id:'c1'})
  assert.equal(joined.body.data.newJoin,true)
  const second=await f.request('POST','/api/challenges/join',h,{id:'c1'})
  assert.equal(second.body.data.newJoin,false)
  const after=(await f.request('GET','/api/challenges',h)).body.data.find(c=>c.id==='c1')
  assert.equal(after.joinCount,before.joinCount+1);assert.equal(after.joined,true);assert.equal(typeof after.progress,'number')
  assert.equal((await f.request('POST','/api/challenges/join',h,{id:'bad'})).status,404)
})
test('IT07 已保存作品生成真实 SVG 海报并读取内容',async t=>{
  const f=await fixture(t);const h=await f.login('u1')
  const saved=await f.request('POST','/api/works',h,{name:'海报作品',design:D.createDesign(PATTERNS[0])})
  const poster=await f.request('POST','/api/poster',h,{workId:saved.body.data.id})
  assert.equal(poster.body.data.generated,true)
  const image=await f.request('GET','/api'+poster.body.data.posterUrl)
  assert.equal(image.status,200);assert.match(image.headers['content-type'],/image\/svg/)
  assert.match(image.raw.toString(),/海报作品/);assert.match(image.raw.toString(),/data:image\/png;base64/)
})
test('IT08 真实磁盘数据库关闭后重新连接仍有作品',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'wenchuang-db-'))
  const file=path.join(folder,'works.sqlite')
  const store=await openStore({file})
  const a=createService(store,{secret:'same-secret',authenticateCode:async()=>({openid:'persistent',nickname:'测试'})})
  const login=await a.dispatch({method:'POST',url:'/api/auth/login',body:{code:'ok'}})
  const headers={authorization:'Bearer '+login.body.token}
  const saved=await a.dispatch({method:'POST',url:'/api/works',headers,body:{name:'永久保存',design:D.createDesign(PATTERNS[1])}})
  assert.equal(saved.status,200)
  await store.close()
  const reopened=await openStore({file})
  try {
    const b=createService(reopened,{secret:'same-secret'})
    const response=await b.dispatch({url:'/api/works',headers})
    assert.equal(response.body.data[0].name,'永久保存')
    assert.equal(response.body.data[0].id,saved.body.data.id)
  } finally {await reopened.close();fs.rmSync(folder,{recursive:true,force:true})}
})
test('IT09 课程体验登录开关与未配置微信参数反馈',async t=>{
  const store=await openStore({file:':memory:'});t.after(()=>store.close())
  const api=createService(store,{allowDemo:false,secret:'test'})
  assert.equal((await api.dispatch({method:'POST',url:'/api/auth/login',body:{code:'demo'}})).status,401)
  const demo=createService(store,{allowDemo:true,secret:'test'})
  const result=await demo.dispatch({method:'POST',url:'/api/auth/login',body:{code:'demo'}})
  assert.equal(result.status,200);assert.equal(result.body.data.openid,'demo_openid_001')
})
