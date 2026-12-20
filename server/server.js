const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { openStore } = require('./store.js')
const { createService } = require('./service.js')
const {seedShowcase}=require('./showcase.js')

async function start() {
  const config=path.join(__dirname,'.env')
  if (fs.existsSync(config) && typeof process.loadEnvFile==='function') process.loadEnvFile(config)
  const store=await openStore()
  if(process.env.SEED_SHOWCASE!=='false')await seedShowcase(store)
  const service=createService(store)
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','*')
    res.setHeader('Access-Control-Allow-Headers','Content-Type,Authorization')
    res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS')
    if (req.method==='OPTIONS') { res.writeHead(204); res.end(); return }
    let result
    try {
      const url=new URL(req.url,'http://localhost')
      const chunks=[]
      let bytes=0
      for await(const chunk of req) {
        bytes+=chunk.length
        if(bytes>10*1024*1024) throw Object.assign(new Error('请求数据过大'),{status:413})
        chunks.push(chunk)
      }
      const data=chunks.length?JSON.parse(Buffer.concat(chunks).toString('utf8')):{}
      result=await service.dispatch({method:req.method,url:url.pathname,query:Object.fromEntries(url.searchParams),headers:req.headers,body:data})
    } catch(error) {
      const status=error.status||400
      result={status,body:{code:status,message:error.status?error.message:'无效 JSON 请求',data:null}}
    }
    res.writeHead(result.status,result.headers||{'content-type':'application/json; charset=utf-8'})
    res.end(result.raw||JSON.stringify(result.body))
  })
  const port=Number(process.env.PORT||3001)
  const host=process.env.HOST||'127.0.0.1'
  server.listen(port,host,()=>console.log('纹创 API: http://'+host+':'+port+'/api, DB='+store.kind))
  return {server,store,service}
}
if (require.main===module) start().catch(error=>{console.error(error);process.exitCode=1})
module.exports={start}
