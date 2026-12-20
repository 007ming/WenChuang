const MAX_ELEMENTS = 8
const ARRANGEMENTS = ['single', 'b2', 'b4', 'circle']
const { PROFILES: CARRIERS } = require("./mockup-profiles.js")
const FILTERS = ['none', 'hue-rotate(160deg)', 'hue-rotate(90deg)', 'hue-rotate(320deg)', 'grayscale(1)']
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const copy = value => JSON.parse(JSON.stringify(value))
const newId = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)

function createElement(pattern, color = 0, index = 0) {
  return {
    id: newId(), patternId: pattern.id, name: pattern.name, img: pattern.img,
    color, x: clamp(50 + index * 8, 8, 92), y: clamp(50 + index * 8, 8, 92),
    scale: 1, rotation: 0, mirror: false, ...(pattern.crop ? {crop:{...pattern.crop}} : {})
  }
}

function createDesign(pattern) {
  return {
    clientId: newId(), arrangement: 'single',
    elements: pattern ? [createElement(pattern)] : [],
    carrier: { id: 'bookmark', x: 50, y: 50, scale: 1 },
    challengeId: ''
  }
}

function addElement(design, pattern, color = 0) {
  if (design.elements.length >= MAX_ELEMENTS) throw new Error('最多添加 ' + MAX_ELEMENTS + ' 个纹样，请删除一个元素后再添加')
  return { ...design, elements: [...design.elements, createElement(pattern, color, design.elements.length)] }
}

function changeElement(design, id, patch) {
  return { ...design, elements: design.elements.map(e => e.id === id ? { ...e, ...patch } : e) }
}

function transformElement(design, id, op) {
  const e = design.elements.find(item => item.id === id)
  if (!e) throw new Error('请先选择画布中的纹样')
  if (op === 'plus' || op === 'minus') {
    const scale = clamp(Math.round((e.scale + (op === 'plus' ? 0.15 : -0.15)) * 100) / 100, 0.5, 2)
    return changeElement(design, id, { scale })
  }
  if (op === 'rot') return changeElement(design, id, { rotation: (e.rotation + 45) % 360 })
  if (op === 'flip') return changeElement(design, id, { mirror: !e.mirror })
  if (op === 'reset') return changeElement(design, id, { x: 50, y: 50, scale: 1, rotation: 0, mirror: false })
  if (op === 'delete') return { ...design, elements: design.elements.filter(element => element.id !== id) }
  return design
}

function moveElement(design, id, x, y) {
  return changeElement(design, id, { x: clamp(x, 8, 92), y: clamp(y, 8, 92) })
}

function validateDesign(design, patterns, palettes) {
  if (!design || typeof design !== 'object') throw new Error('设计数据不能为空')
  if (typeof design.clientId !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(design.clientId)) throw new Error('作品标识无效')
  if (!ARRANGEMENTS.includes(design.arrangement)) throw new Error('请选择有效的构图方式')
  if (!Array.isArray(design.elements) || design.elements.length < 1) throw new Error('请至少添加一个纹样后再保存')
  if (design.elements.length > MAX_ELEMENTS) throw new Error('作品超过 ' + MAX_ELEMENTS + ' 个纹样上限')
  const c = design.carrier
  const validNumber = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max
  if (!c || !CARRIERS.some(item => item.key === c.id)) throw new Error('请选择有效的文创载体')
  if (!validNumber(c.x, 8, 92) || !validNumber(c.y, 8, 92) || !validNumber(c.scale, 0.5, 2)) throw new Error('载体中的纹样位置或大小超出范围')
  const ids = new Set()
  const elements = design.elements.map(e => {
    if (!e || typeof e.id !== 'string' || !e.id || ids.has(e.id)) throw new Error('元素标识无效或重复')
    ids.add(e.id)
    const pattern = patterns.find(p => p.id === e.patternId)
    if (!pattern) throw new Error('所选纹样已不存在，请重新选择')
    if (!Number.isInteger(e.color) || !palettes[e.color]) throw new Error('配色无效，请重新选择颜色')
    if (!validNumber(e.x, 8, 92) || !validNumber(e.y, 8, 92) || !validNumber(e.scale, 0.5, 2) ||
        !validNumber(e.rotation, 0, 359) || typeof e.mirror !== 'boolean') throw new Error('纹样位置、比例或角度超出允许范围')
    let crop
    if(e.crop!==undefined){
      const c=e.crop
      if(!c||!validNumber(c.size,0.2,1)||!validNumber(c.x,0,1)||!validNumber(c.y,0,1)||c.x+c.size>1.000001||c.y+c.size>1.000001)throw new Error('素材裁取范围无效')
      crop={x:c.x,y:c.y,size:c.size}
    }
    return { id: e.id, patternId: pattern.id, name: pattern.name, img: pattern.img, color: e.color,
      x: e.x, y: e.y, scale: e.scale, rotation: e.rotation, mirror: e.mirror, ...(crop ? {crop} : {}) }
  })
  return { clientId: design.clientId, arrangement: design.arrangement, elements,
    carrier: { id: c.id, x: c.x, y: c.y, scale: c.scale },
    challengeId: typeof design.challengeId === 'string' ? design.challengeId.slice(0, 32) : '', ...(typeof design.sourceAttribution==='string'&&design.sourceAttribution.trim()?{sourceAttribution:design.sourceAttribution.trim().slice(0,120)}:{}) }
}

function createMockupDesign(selection, currentDesign, productId='bookmark') {
  if(selection.type==='current'){
    if(!currentDesign||!currentDesign.elements||!currentDesign.elements.length)throw new Error('当前创作还没有图案')
    const design=copy(currentDesign)
    if(CARRIERS.some(c=>c.key===productId))design.carrier.id=productId
    return design
  }
  const design=selection.material?createDesign(selection.material):copy(selection.design)
  if(!design||!Array.isArray(design.elements)||!design.elements.length)throw new Error('所选图案没有完整设计')
  design.clientId=newId()
  design.elements=design.elements.map(e=>({...e,id:newId()}))
  if(selection.material)design.elements[0].scale=2
  design.challengeId=''
  design.carrier={id:CARRIERS.some(c=>c.key===productId)?productId:'bookmark',x:50,y:50,scale:1}
  if(selection.author)design.sourceAttribution=('灵感来源：'+selection.label+' · '+selection.author).slice(0,120)
  return design
}

function renderItems(design, selectedId = '') {
  const layouts = {
    single: [], b2: [[14, 50], [86, 50]],
    b4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    circle: [[50, 16], [84, 50], [50, 84], [16, 50], [77, 23], [77, 77], [23, 77], [23, 23]]
  }
  const result = []
  for (const e of design.elements) {
    const base = { ...e, filter: FILTERS[e.color] || 'none', selected: e.id === selectedId }
    result.push({ ...base, key: e.id, ghost: false })
    for (const [index, pos] of (layouts[design.arrangement] || []).entries()) {
      result.push({ ...base, key: e.id + '-' + index, x: clamp(pos[0] + (e.x - 50) * 0.3, 8, 92),
        y: clamp(pos[1] + (e.y - 50) * 0.3, 8, 92), scale: e.scale * 0.65, ghost: true, selected: false })
    }
  }
  return result.map(e => ({ ...e, cropMode:e.crop?'scaleToFill':'aspectFit', imageStyle:e.crop?'position:absolute;left:'+(-e.crop.x/e.crop.size*100)+'%;top:'+(-e.crop.y/e.crop.size*100)+'%;width:'+(100/e.crop.size)+'%;height:'+(100/e.crop.size)+'%;max-width:none;':'', style: 'left:' + e.x + '%;top:' + e.y + '%;transform:translate(-50%,-50%) rotate(' +
    e.rotation + 'deg) scale(' + (e.mirror ? -e.scale : e.scale) + ',' + e.scale + ');filter:' + e.filter + ';' }))
}

module.exports = { MAX_ELEMENTS, ARRANGEMENTS, CARRIERS, FILTERS, copy, clamp, createDesign, addElement,
  changeElement, transformElement, moveElement, validateDesign, renderItems, createMockupDesign }
