const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const os=require('node:os')
const path=require('node:path')
const {openStore}=require('../server/store')
const {createService}=require('../server/service')
const {seedShowcase}=require('../server/showcase')
const D=require('../utils/design')

async function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wc-page-'))
  const store=await openStore({file:':memory:'})
  t.after(async()=>{await store.close();fs.rmSync(dir,{recursive:true,force:true})})
  await seedShowcase(store)
  const service=createService(store,{secret:'ui-test',allowDemo:true,uploadDir:dir})
  const login=await service.dispatch({method:'POST',url:'/api/auth/login',body:{code:'demo',demoName:'页面测试纹友'}})
  const headers={authorization:'Bearer '+login.body.token}
  const app={globalData:{userInfo:login.body.data,baseUrl:'http://127.0.0.1:3001/api'}}
  const call=async(method,url,body={},query={})=>{
    const res=await service.dispatch({method,url,headers,body,query})
    if(res.status!==200)throw Object.assign(new Error(res.body.message),{status:res.status})
    return res.body
  }
  const api={getCommunity:(filter,challengeId)=>call('GET','/api/community',{},filter==='challenge'?{challengeId}:{}),getChallenges:()=>call('GET','/api/challenges'),joinChallenge:id=>call('POST','/api/challenges/join',{id}),getPost:id=>call('GET','/api/community/'+id),
    react:(id,kind,active)=>call('POST','/api/community/'+id+'/'+kind,{active}),
    favoriteMaterial:(id,favorited)=>call('POST','/api/materials/favorite',{id,favorited}),
    comment:(id,content)=>call('POST','/api/community/'+id+'/comments',{content}),
    uploadMaterial:body=>call('POST','/api/materials/upload',body)}
  const messages=[],redirects=[]
  const image=path.join(__dirname,'../server/materials/cx-010.jpg')
  const wx={
    redirectTo:r=>redirects.push(r.url),navigateTo:r=>redirects.push(r.url),switchTab:r=>redirects.push(r.url),
    chooseImage:options=>options.success({tempFilePaths:[image],tempFiles:[{size:fs.statSync(image).size}]}),
    getFileSystemManager:()=>({readFile:options=>options.success({data:fs.readFileSync(options.filePath).toString('base64')})}),
    showToast:options=>messages.push(options.title),showModal:options=>messages.push(options.content)
  }
  const F={toast:title=>messages.push(title),explain:(title,error)=>messages.push(title+': '+(error.message||error)),loginRequired:()=>false}
  const I={material:m=>({...m,viewImg:m.img,viewThumb:m.thumb,sourceLabel:m.source}),render:D.renderItems}
  function load(rel){
    let d
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',rel),'utf8'),{
      Page:c=>d=c,getApp:()=>app,wx,require:r=>r.includes('utils/image-loader')?require('../utils/image-loader.js'):r.includes('api/index')?api:r.includes('utils/images')?I:r.includes('utils/feedback')?F:D
    })
    return {...d,data:structuredClone(d.data),setData(patch){Object.assign(this.data,patch)}}
  }
  return {load,api,messages,redirects,app}
}
const event=data=>({currentTarget:{dataset:data}})
test('UI01 社区页面点赞、详情素材收藏和评论调用真实服务并刷新状态',async t=>{
  const f=await setup(t),feed=f.load('pages/community/community.js')
  await feed.load()
  assert.equal(feed.data.posts.length,3)
  const id=feed.data.posts[0].id
  await feed.react(event({id,kind:'like'}))
  assert.equal(feed.data.posts[0].liked,true)
  assert.equal(feed.data.posts[0].likeCount,1)
  const detail=f.load('pages/community-detail/community-detail.js');detail._id=id;await detail.load();await new Promise(setImmediate)
  assert.ok(detail.data.post.materials.length)
  await detail.favoriteMaterial(event({id:detail.data.post.materials[0].id}))
  assert.equal(detail.data.post.materials[0].favorited,true)
  detail.input({detail:{value:'这幅作品很好看'}});await detail.send();await new Promise(setImmediate)
  assert.equal(detail.data.comment,'');assert.equal(detail.data.post.comments[0].content,'这幅作品很好看')
  assert.ok(f.messages.includes('评论发布成功'))
})
test('UI02 上传页面读取真实JPG、填写分类并上传，跳到素材详情',async t=>{
  const f=await setup(t),p=f.load('pages/upload/upload.js')
  p.choose();p.name({detail:{value:'上传页面测试'}});p.category({detail:{value:'2'}});p.desc({detail:{value:'实际图片上传'}})
  await p.upload()
  assert.match(f.redirects.at(-1),/pages\/pattern-detail\/pattern-detail\?id=up-/)
  assert.ok(f.messages.includes('素材上传成功'))
  assert.equal(p.data.uploading,false)
})

test('UI03 社区直接进入创意挑战、参加并携带挑战ID跳转创作',async t=>{
 const f=await setup(t),feed=f.load('pages/community/community.js')
 feed.setData({filter:'challenge'})
 await feed.load()
 assert.equal(feed.data.challenges.length,3)
 assert.equal(feed.data.selectedChallenge,'c1')
 assert.equal(feed.data.posts.length,0)
 await feed.joinChallenge(event({id:'c3'}))
 assert.equal(f.app.globalData.challengeId,'c3')
 assert.match(f.redirects.at(-1),/pages\/studio\/studio/)
 await feed.load()
 assert.equal(feed.data.challenges.find(c=>c.id==='c3').joined,true)
 assert.equal(feed.data.selectedChallenge,'c3')
})
