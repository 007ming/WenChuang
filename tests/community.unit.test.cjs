// 纹创 · 任务十一。执行 node --test tests/community.unit.test.cjs
// 使用生产模块。每个服务用例创建独立的存储替身，不使用数据库或网络。
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {validateChallenge} = require('../utils/challenges.js')
const {createCommunityHandler} = require('../server/community-service.js')
const A = {openid:'A'}, B = {openid:'B'}
const design = (challengeId='c1',arrangement='single') => ({
  challengeId, arrangement, elements:[{patternId:'zj-001'}], carrier:{id:'bag'}
})
// 统一编号和报告描述。只要一个断言失败，node:test 即返回非零退出码。
const cases=[]
function unit(id,name,input,expected,run) {
  cases.push({id,name,input,expected})
  test(id+' '+name,run)
}
function rule(id,name,input,key,obj,caption,err) {
  unit(id,name,input,err?'拒绝：'+err:'通过：'+key,()=>{
    if (err) assert.throws(()=>validateChallenge(key,obj,caption),
      e=>e instanceof Error && e.message.includes(err))
    else assert.equal(validateChallenge(key,obj,caption).id,key)
  })
}
rule('A01','基础挑战','c1，1 枚纹样','c1',design(),'')
rule('A02','未知主题','编号 c9','c9',design('c9'),'','挑战不存在')
rule('A03','空画布','c1，元素数组为空','c1',{elements:[]},'','至少需要一个纹样')
rule('A04','说明下界外','c2，199 字加空格、换行','c2',design('c2'),'纹'.repeat(199)+' \n','至少需要 200 字')
rule('A05','说明下界','c2，199 个汉字加一个 🌸','c2',design('c2'),'纹'.repeat(199)+'🌸')
rule('A06','二方连续','c3，构图 b2','c3',design('c3','b2'),'')
rule('A07','四方连续','c3，构图 b4','c3',design('c3','b4'),'')
rule('A08','环形构图','c3，构图 circle','c3',design('c3','circle'),'','二方连续或四方连续')

// 调用记录用于核对操作的类型、次数和参数。模拟返回值是前置条件，不是数据库测试结果。
function fixture(cfg) {
  const calls=[]
  const work={id:7,design:design(cfg.key||'c1')}
  const post={id:12,design:work.design,liked:true}
  const spy=(name,value)=>async(...args)=>{calls.push([name,...args]);return value}
  const store={
    work:spy('work',cfg.missing?null:work),
    challenges:spy('challenges',[{id:work.design.challengeId,joined:!cfg.unjoined}]),
    patterns:spy('patterns',[]),
    community:{
      publish:spy('publish',post),react:spy('react',cfg.gone?null:post),
      comment:spy('comment',!cfg.gone),unpublish:spy('unpublish',!cfg.denied),
      posts:spy('posts',cfg.gone?[]:[post]),materials:spy('materials',[{id:'zj-001'}]),
      favoriteMaterialIds:spy('favoriteMaterialIds',[]),
      favoriteMaterial:spy('favoriteMaterial',{favorited:true}),
      comments:spy('comments',[{author:'B',content:'好'}])
    }
  }
  return {api:createCommunityHandler(store),calls,work}
}
function service(id,name,input,path,body,status,trace,check,cfg={}) {
  const expected=status+' · '+(cfg.out||({400:'参数无效',401:'需登录',404:'目标不可用'}[status]||'成功'))
  unit(id,name,input,expected,async()=>{
    const {api,calls,work}=fixture(cfg)
    const user=cfg.guest?null:(cfg.user||B)
    const response=await api.dispatch({method:cfg.method||'POST',url:'/api/'+path,user,body,query:cfg.query||{}})
    assert.equal(response.status,status)
    assert.equal(response.body.code,status===200?0:status)
    if(status!==200) {
      assert.equal(response.body.data,null)
      assert.match(response.body.message,cfg.reason||/./)
    }
    // 空序列意味着连存储查询也不能调用。失败用例显式约束不能发生的写操作。
    assert.deepEqual(calls.map(c=>c[0]),trace?trace.split(' '):[])
    if(check)check(calls,response.body.data,work)
  })
}
const postPath='community/publish',pub={workId:7,title:'锦上春山',caption:'侗锦'}
function publish(id,name,input,patch,status,trace,cfg={}) {
  const data={...pub,...patch}
  service(id,name,input,postPath,data,status,trace,(calls,result,work)=>{
    if(calls.length)assert.deepEqual(calls[0],['work',A,7])
    if(status===200){
      assert.deepEqual(calls.at(-1),['publish',A,work,data.title.trim(),data.caption.trim()])
      assert.equal(result.id,12)
    }
  },{user:A,...cfg})
}
const success='work challenges publish'
publish('B01','匿名投稿','无登录用户',{},401,'',{guest:true,reason:/登录/})
publish('B02','标题全空白','标题为空格和制表符',{title:' \t'},400,'',{reason:/标题/})
publish('B03','标题与说明上界','标题 80 字，说明 500 字',{title:'纹'.repeat(80),caption:'锦'.repeat(500)},200,success,{out:'返回帖子 12'})
publish('B04','标题越界','标题 81 字',{title:'纹'.repeat(81)},400,'',{reason:/标题/})
publish('B05','说明越界','说明 501 字',{caption:'文'.repeat(501)},400,'',{reason:/说明/})
publish('B06','无本人作品','按 A 与作品 7 查询为空',{},404,'work',{missing:true,reason:/完整设计/,out:'不发布'})
publish('B07','未报名','c1，参与标记为假',{},400,'work challenges',{unjoined:true,reason:/参与/,out:'要求先报名'})
publish('B08','挑战校验','c2，说明仅 2 字',{},400,'work challenges',{key:'c2',reason:/200/,out:'拒绝短说明'})
const path='community/12'
function react(id,name,input,kind,active,cfg={}) {
 const status=cfg.guest?401:typeof active!=='boolean'?400:cfg.gone?404:200
 service(id,name,input,path+'/'+kind,{active},status,status===400||status===401?'':'react',
  (calls,data)=>{if(calls.length)assert.deepEqual(calls[0],['react',B,12,kind,active])
   if(status===200)assert.equal(data.id,12)},cfg)
}
react('C01','设置点赞','B 对帖 12 设 like 为真','like',true,{out:'传入 like、真'})
react('C02','取消点赞','B 对帖 12 设 like 为假','like',false,{out:'传入 like、假'})
react('C03','收藏作品','B 设置 favorite 为真','favorite',true,{out:'传入收藏、真'})
react('C04','取消收藏','B 设置 favorite 为假','favorite',false,{out:'传入收藏、假'})
react('C05','类型错误','active 为数字 1','like',1,{reason:/状态无效/})
react('C06','匿名点赞','未登录，active 为真','like',true,{guest:true,reason:/登录/})
react('C07','旧帖互动','存储返回空帖子','favorite',true,{gone:true,reason:/撤回/,out:'帖子已失效'})
service('C08','单独收藏素材','B 收藏素材 zj-001','materials/favorite',{id:'zj-001',favorited:true},200,
 'materials patterns favoriteMaterialIds favoriteMaterial',(c,r)=>{
 assert.deepEqual(c.at(-1),['favoriteMaterial',B,'zj-001',true]);assert.equal(r.favorited,true)
 },{out:'走素材收藏接口'})
const detail='posts materials patterns favoriteMaterialIds comments'
function comment(id,name,input,content,status,cfg={}) {
 const trace=status===200?'comment '+detail:status===404?'comment':''
 service(id,name,input,path+'/comments',{content},status,trace,(c,r)=>{
   if(c.length)assert.deepEqual(c[0],['comment',B,12,content.trim()])
   if(status===200){assert.deepEqual(c.at(-1),['comments',12]);assert.equal(r.comments[0].author,'B');assert.equal(r.id,12)}
 },cfg)
}
comment('D01','最短评论','B 提交 1 个汉字','好',200,{out:'回查帖子详情'})
comment('D02','首尾空白','输入“  纹创  ”','  纹创  ',200,{out:'写入“纹创”'})
comment('D03','全空白','空格、换行、制表符',' \n\t',400,{reason:/评论/})
comment('D04','评论上界','280 个汉字','纹'.repeat(280),200,{out:'允许写入'})
comment('D05','超出上界','281 个汉字','纹'.repeat(281),400,{reason:/评论/})
comment('D06','非文本输入','content 为数字 123',123,400,{reason:/评论/})
comment('D07','匿名评论','未登录提交“好”','好',401,{guest:true,reason:/登录/})
comment('D08','目标已撤回','存储拒绝新增评论','好',404,{gone:true,reason:/撤回/,out:'不回查详情'})
function read(id,name,input,url,query,status,trace,check,cfg) {
 service(id,name,input,url,{},status,trace,check,{...cfg,query,method:'GET'})
}
read('E01','游客看详情','未登录访问帖 12',path,{},200,'posts materials patterns comments',
 (c,r)=>{assert.deepEqual(c[0],['posts',null,{id:12}]);assert.equal(r.materials[0].id,'zj-001')},{guest:true,out:'返回素材和评论'})
read('E02','读取旧帖','存储查询结果为空',path,{},404,'posts',null,{gone:true,reason:/撤回/,out:'不再查评论'})
read('E03','游客查收藏','favorite=1','community',{favorite:1},401,'',null,{guest:true,reason:/登录/})
read('E04','主题不存在','challengeId=c9','community',{challengeId:'c9'},404,'',null,{reason:/挑战不存在/,out:'拒绝筛选'})
read('E05','挑战筛选','challengeId=c1','community',{challengeId:'c1'},200,'posts',
 (c,r)=>{assert.deepEqual(c[0],['posts',B,{favorite:false,mine:false,challengeId:'c1'}]);assert.equal(r[0].id,12)},{out:'传入主题 c1'})
service('E06','作者撤回','A 撤回自己的帖 12',path,{},200,'unpublish',
 (c,r)=>{assert.deepEqual(c[0],['unpublish',A,12]);assert.equal(r,null)},{method:'DELETE',user:A,out:'成功，数据为空'})
service('E07','非作者撤回','B 撤回，存储返回假',path,{},404,'unpublish',
 c=>assert.deepEqual(c[0],['unpublish',B,12]),{method:'DELETE',denied:true,reason:/自己/,out:'只能撤回本人帖'})
service('E08','游客撤回','未登录删除帖 12',path,{},401,'',null,{method:'DELETE',guest:true,reason:/登录/})
if(process.env.WC11_CATALOG==='yes')require('node:fs').writeFileSync('results/catalog.json',JSON.stringify(cases,null,2))
