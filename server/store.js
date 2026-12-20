const {createCommunityStore}=require('./community-store.js')
const path = require('node:path')
const fs = require('node:fs')
const { PATTERNS, PALETTES, CHALLENGES } = require('../utils/mock.js')

function parseJson(value) {
  return typeof value === 'string' ? JSON.parse(value) : value
}

async function openStore(options = {}) {
  const kind = options.kind || process.env.DB_DRIVER || 'sqlite'
  let query, run, close
  if (kind === 'mysql') {
    const mysql = require('mysql2/promise')
    const pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'wenchuang', charset: 'utf8mb4', connectionLimit: 5
    })
    query = async (sql, args = []) => (await pool.execute(sql, args))[0]
    run = async (sql, args = []) => (await pool.execute(sql, args))[0]
    close = () => pool.end()
    const columns = await query('SHOW COLUMNS FROM T_Design')
    if (!columns.some(c => c.Field === 'clientId')) {
      await run('ALTER TABLE T_Design ADD COLUMN clientId VARCHAR(64) NULL')
      await run("UPDATE T_Design SET clientId=CONCAT('legacy-',id) WHERE clientId IS NULL")
      await run('ALTER TABLE T_Design MODIFY clientId VARCHAR(64) NOT NULL, ADD UNIQUE KEY uq_design_client(ownerId,clientId)')
    }
  } else if (kind === 'sqlite') {
    const { DatabaseSync } = require('node:sqlite')
    const file = options.file || process.env.SQLITE_FILE || path.join(__dirname, 'data', 'wenchuang.sqlite')
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
    const db = new DatabaseSync(file)
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
    db.exec(fs.readFileSync(path.join(__dirname, 'schema.sqlite.sql'), 'utf8'))
    query = async (sql, args = []) => db.prepare(sql).all(...args)
    run = async (sql, args = []) => db.prepare(sql).run(...args)
    close = async () => db.close()
  } else throw new Error('DB_DRIVER must be sqlite or mysql')

  const mysql = kind === 'mysql'
  const designColumns=await query(mysql?'SHOW COLUMNS FROM T_Design':'PRAGMA table_info(T_Design)')
  if(!designColumns.some(c=>(mysql?c.Field:c.name)==='previewUrl'))await run("ALTER TABLE T_Design ADD COLUMN previewUrl "+(mysql?"VARCHAR(512)":"TEXT")+" DEFAULT ''")
  const insertIgnore = mysql ? 'INSERT IGNORE' : 'INSERT OR IGNORE'
  const userUpdate = mysql ? 'ON DUPLICATE KEY UPDATE nickname=VALUES(nickname)' : 'ON CONFLICT(openid) DO UPDATE SET nickname=excluded.nickname'
  const patternUpdate = mysql
    ? 'ON DUPLICATE KEY UPDATE name=VALUES(name),category=VALUES(category),imageUrl=VALUES(imageUrl),dynasty=VALUES(dynasty),culturalMeaning=VALUES(culturalMeaning),styleTag=VALUES(styleTag)'
    : 'ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,imageUrl=excluded.imageUrl,dynasty=excluded.dynasty,culturalMeaning=excluded.culturalMeaning,styleTag=excluded.styleTag'
  for (const p of PATTERNS) {
    await run('INSERT INTO T_Pattern(id,name,category,imageUrl,dynasty,culturalMeaning,styleTag) VALUES(?,?,?,?,?,?,?) ' + patternUpdate,
      [p.id,p.name,p.cat,p.img,p.dynasty,p.desc,JSON.stringify(p.tags)])
  }
  for (const c of CHALLENGES) {
    const update = mysql ? 'ON DUPLICATE KEY UPDATE title=VALUES(title),description=VALUES(description),joinCount=VALUES(joinCount),isHot=VALUES(isHot)'
      : 'ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,joinCount=excluded.joinCount,isHot=excluded.isHot'
    await run('INSERT INTO T_Challenge(id,title,description,joinCount,isHot) VALUES(?,?,?,?,?) ' + update,
      [c.id,c.title,c.desc,c.joinCount,c.hot ? 1 : 0])
  }
  const store = {
    kind, close,
    async health() { await query('SELECT 1 AS ready'); return { database: kind, status: 'running' } },
    async ensureUser(user) {
      await run('INSERT INTO T_User(openid,nickname) VALUES(?,?) ' + userUpdate, [user.openid,user.nickname])
    },
    async patterns(cat = '全部') {
      const rows = await query('SELECT * FROM T_Pattern' + (cat === '全部' ? '' : ' WHERE category=?'), cat === '全部' ? [] : [cat])
      return rows.map(row => ({
        id: row.id, name: row.name, type: (PATTERNS.find(p => p.id===row.id) || {}).type || row.id,
        img: row.imageUrl, dynasty: row.dynasty, cat: row.category, desc: row.culturalMeaning,
        tags: parseJson(row.styleTag) || []
      })).sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true}))
    },
    async saveWork(user, design, name, previewUrl='') {
      const first = design.elements[0]
      const product = require('../utils/design.js').CARRIERS.find(c => c.key === design.carrier.id).name
      const palette = PALETTES[first.color].name
      const update = mysql ? 'ON DUPLICATE KEY UPDATE name=VALUES(name),compositionData=VALUES(compositionData),colorScheme=VALUES(colorScheme),product=VALUES(product),imageUrl=VALUES(imageUrl),previewUrl=VALUES(previewUrl),updateTime=CURRENT_TIMESTAMP'
        : 'ON CONFLICT(ownerId,clientId) DO UPDATE SET name=excluded.name,compositionData=excluded.compositionData,colorScheme=excluded.colorScheme,product=excluded.product,imageUrl=excluded.imageUrl,previewUrl=excluded.previewUrl,updateTime=CURRENT_TIMESTAMP'
      await run('INSERT INTO T_Design(ownerId,clientId,name,compositionData,colorScheme,product,imageUrl,previewUrl) VALUES(?,?,?,?,?,?,?,?) ' + update,
        [user.openid,design.clientId,name,JSON.stringify(design),palette,product,first.img,previewUrl])
      const [row] = await query('SELECT * FROM T_Design WHERE ownerId=? AND clientId=?',[user.openid,design.clientId])
      return workFromRow(row)
    },
    async works(user) {
      return (await query('SELECT * FROM T_Design WHERE ownerId=? ORDER BY updateTime DESC,id DESC',[user.openid])).map(workFromRow)
    },
    async work(user,id) {
      const [row] = await query('SELECT * FROM T_Design WHERE ownerId=? AND id=?',[user.openid,id])
      return row ? workFromRow(row) : null
    },
    async challenges(user) {
      const rows=await query('SELECT c.*, (SELECT COUNT(*) FROM T_ChallengeJoin j WHERE j.challengeId=c.id) AS participants, (SELECT COUNT(*) FROM T_Post p WHERE p.challengeId=c.id) AS submissions, (SELECT COUNT(DISTINCT p.ownerId) FROM T_Post p WHERE p.challengeId=c.id) AS completed FROM T_Challenge c ORDER BY c.id')
      const joins=user?await query('SELECT challengeId FROM T_ChallengeJoin WHERE openid=?',[user.openid]):[]
      const ownPosts=user?await query("SELECT DISTINCT challengeId FROM T_Post WHERE ownerId=? AND challengeId<>''",[user.openid]):[]
      return rows.map(c=>{
        const seed=CHALLENGES.find(item=>item.id===c.id)
        const joinCount=Number(c.participants),completedCount=Number(c.completed),submissionCount=Number(c.submissions)
        return {id:c.id,title:c.title,desc:c.description,rule:seed?.rule||'',theme:seed?.theme||'',cover:seed?.cover||'/images/featured/zj.jpg',joinCount,completedCount,submissionCount,
          hot:!!c.isHot,progress:joinCount?Math.min(100,Math.round(completedCount*100/joinCount)):0,joined:joins.some(j=>j.challengeId===c.id),submitted:ownPosts.some(p=>p.challengeId===c.id)}
      })
    },
    async join(user,id) {
      const [challenge]=await query('SELECT id FROM T_Challenge WHERE id=?',[id])
      if (!challenge) return null
      const result=await run(insertIgnore+' INTO T_ChallengeJoin(challengeId,openid) VALUES(?,?)',[id,user.openid])
      return { joined:true, newJoin:Number(mysql?result.affectedRows:result.changes)>0 }
    }
  }
  store.community=await createCommunityStore({query,run,mysql,insertIgnore})
  return store
}

function workFromRow(row) {
  const data = parseJson(row.compositionData)
  const first = data.elements && data.elements[0]
  return { id:Number(row.id), name:row.name, type:first ? first.name : data.type, img:row.imageUrl, previewUrl:row.previewUrl||'',
    product:row.product, pal:row.colorScheme, composition:data.arrangement||data.composition,
    design:first ? data : null, createdAt:row.createTime, updatedAt:row.updateTime }
}
module.exports = { openStore }
