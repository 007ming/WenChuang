const fs = require('node:fs')
const path = require('node:path')
const {findChallenge}=require('../utils/challenges.js')

const CATEGORIES = ['盘扣纹', '织锦纹', '刺绣纹']
const parse = value => typeof value === 'string' ? JSON.parse(value) : value

async function createCommunityStore({ query, run, mysql, insertIgnore }) {
  const schema = fs.readFileSync(path.join(__dirname, mysql ? 'community.mysql.sql' : 'community.sqlite.sql'), 'utf8')
  for (const statement of schema.split(';').map(s => s.trim()).filter(Boolean)) await run(statement)
  const columns=await query(mysql?'SHOW COLUMNS FROM T_Material':'PRAGMA table_info(T_Material)')
  if(!columns.some(c=>(mysql?c.Field:c.name)==='knowledgeJson')) await run('ALTER TABLE T_Material ADD COLUMN knowledgeJson '+(mysql?'JSON NULL':'TEXT'))
  const postColumns=await query(mysql?'SHOW COLUMNS FROM T_Post':'PRAGMA table_info(T_Post)')
  if(!postColumns.some(c=>(mysql?c.Field:c.name)==='challengeId')){
    await run("ALTER TABLE T_Post ADD COLUMN challengeId "+(mysql?"VARCHAR(32)":"TEXT")+" NOT NULL DEFAULT ''")
    await run(mysql?"UPDATE T_Post SET challengeId=COALESCE(JSON_UNQUOTE(JSON_EXTRACT(design,'$.challengeId')),'')":"UPDATE T_Post SET challengeId=COALESCE(json_extract(design,'$.challengeId'),'')")
  }
  if(!postColumns.some(c=>(mysql?c.Field:c.name)==='previewUrl'))await run("ALTER TABLE T_Post ADD COLUMN previewUrl "+(mysql?"VARCHAR(512)":"TEXT")+" DEFAULT ''")
  const knowledge=JSON.parse(fs.readFileSync(path.join(__dirname,'materials','knowledge.json'),'utf8'))
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, 'materials', 'catalog.json'), 'utf8'))
  const updateMaterial = mysql
    ? 'ON DUPLICATE KEY UPDATE name=VALUES(name),category=VALUES(category),imageUrl=VALUES(imageUrl),thumbUrl=VALUES(thumbUrl),description=VALUES(description),originalName=VALUES(originalName)'
    : 'ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,imageUrl=excluded.imageUrl,thumbUrl=excluded.thumbUrl,description=excluded.description,originalName=excluded.originalName'
  for (const p of catalog) {
    await run('INSERT INTO T_Material(id,name,category,imageUrl,thumbUrl,description,originalName,source) VALUES(?,?,?,?,?,?,?,?) '+updateMaterial,
      [p.id,p.name,p.cat,p.img,p.thumb,p.desc,p.originalName,'library'])
  }
  const format = row => ({id:row.id,name:row.name,cat:row.category,type:row.category,img:row.imageUrl,thumb:row.thumbUrl,
    desc:row.description,tags:[row.category],source:row.source,originalName:row.originalName,author:row.author||'',favorited:!!row.favorited,
    knowledge:knowledge[row.id]||(row.knowledgeJson?parse(row.knowledgeJson):null)})
  async function materials(user, filters={}) {
    const where=[], args=[user ? user.openid : '']
    if (filters.cat && filters.cat!=='全部') {where.push('m.category=?');args.push(filters.cat)}
    if (filters.source==='user') where.push("m.source='user'")
    if (filters.source==='library') where.push("m.source='library'")
    if (filters.mine && user) {where.push('m.ownerId=?');args.push(user.openid)}
    const rows=await query('SELECT m.*,u.nickname AS author, EXISTS(SELECT 1 FROM T_MaterialFavorite f WHERE f.materialId=m.id AND f.ownerId=?) AS favorited FROM T_Material m LEFT JOIN T_User u ON u.openid=m.ownerId '+(where.length?'WHERE '+where.join(' AND '):'')+' ORDER BY CASE WHEN m.source=\'library\' THEN 0 ELSE 1 END,m.id',args)
    const items=rows.map(format)
    const term=String(filters.search||"").trim().slice(0,60).toLowerCase()
    return term?items.filter(item=>[item.name,item.cat,item.originalName,item.desc,item.knowledge?.motif,item.knowledge?.meaning,item.knowledge?.visual,item.knowledge?.origin].some(v=>String(v||"").toLowerCase().includes(term))):items
  }
  async function posts(user, filters={}) {
    const owner=user ? user.openid : ''
    const args=[owner,owner], where=[]
    if (filters.id!==undefined) {where.push('p.id=?');args.push(filters.id)}
    if (filters.challengeId) {where.push('p.challengeId=?');args.push(filters.challengeId)}
    if (filters.favorite) {where.push("EXISTS(SELECT 1 FROM T_PostReaction r WHERE r.postId=p.id AND r.ownerId=? AND r.kind='favorite')");args.push(owner)}
    if (filters.mine) {where.push('p.ownerId=?');args.push(owner)}
    const sql="SELECT p.*,u.nickname AS author,"+
      "(SELECT COUNT(*) FROM T_PostReaction r WHERE r.postId=p.id AND r.kind='like') AS likes,"+
      "(SELECT COUNT(*) FROM T_PostReaction r WHERE r.postId=p.id AND r.kind='favorite') AS favorites,"+
      "(SELECT COUNT(*) FROM T_PostComment c WHERE c.postId=p.id) AS comments,"+
      "EXISTS(SELECT 1 FROM T_PostReaction r WHERE r.postId=p.id AND r.ownerId=? AND r.kind='like') AS liked,"+
      "EXISTS(SELECT 1 FROM T_PostReaction r WHERE r.postId=p.id AND r.ownerId=? AND r.kind='favorite') AS favorited"+
      " FROM T_Post p JOIN T_User u ON u.openid=p.ownerId "+(where.length?'WHERE '+where.join(' AND '):'')+' ORDER BY p.id DESC LIMIT 60'
    const rows=await query(sql,args)
    return rows.map(row=>({id:Number(row.id),workId:Number(row.workId),title:row.title,caption:row.caption,author:row.author,challengeId:row.challengeId||'',challengeTitle:findChallenge(row.challengeId)?.title||'',previewUrl:row.previewUrl||'',
      mine:row.ownerId===owner,design:parse(row.design),createdAt:row.createTime,likeCount:Number(row.likes),favoriteCount:Number(row.favorites),
      commentCount:Number(row.comments),liked:!!row.liked,favorited:!!row.favorited}))
  }
  return {
    materials, posts,
    async addMaterial(user, item) {
      await run('INSERT INTO T_Material(id,ownerId,name,category,imageUrl,thumbUrl,description,originalName,source,knowledgeJson) VALUES(?,?,?,?,?,?,?,?,?,?)',
        [item.id,user.openid,item.name,item.cat,item.img,item.thumb,item.desc,item.originalName,'user',JSON.stringify(item.knowledge||{})])
      return (await materials(user)).find(m=>m.id===item.id)
    },
    async favoriteMaterial(user,id,active) {
      if(active) await run(insertIgnore+' INTO T_MaterialFavorite(ownerId,materialId) VALUES(?,?)',[user.openid,id])
      else await run('DELETE FROM T_MaterialFavorite WHERE ownerId=? AND materialId=?',[user.openid,id])
      return {id,favorited:active}
    },
    async favoriteMaterialIds(user) {return (await query('SELECT materialId FROM T_MaterialFavorite WHERE ownerId=? ORDER BY createTime DESC',[user.openid])).map(f=>f.materialId)},
    async publish(user,work,title,caption) {
      const update=mysql?'ON DUPLICATE KEY UPDATE title=VALUES(title),caption=VALUES(caption),design=VALUES(design),challengeId=VALUES(challengeId),previewUrl=VALUES(previewUrl),updateTime=CURRENT_TIMESTAMP'
        :'ON CONFLICT(ownerId,workId) DO UPDATE SET title=excluded.title,caption=excluded.caption,design=excluded.design,challengeId=excluded.challengeId,previewUrl=excluded.previewUrl,updateTime=CURRENT_TIMESTAMP'
      await run('INSERT INTO T_Post(ownerId,workId,title,caption,design,challengeId,previewUrl) VALUES(?,?,?,?,?,?,?) '+update,
        [user.openid,work.id,title,caption,JSON.stringify(work.design),work.design.challengeId||'',work.previewUrl||''])
      const [row]=await query('SELECT id FROM T_Post WHERE ownerId=? AND workId=?',[user.openid,work.id])
      return (await posts(user,{id:Number(row.id)}))[0]
    },
    async react(user,postId,kind,active) {
      if (!(await posts(user,{id:postId})).length) return null
      if (active) await run(insertIgnore+' INTO T_PostReaction(postId,ownerId,kind) VALUES(?,?,?)',[postId,user.openid,kind])
      else await run('DELETE FROM T_PostReaction WHERE postId=? AND ownerId=? AND kind=?',[postId,user.openid,kind])
      return (await posts(user,{id:postId}))[0]
    },
    async comment(user,postId,content) {
      if (!(await posts(user,{id:postId})).length) return false
      await run('INSERT INTO T_PostComment(postId,ownerId,content) VALUES(?,?,?)',[postId,user.openid,content])
      return true
    },
    async comments(postId) {
      return (await query('SELECT c.id,c.content,c.createTime,u.nickname AS author FROM T_PostComment c JOIN T_User u ON u.openid=c.ownerId WHERE c.postId=? ORDER BY c.id DESC LIMIT 100',[postId]))
        .map(c=>({id:Number(c.id),content:c.content,author:c.author,createdAt:c.createTime}))
    },
    async unpublish(user,id) {
      const result=await run('DELETE FROM T_Post WHERE ownerId=? AND id=?',[user.openid,id])
      return Number(mysql?result.affectedRows:result.changes)>0
    }
  }
}
module.exports={createCommunityStore,CATEGORIES}
