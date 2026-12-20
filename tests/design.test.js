const test=require('node:test')
const assert=require('node:assert/strict')
const D=require('../utils/design.js')
const {PATTERNS,PALETTES}=require('../utils/mock.js')
const {retryLoad}=require('../utils/feedback.js')

test('UT01 新建设计与元素稳定引用',()=>{
  const design=D.createDesign(PATTERNS[0])
  assert.equal(design.elements[0].patternId,'p1')
  assert.equal(design.arrangement,'single')
  assert.equal(design.carrier.id,'bookmark')
  assert.ok(design.clientId)
})
test('UT02 多元素拼接保持独立状态',()=>{
  const initial=D.createDesign(PATTERNS[0])
  const design=D.addElement(initial,PATTERNS[1],2)
  assert.equal(initial.elements.length,1)
  assert.equal(design.elements.length,2)
  assert.notEqual(design.elements[0].id,design.elements[1].id)
  assert.equal(design.elements[1].color,2)
})
test('UT03 元素数达到上限时拒绝追加',()=>{
  let design=D.createDesign(PATTERNS[0])
  while(design.elements.length<D.MAX_ELEMENTS) design=D.addElement(design,PATTERNS[1])
  assert.throws(()=>D.addElement(design,PATTERNS[0]),/最多添加/)
  assert.equal(design.elements.length,D.MAX_ELEMENTS)
})
test('UT04 单个元素缩放、旋转、镜像相互独立并可重置',()=>{
  let design=D.addElement(D.createDesign(PATTERNS[0]),PATTERNS[1])
  const id=design.elements[0].id
  for(let i=0;i<20;i++) design=D.transformElement(design,id,'plus')
  assert.equal(design.elements[0].scale,2)
  design=D.transformElement(design,id,'flip')
  assert.equal(design.elements[0].mirror,true)
  for(let i=0;i<20;i++) design=D.transformElement(design,id,'minus')
  assert.equal(design.elements[0].scale,.5)
  assert.equal(design.elements[0].mirror,true)
  for(let i=0;i<8;i++) design=D.transformElement(design,id,'rot')
  assert.equal(design.elements[0].rotation,0)
  assert.equal(design.elements[1].scale,1)
  design=D.transformElement(design,id,'reset')
  assert.deepEqual({x:design.elements[0].x,y:design.elements[0].y,scale:design.elements[0].scale,mirror:design.elements[0].mirror},
    {x:50,y:50,scale:1,mirror:false})
})
test('UT05 拖动将位置限制在8至92之间且不修改其他元素',()=>{
  let d=D.addElement(D.createDesign(PATTERNS[0]),PATTERNS[1])
  d=D.moveElement(d,d.elements[0].id,-15,120)
  assert.deepEqual([d.elements[0].x,d.elements[0].y],[8,92])
  assert.deepEqual([d.elements[1].x,d.elements[1].y],[58,58])
})
test('UT06 四种构图生成主纹样和重复纹样',()=>{
  const d=D.createDesign(PATTERNS[0])
  assert.equal(D.renderItems(d).length,1)
  assert.equal(D.renderItems({...d,arrangement:'b2'}).length,3)
  assert.equal(D.renderItems({...d,arrangement:'b4'}).length,5)
  assert.equal(D.renderItems({...d,arrangement:'circle'}).length,9)
})
test('UT07 删除最后一个元素后拒绝确认保存',()=>{
  let d=D.createDesign(PATTERNS[0])
  d=D.transformElement(d,d.elements[0].id,'delete')
  assert.throws(()=>D.validateDesign(d,PATTERNS,PALETTES),/至少添加/)
})
test('UT08 完整设计校验保留位置颜色镜像载体且重新取可信素材名',()=>{
  const d=D.createDesign(PATTERNS[1])
  Object.assign(d.elements[0],{name:'篡改',img:'../../secret.txt',color:3,x:12,y:84,scale:1.5,mirror:true,rotation:45})
  d.arrangement='circle';d.carrier={id:'bag',x:67,y:49,scale:1.2}
  const v=D.validateDesign(d,PATTERNS,PALETTES)
  assert.equal(v.elements[0].name,PATTERNS[1].name)
  assert.equal(v.elements[0].img,PATTERNS[1].img)
  assert.equal(v.elements[0].mirror,true)
  assert.equal(v.elements[0].rotation,45)
  assert.equal(v.elements[0].color,3)
  assert.deepEqual(v.carrier,d.carrier)
})
test('UT09 拒绝非法纹样、颜色、位置、重复元素 ID 和载体',()=>{
  const cases=[d=>{d.elements[0].patternId='missing'},d=>{d.elements[0].color=99},d=>{d.elements[0].x=100},
    d=>{d.elements.push({...d.elements[0]})},d=>{d.carrier.id='missing'},d=>{d.elements[0].scale=-1},d=>{d.arrangement='bad'}]
  for(const change of cases){const d=D.createDesign(PATTERNS[0]);change(d);assert.throws(()=>D.validateDesign(d,PATTERNS,PALETTES))}
})
test('UT10 网络首次失败后重试成功',async()=>{
  let n=0;const retry=[]
  const res=await retryLoad(async()=>{if(++n===1)throw new Error('网络异常');return 'ok'},(i,max)=>retry.push([i,max]),3,async()=>{})
  assert.equal(res,'ok');assert.deepEqual(retry,[[2,3]])
})
test('UT11 网络连续三次失败终止且返回错误',async()=>{
  let n=0;const retry=[]
  await assert.rejects(retryLoad(async()=>{n++;throw new Error('网络异常')},i=>retry.push(i),3,async()=>{}),/网络异常/)
  assert.equal(n,3);assert.deepEqual(retry,[2,3])
})
