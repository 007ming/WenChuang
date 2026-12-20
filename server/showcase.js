const D=require('../utils/design.js')
const {PALETTES}=require('../utils/mock.js')
async function seedShowcase(store){
  const author={openid:'showcase_wenchuang',nickname:'纹创 · 示范作品'}
  await store.ensureUser(author)
  const materials=await store.community.materials(null)
  const existing=await store.works(author)
  const published=await store.community.posts(author,{mine:true})
  const specs=[
    {clientId:'showcase-butterfly',title:'蝶扣花枝',caption:'示范作品：蓝色蝴蝶盘扣与花枝刺绣的搭配，可在素材详情中收藏同款纹样。',ids:['pk-019','cx-010'],positions:[[35,42],[68,62]],carrier:'bag',arrangement:'single'},
    {clientId:'showcase-brocade',title:'经纬如画',caption:'示范作品：云锦纹样与重复构图，用传统织锦创作一张书签。',ids:['zj-009'],positions:[[50,50]],carrier:'bookmark',arrangement:'b4'},
    {clientId:'showcase-embroidery',title:'花鸟小笺',caption:'示范作品：从刺绣素材库选择花鸟纹样，尝试自然的双纹组合。',ids:['cx-007','cx-020'],positions:[[38,35],[64,68]],carrier:'case',arrangement:'single'}
  ]
  for(const spec of specs){
    let work=existing.find(w=>w.design&&w.design.clientId===spec.clientId)
    if(!work){
      const patterns=spec.ids.map(id=>materials.find(m=>m.id===id))
      if(patterns.some(p=>!p))continue
      let design=D.createDesign(patterns[0]);design.clientId=spec.clientId;design.arrangement=spec.arrangement;design.carrier.id=spec.carrier
      for(const pattern of patterns.slice(1))design=D.addElement(design,pattern)
      design.elements.forEach((element,i)=>{element.x=spec.positions[i][0];element.y=spec.positions[i][1];element.scale=1.05})
      work=await store.saveWork(author,D.validateDesign(design,materials,PALETTES),spec.title)
    }
    if(!published.some(p=>p.workId===work.id))await store.community.publish(author,work,spec.title,spec.caption)
  }
}
module.exports={seedShowcase}
