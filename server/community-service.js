const { asset,saveUpload,DEFAULT_UPLOAD }=require('./material-files.js')
const {findChallenge,validateChallenge}=require('../utils/challenges.js')
const ok=(data,message='ok')=>({status:200,body:{code:0,message,data}})
const fail=(status,message)=>({status,body:{code:status,message,data:null}})
const checkId=id=>Number.isSafeInteger(Number(id))&&Number(id)>0
function createCommunityHandler(store,options={}){
  const uploadDir=options.uploadDir||DEFAULT_UPLOAD
  async function allMaterials(user) {
    const [materials,legacy]=await Promise.all([store.community.materials(user),store.patterns()])
    const favorites=user?await store.community.favoriteMaterialIds(user):[]
    return [...materials,...legacy.map(item=>({...item,source:'legacy',thumb:item.img,favorited:favorites.includes(item.id)}))]
  }
  async function postDetail(user,id) {
    const post=(await store.community.posts(user,{id}))[0]
    if(!post)return null
    const ids=[...new Set(post.design.elements.map(e=>e.patternId))]
    const materials=(await allMaterials(user)).filter(m=>ids.includes(m.id))
    return {...post,materials,comments:await store.community.comments(id)}
  }
  async function dispatch({method,url,body,query,user}) {
    if(method==='GET'&&(/^\/api\/material-images\//.test(url)||/^\/api\/legacy-images\//.test(url))){
      const image=asset(url,uploadDir)
      return image?{status:200,headers:{'content-type':image.mime,'cache-control':'public,max-age=86400'},raw:image.data}:fail(404,'图片不存在')
    }
    if(method==='GET'&&url==='/api/patterns'){
      const list=await store.community.materials(user,{cat:query.cat,source:query.source,search:query.search})
      if(query.cat&&query.cat!=='全部'&&!['盘扣纹','织锦纹','刺绣纹'].includes(query.cat))return ok(await store.patterns(query.cat))
      return ok(list)
    }
    if(method==='GET'&&url.startsWith('/api/patterns/')){
      const item=(await allMaterials(user)).find(m=>m.id===url.split('/').pop())
      return item?ok(item):fail(404,'没有找到这枚纹样')
    }
    if(method==='GET'&&url==='/api/elements')return ok(await allMaterials(user))
    if(method==='GET'&&url==='/api/community'){
      const favorite=query.favorite==='1'||query.favorite===1, mine=query.mine==='1'||query.mine===1
      if((favorite||mine)&&!user)return fail(401,'请先登录查看个人作品')
      const challengeId=String(query.challengeId||'')
      if(challengeId&&!findChallenge(challengeId))return fail(404,'挑战不存在')
      return ok(await store.community.posts(user,{favorite,mine,challengeId}))
    }
    const postMatch=/^\/api\/community\/(\d+)(?:\/(like|favorite|comments))?$/.exec(url)
    if(method==='GET'&&postMatch&&!postMatch[2]){
      const detail=await postDetail(user,Number(postMatch[1]))
      return detail?ok(detail):fail(404,'作品不存在或已撤回')
    }
    if(url==='/api/materials/favorites'||url==='/api/materials/mine'||url==='/api/materials/favorite'||url==='/api/materials/upload'||url==='/api/community/publish'||postMatch){
      if(!user)return fail(401,'请先登录后再进行社区互动')
      if(method==='GET'&&url==='/api/materials/favorites'){
        const ids=await store.community.favoriteMaterialIds(user)
        const materials=await allMaterials(user)
        return ok(ids.map(id=>materials.find(m=>m.id===id)).filter(Boolean))
      }
      if(method==='GET'&&url==='/api/materials/mine')return ok(await store.community.materials(user,{mine:true}))
      if(method==='POST'&&url==='/api/materials/favorite'){
        if(typeof body.favorited!=='boolean')return fail(400,'收藏状态无效')
        if(!(await allMaterials(user)).some(m=>m.id===body.id))return fail(404,'素材不存在')
        return ok(await store.community.favoriteMaterial(user,body.id,body.favorited),body.favorited?'已收藏素材':'已取消收藏')
      }
      if(method==='POST'&&url==='/api/materials/upload'){
        try{return ok(await saveUpload(store,user,body,uploadDir),'素材已上传到共享素材库')}
        catch(error){return fail(400,error.message)}
      }
      if(method==='POST'&&url==='/api/community/publish'){
        const title=typeof body.title==='string'?body.title.trim():''
        const caption=typeof body.caption==='string'?body.caption.trim():''
        if(!checkId(body.workId)||!title||title.length>80||caption.length>500)return fail(400,'请选择已保存作品，填写 1–80 字标题，说明不超过 500 字')
        const work=await store.work(user,Number(body.workId))
        if(!work||!work.design)return fail(404,'没有找到你的完整设计作品')
        if(work.design.challengeId){
          if(!(await store.challenges(user)).some(c=>c.id===work.design.challengeId&&c.joined))return fail(400,'请先在社区参与该创意挑战')
          try{validateChallenge(work.design.challengeId,work.design,caption)}catch(error){return fail(400,error.message)}
        }
        return ok(await store.community.publish(user,work,title,caption),'已发布到社区')
      }
      if(postMatch){
        const id=Number(postMatch[1]),kind=postMatch[2]
        if(method==='POST'&&(kind==='like'||kind==='favorite')){
          if(typeof body.active!=='boolean')return fail(400,'互动状态无效')
          const post=await store.community.react(user,id,kind,body.active)
          return post?ok(post):fail(404,'作品不存在或已撤回')
        }
        if(method==='POST'&&kind==='comments'){
          const content=typeof body.content==='string'?body.content.trim():''
          if(!content||content.length>280)return fail(400,'请输入 1–280 字评论')
          if(!await store.community.comment(user,id,content))return fail(404,'作品不存在或已撤回')
          return ok(await postDetail(user,id),'评论发布成功')
        }
        if(method==='DELETE'&&!kind){
          return await store.community.unpublish(user,id)?ok(null,'已撤回作品'):fail(404,'只能撤回自己的作品')
        }
      }
    }
    return null
  }
  return {dispatch,allMaterials}
}
module.exports={createCommunityHandler}
