// 课程原型长期主题，参与人数及完成率由数据库实时计算。
const CHALLENGES=[
  {id:'c1',title:'「纹样新生」文创设计挑战',desc:'选择传统纹样，设计一件日常文创，把传统美学带入生活。',rule:'使用至少一枚纹样，选择文创载体，保存并发布作品。',theme:'文创应用',cover:'/images/featured/pk.jpg',hot:true,joinCount:0,progress:0},
  {id:'c2',title:'「一纹一故事」科普创作',desc:'从纹样小百科获得灵感，用你的设计讲述文化故事。',rule:'发布作品时，创作说明须至少 200 字，介绍所用纹样的寓意或来源。',theme:'纹样科普',cover:'/images/featured/cx.jpg',hot:false,joinCount:0,progress:0},
  {id:'c3',title:'「连续之美」构图挑战',desc:'尝试把一枚纹样组织成可以延展的重复图案。',rule:'使用二方连续或四方连续构图，保存并发布作品。',theme:'构图实验',cover:'/images/featured/zj.jpg',hot:true,joinCount:0,progress:0}
]
const findChallenge=id=>CHALLENGES.find(c=>c.id===id)
function validateChallenge(id,design,caption){
  const challenge=findChallenge(id)
  if(!challenge)throw new Error('挑战不存在')
  if(!design||!Array.isArray(design.elements)||!design.elements.length)throw new Error('挑战作品至少需要一个纹样')
  if(id==='c2'&&Array.from(String(caption||'').replace(/\s/g,'')).length<200)throw new Error('一纹一故事：创作说明至少需要 200 字，请补充纹样寓意或来源后发布。')
  if(id==='c3'&&!['b2','b4'].includes(design.arrangement))throw new Error('连续之美：请返回创作工坊选择二方连续或四方连续构图并重新保存。')
  return challenge
}
module.exports={CHALLENGES,findChallenge,validateChallenge}
