const api = require('../../api/index.js')
const D = require('../../utils/design.js')
const F = require('../../utils/feedback.js')
const I = require('../../utils/images.js')
const L=require('../../utils/image-loader.js')
const {findChallenge}=require('../../utils/challenges.js')
const app = getApp()

Page({
  data: {
    tool: 'elem', elements: [], available: [], categories: ['全部','盘扣纹','织锦纹','刺绣纹'], category: '全部', search: '', limit: 24, matched: 0, palettes: [],
    comps: [{key:'single',name:'单独'},{key:'b2',name:'二方连续'},{key:'b4',name:'四方连续'},{key:'circle',name:'环形'}],
    comp: 'single', items: [], selectedId: '', selectedName: '', selectedMeaning: '', palIndex: 0,
    challenge: null, count: 0, maxElements: D.MAX_ELEMENTS, loading: false, loadError: '', loadStatus: '', ready: false
  },
  onLoad() { this.loadResources() },
  onShow() {
    if (this.data.ready) { this.syncDraft(); this.loadResources() }
  },
  async loadResources() {
    if (this.data.loading) return
    this.setData({ loading: true, loadError: '', loadStatus: '加载纹样与配色…' })
    try {
      const [patterns, palettes] = await F.retryLoad(
        () => Promise.all([api.getElements(), api.getPalettes()]),
        (attempt, max) => this.setData({ loadStatus: '网络异常，正在第 ' + attempt + '/' + max + ' 次加载…' })
      )
      if (!patterns.data.length || !palettes.data.length) throw new Error('暂无可用素材或配色，请联系管理员')
      const elements = await L.hydrate(patterns.data.map(I.material))
      this.setData({ elements, palettes: palettes.data, ready: true })
      this.filterMaterials()
      this.syncDraft()
      F.toast('纹样与配色加载成功')
    } catch (error) {
      this.setData({ loadError: error.message + '。请检查网络后重新加载，已编辑内容保留。' })
      F.explain('素材加载失败', this.data.loadError)
    } finally {
      this.setData({ loading: false, loadStatus: '' })
    }
  },
  syncDraft() {
    let design = app.globalData.pendingDesign || app.globalData.design
    const pattern = app.globalData.currentPattern
    let addedId = null
    if (app.globalData.pendingDesign) app.globalData.pendingDesign = null
    if (pattern && pattern.id) {
      if (app.globalData.addPattern && design && Array.isArray(design.elements)) {
        try { design=D.addElement(design,pattern,this.data.palIndex);addedId=design.elements[design.elements.length-1].id } catch(error) { F.explain('无法添加素材',error) }
      } else {const challengeId=design&&design.challengeId;design=D.createDesign(pattern);design.challengeId=challengeId||""}
      app.globalData.currentPattern = null
      app.globalData.addPattern = false
    }
    if (!design || !Array.isArray(design.elements)) design = D.createDesign(this.data.elements[0])
    if (app.globalData.challengeId) {
      design = { ...design, challengeId: app.globalData.challengeId }
      app.globalData.challengeId = ''
    }
    const selected = design.elements.find(e => e.id === addedId) || design.elements.find(e => e.id === this.data.selectedId) || design.elements[0]
    this.updateDesign(design, selected && selected.id)
  },
  updateDesign(design, selectedId) {
    const selected = design.elements.find(e => e.id === selectedId)
    app.saveDraft(design)
    const resource = selected && this.data.elements.find(e => e.id === selected.patternId)
    const rendered = I.render(design, selectedId)
    this.setData({ items: rendered, selectedId: selected ? selected.id : '',
      selectedName: selected ? selected.name : '', selectedMeaning: resource ? (resource.knowledge && resource.knowledge.meaning || resource.desc) : '',
      palIndex: selected ? selected.color : 0, comp: design.arrangement, count: design.elements.length, challenge:findChallenge(design.challengeId)||null })
    L.hydrate(rendered, ['img']).then(items=>this.setData({items}))
  },
  setTool(e) { this.setData({ tool: e.currentTarget.dataset.t }) },
  setCategory(e) {
    const category = e.currentTarget.dataset.cat
    this.setData({ category, limit:24 }); this.filterMaterials()
  },
  filterMaterials() {
    const search=this.data.search.trim()
    const list=this.data.elements.filter(p=>p.source!=='legacy'&&(this.data.category==='全部'||p.cat===this.data.category)&&(!search||p.name.includes(search)||p.cat.includes(search)))
    this.setData({available:list.slice(0,this.data.limit),matched:list.length})
  },
  searchInput(e) { this.setData({search:e.detail.value,limit:24});this.filterMaterials() },
  moreMaterials(){this.setData({limit:this.data.limit+24});this.filterMaterials()},
  browseLibrary(){wx.switchTab({url:'/pages/patterns/patterns'})},
  uploadMaterial(){if(!app.globalData.userInfo)return F.loginRequired({status:401});wx.navigateTo({url:'/pages/upload/upload'})},
  async pickElement(e) {
    if (this._adding || !this.data.ready) return
    const design = app.globalData.design
    if (design.elements.length >= D.MAX_ELEMENTS) {
      F.explain('已达到纹样上限', '最多添加 ' + D.MAX_ELEMENTS + ' 个纹样，请选择画布元素并删除后再添加。')
      return
    }
    const patternId = e.currentTarget.dataset.id
    this._adding = true
    try {
      const result = await F.retryLoad(() => api.getPatternDetail(patternId),
        (attempt, max) => F.toast('素材加载异常，重试 ' + attempt + '/' + max))
      const next = D.addElement(app.globalData.design, result.data, this.data.palIndex)
      this.updateDesign(next, next.elements[next.elements.length - 1].id)
      F.toast('已添加「' + result.data.name + '」')
    } catch (error) {
      F.explain('无法添加纹样', error.message + '。原有画布已保留。')
    } finally { this._adding = false }
  },
  pickPalette(e) {
    const color = Number(e.currentTarget.dataset.i)
    if (!this.data.selectedId) return F.toast('请先选择纹样')
    if (!this.data.palettes[color]) return F.toast('配色尚未加载')
    this.updateDesign(D.changeElement(app.globalData.design, this.data.selectedId, { color }), this.data.selectedId)
    F.toast('已应用' + this.data.palettes[color].name + '配色')
  },
  pickComp(e) {
    const arrangement = e.currentTarget.dataset.k
    if (!D.ARRANGEMENTS.includes(arrangement) || !app.globalData.design) return
    this.updateDesign({ ...app.globalData.design, arrangement }, this.data.selectedId)
    F.toast('已切换为' + this.data.comps.find(c => c.key === arrangement).name)
  },
  op(e) {
    const op = e.currentTarget.dataset.op
    if (!this.data.selectedId) return F.toast('请先选择画布中的纹样')
    const currentId = this.data.selectedId
    try {
      const next = D.transformElement(app.globalData.design, currentId, op)
      const selectedId = op === 'delete' ? (next.elements[0] || {}).id : currentId
      this.updateDesign(next, selectedId)
      const labels = { plus:'已放大', minus:'已缩小', rot:'已旋转45°', flip:'已切换水平镜像', reset:'已重置变换', delete:'已删除所选纹样' }
      const item = next.elements.find(element => element.id === currentId)
      F.toast(op === 'plus' && item.scale === 2 ? '已达到最大比例' : op === 'minus' && item.scale === 0.5 ? '已达到最小比例' : labels[op])
    } catch (error) { F.explain('操作失败', error) }
  },
  selectItem(e) { this.updateDesign(app.globalData.design, e.currentTarget.dataset.id) },
  onTouchStart(e) {
    const id = e.currentTarget.dataset.id
    const element = app.globalData.design.elements.find(item => item.id === id)
    if (!element || !e.touches.length) return
    this.updateDesign(app.globalData.design, id)
    this._drag = { id, startX: e.touches[0].clientX, startY: e.touches[0].clientY, x: element.x, y: element.y, rect: null }
    const drag = this._drag
    wx.createSelectorQuery().in(this).select('.canvas').boundingClientRect().exec(rect => {
      if (this._drag === drag && rect[0]) drag.rect = rect[0]
    })
  },
  onTouchMove(e) {
    const drag = this._drag
    if (!drag || !drag.rect || !e.touches.length) return
    const x = drag.x + (e.touches[0].clientX - drag.startX) / drag.rect.width * 100
    const y = drag.y + (e.touches[0].clientY - drag.startY) / drag.rect.height * 100
    this.updateDesign(D.moveElement(app.globalData.design, drag.id, x, y), drag.id)
  },
  onTouchEnd() { this._drag = null },
  showMeaning() { if (this.data.selectedName) F.explain(this.data.selectedName, this.data.selectedMeaning || '暂无文化释义') },
  newDesign() {
    if (!this.data.ready) return F.toast('请先加载纹样素材')
    wx.showModal({ title:'新建作品', content:'开始新作品会替换当前未保存的草稿，已保存的作品仍在作品库中。',
      success: res => { if (res.confirm) { const design = D.createDesign(this.data.elements[0]); design.challengeId=(app.globalData.design&&app.globalData.design.challengeId)||''; this.updateDesign(design, design.elements[0].id); F.toast('已新建作品') } } })
  },
  leaveChallenge() {
    if(!app.globalData.design)return
    wx.showModal({title:"退出挑战创作",content:"当前设计仍保留，将按普通作品创作与发布。该挑战的参与记录也会保留。",success:res=>{if(res.confirm)this.updateDesign({...app.globalData.design,challengeId:""},this.data.selectedId)}})
  },
  goHome() { wx.switchTab({ url: '/pages/index/index' }) },
  openMockup(){
    if(this.data.ready&&app.globalData.design&&app.globalData.design.elements.length)return this.toPreview()
    app.globalData.mockupEntry="studio";wx.navigateTo({url:"/pages/preview/preview"})
  },
  toPreview() {
    if (!this.data.ready) return F.toast('请先加载纹样素材')
    try {
      const design = D.validateDesign(app.globalData.design, this.data.elements, this.data.palettes)
      app.saveDraft(design)
      app.globalData.mockupEntry='studio'
      wx.navigateTo({ url: '/pages/preview/preview' })
    } catch (error) { F.explain('暂不能预览', error) }
  }
})
