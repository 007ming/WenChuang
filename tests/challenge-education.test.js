const test=require('node:test')
const assert=require('node:assert/strict')
const {openStore}=require('../server/store')
const {createService}=require('../server/service')
const D=require('../utils/design')
const {validateChallenge}=require('../utils/challenges')

async function fixture(t){
 const store=await openStore({file:':memory:'});t.after(()=>store.close())
 const service=createService(store,{secret:'education-test',allowDemo:true,logErrors:false})
 const request=(method,url,headers={},body={},query={})=>service.dispatch({method,url,headers,body,query})
 const login=async name=>{const r=await request('POST','/api/auth/login',{},{code:'demo',demoName:name});return {authorization:'Bearer '+r.body.token}}
 const create=async(headers,id,arrangement='single')=>{
   const pattern=(await request('GET','/api/patterns/pk-019')).body.data
   const design=D.createDesign(pattern);design.challengeId=id;design.arrangement=arrangement
   return request('POST','/api/works',headers,{name:'挑战设计',design})
 }
 return {request,login,create}
}
test('ED01 全部152枚素材有逐图科普、工艺来源、寓意和参考链接',async t=>{
 const f=await fixture(t)
 const response=await f.request('GET','/api/patterns')
 assert.equal(response.body.data.length,152)
 const items=response.body.data
 assert.equal(new Set(items.map(m=>m.knowledge.visual)).size,152)
 for(const m of items){
   assert.ok(m.knowledge.motif&&m.knowledge.meaning&&m.knowledge.origin&&m.knowledge.provenance)
   assert.ok(m.knowledge.sources.length>=1)
   assert.ok(m.knowledge.sources.every(s=>s.url.startsWith('https://')&&s.title))
 }
 const pk=(await f.request('GET','/api/patterns/pk-019')).body.data
 assert.match(pk.knowledge.meaning,/长寿/);assert.match(pk.knowledge.provenance,/尚无可核实/)
 const silk=(await f.request('GET','/api/patterns/zj-009')).body.data
 assert.match(silk.knowledge.origin,/南京/);assert.ok(silk.knowledge.sources.some(s=>s.url.includes('unesco.org')))
 const searched=(await f.request('GET','/api/patterns',{}, {},{search:'长寿'})).body.data
 assert.ok(searched.some(m=>m.id==='pk-019'))
})
test('CH01 社区挑战参与、投稿、真实完成率、按挑战浏览、互动',async t=>{
 const f=await fixture(t),a=await f.login('挑战者'),b=await f.login('旁观纹友')
 const baseline=(await f.request('GET','/api/challenges',a)).body.data.find(c=>c.id==='c1')
 assert.equal(baseline.joinCount,0);assert.equal(baseline.submissionCount,0)
 assert.equal((await f.create(a,'c1')).status,400)
 assert.equal((await f.request('POST','/api/challenges/join',a,{id:'c1'})).status,200)
 await f.request('POST','/api/challenges/join',a,{id:'c1'})
 const w=await f.create(a,'c1')
 assert.equal(w.status,200)
 const p=await f.request('POST','/api/community/publish',a,{workId:w.body.data.id,title:'挑战新作品',caption:'传统纹样进入生活'})
 assert.equal(p.status,200);assert.equal(p.body.data.challengeId,'c1');assert.match(p.body.data.challengeTitle,/纹样新生/)
 const challenge=(await f.request('GET','/api/challenges',a)).body.data.find(c=>c.id==='c1')
 assert.equal(challenge.joinCount,1);assert.equal(challenge.submissionCount,1);assert.equal(challenge.progress,100);assert.equal(challenge.submitted,true)
 const feed=(await f.request('GET','/api/community',b,{}, {challengeId:'c1'})).body.data
 assert.equal(feed.length,1);assert.equal(feed[0].id,p.body.data.id)
 const like=await f.request('POST','/api/community/'+p.body.data.id+'/like',b,{active:true})
 assert.equal(like.body.data.likeCount,1)
 const comment=await f.request('POST','/api/community/'+p.body.data.id+'/comments',b,{content:'喜欢这个纹样搭配'})
 assert.equal(comment.body.data.commentCount,1)
 const foreign=(await f.request('GET','/api/challenges',b)).body.data.find(c=>c.id==='c1')
 assert.equal(foreign.submitted,false);assert.equal(foreign.submissionCount,1)
})
test('CH02 科普故事200字与连续构图规则由后端验证',async t=>{
 const f=await fixture(t),h=await f.login('规则校验')
 await f.request('POST','/api/challenges/join',h,{id:'c2'})
 const story=await f.create(h,'c2')
 const short=await f.request('POST','/api/community/publish',h,{workId:story.body.data.id,title:'科普作品',caption:'图案很美'})
 assert.equal(short.status,400);assert.match(short.body.message,/200/)
 const long=await f.request('POST','/api/community/publish',h,{workId:story.body.data.id,title:'科普作品',caption:'蝴蝶纹样与传统服饰文化。'.repeat(20)})
 assert.equal(long.status,200)
 await f.request('POST','/api/challenges/join',h,{id:'c3'})
 const bad=await f.create(h,'c3','single')
 const invalid=await f.request('POST','/api/community/publish',h,{workId:bad.body.data.id,title:'单独纹样'})
 assert.equal(invalid.status,400);assert.match(invalid.body.message,/二方连续/)
 const good=await f.create(h,'c3','b4')
 assert.equal((await f.request('POST','/api/community/publish',h,{workId:good.body.data.id,title:'连续构图'})).status,200)
 assert.throws(()=>validateChallenge('c2',good.body.data.design,'短文'),/200/)
})
test('CH03 重复投稿不重复计数，撤回后挑战完成状态真实更新',async t=>{
 const f=await fixture(t),a=await f.login('挑战重复')
 await f.request('POST','/api/challenges/join',a,{id:'c1'})
 const w=await f.create(a,'c1')
 const post=await f.request('POST','/api/community/publish',a,{workId:w.body.data.id,title:'一号作品'})
 const again=await f.request('POST','/api/community/publish',a,{workId:w.body.data.id,title:'修订作品'})
 assert.equal(post.body.data.id,again.body.data.id)
 assert.equal((await f.request('GET','/api/challenges',a)).body.data[0].submissionCount,1)
 await f.request('DELETE','/api/community/'+post.body.data.id,a)
 const c=(await f.request('GET','/api/challenges',a)).body.data[0]
 assert.equal(c.joined,true);assert.equal(c.submitted,false);assert.equal(c.progress,0)
})
