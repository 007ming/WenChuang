// 在恢复原状版项目根目录执行 node 双用户验证.cjs（Node.js 24，SQLite 内存库）
const root=process.cwd(),assert=require('node:assert/strict')
const {openStore}=require(root+'/server/store'),{createService}=require(root+'/server/service'),D=require(root+'/utils/design')
;(async()=>{
 const db=await openStore({kind:'sqlite',file:':memory:'})
 try{
 const service=createService(db,{secret:require('node:crypto').randomUUID(),authenticateCode:async code=>({openid:code,nickname:code})})
 let count=0
 async function req(who,method,path,body={},status=200,query={}){
 const r=await service.dispatch({method,url:'/api/'+path,headers:who?{authorization:'Bearer '+who}:{},body,query})
 assert.equal(r.status,status,path+' '+r.body.message)
 console.log(++count,method,path,status,r.body.message);return r.body.data
 }
 async function login(code){let x=await service.dispatch({method:'POST',url:'/api/auth/login',body:{code}});assert.equal(x.status,200);return x.body.token}
 const A=await login('A'),B=await login('B');assert.ok(A&&B&&A!==B)
 const d=D.createDesign(await req(A,'GET','patterns/zj-001'));d.challengeId='c1';d.carrier.id='bag'
 const work=()=>req(A,'POST','works',{name:'锦上春山',design:d})
 await req(A,'POST','works',{name:'锦上春山',design:d},400)
 const join=()=>req(A,'POST','challenges/join',{id:'c1'})
 assert.equal((await join()).newJoin,true);assert.equal((await join()).newJoin,false)
 const w=await work(),pub={workId:w.id,title:'锦上春山',caption:'侗锦与帆布包'}
 const stat=async exp=>{let c=(await req(A,'GET','challenges')).find(c=>c.id==='c1');let v=[c.joinCount,c.submissionCount,c.completedCount,c.progress];assert.deepEqual(v,exp);console.log('参与/投稿/完成/百分比',...v)}
 await stat([1,0,0,0]);await req(B,'POST','community/publish',pub,404)
 const send=()=>req(A,'POST','community/publish',pub)
 const p=await send(),url='community/'+p.id;assert.equal((await send()).id,p.id);await stat([1,1,1,100])
 assert.ok((await req(B,'GET','community',{},200,{challengeId:'c1'})).some(x=>x.id===p.id))
 const get=()=>req(B,'GET',url), react=(k,active)=>req(B,'POST',url+'/'+k,{active})
 await req(null,'POST',url+'/like',{active:true},401);await req(B,'POST',url+'/like',{active:1},400)
 assert.equal((await react('like',true)).likeCount,1);assert.equal((await react('like',true)).likeCount,1)
 await react('favorite',true);let b=await react('like',false);assert.deepEqual([b.likeCount,b.favoriteCount],[0,1])
 await react('like',true);await req(B,'POST','materials/favorite',{id:'zj-001',favorited:true})
 for(const text of ['   ','文'.repeat(281)])await req(B,'POST',url+'/comments',{content:text},400)
 await req(B,'POST',url+'/comments',{content:'这组侗锦适合做书签。'})
 const a=await req(A,'GET',url);assert.deepEqual([a.likeCount,a.favoriteCount,a.commentCount,a.liked,a.comments[0].author],[1,1,1,false,'B'])
 console.log('A 回看：点赞 1，收藏 1，评论 1；A 本人未点赞')
 d.elements[0].rotation=45;assert.equal((await work()).id,w.id);assert.equal((await get()).design.elements[0].rotation,0)
 assert.equal((await send()).design.elements[0].rotation,45);assert.equal((await get()).commentCount,1)
 await req(B,'DELETE',url,{},404);await req(A,'DELETE',url);await req(B,'GET',url,{},404);await req(B,'POST',url+'/comments',{content:'补充'},404)
 await stat([1,0,0,0]);assert.ok((await req(A,'GET','works')).some(x=>x.id===w.id));assert.ok((await req(B,'GET','materials/favorites')).some(x=>x.id==='zj-001'))
 const p2=await send();assert.notEqual(p2.id,p.id);assert.deepEqual([p2.likeCount,p2.favoriteCount,p2.commentCount],[0,0,0])
 console.log('再次发布：新帖三项计数均为 0；原作品与素材收藏保留。全部断言通过。')
 }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
