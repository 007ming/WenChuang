// 内置 mock 数据：后端接口就绪前使用，切换 app.js 的 useMock 即可
const PATTERNS = [
  { id: 'p1', name: '团窠宝花', type: 'flower', img: '/images/patterns/flower.png', dynasty: '唐代', cat: '植物纹',
    desc: '团窠宝花是唐代织锦上最具代表性的纹样，以花朵为中心向外层层放射，象征富贵圆满、生生不息。常与联珠圈组合，体现丝绸之路上多元文化的交融。', tags: ['唐代','织锦','吉祥'] },
  { id: 'p2', name: '如意云纹', type: 'cloud', img: '/images/patterns/cloud.png', dynasty: '明代', cat: '云纹',
    desc: '云纹取自天空云气流转之形，明代定型为“如意头”造型，线条舒展柔和。寓意高升如意、祥瑞降临，广泛用于建筑彩画、织物与瓷器。', tags: ['明代','祥云','建筑'] },
  { id: 'p3', name: '回形雷纹', type: 'meander', img: '/images/patterns/meander.png', dynasty: '商周', cat: '几何纹',
    desc: '回纹由青铜器上的雷纹演化而来，线条方折连绵、首尾相接，寓意吉利深长、生生不断，民间称“富贵不断头”。', tags: ['商周','青铜','几何'] },
  { id: 'p4', name: '缠枝莲纹', type: 'vine', img: '/images/patterns/vine.png', dynasty: '宋代', cat: '植物纹',
    desc: '缠枝莲以藤蔓为骨架、莲花为主体，枝蔓连绵缠绕。宋代文人审美盛行，莲纹取其“出淤泥而不染”之意，象征高洁与连绵昌盛。', tags: ['宋代','瓷器','高洁'] },
  { id: 'p5', name: '海水江崖', type: 'wave', img: '/images/patterns/wave.png', dynasty: '清代', cat: '自然纹',
    desc: '海水江崖纹由翻涌波涛与山石组成，多用于官服下摆，寓意“福山寿海”“江山永固”，是清代等级礼制与吉祥寓意结合的典型纹样。', tags: ['清代','服饰','江山'] },
  { id: 'p6', name: '团寿纹', type: 'circle', img: '/images/patterns/circle.png', dynasty: '明清', cat: '文字纹',
    desc: '团寿纹将“寿”字圆化为团形，配以蝙蝠、缠枝等元素，取“团团圆圆、福寿绵长”之意，常见于宫廷织物与民间剪纸。', tags: ['明清','祝寿','剪纸'] },
  { id: 'p7', name: '蝙蝠衔钱', type: 'circle', img: '/images/patterns/circle.png', dynasty: '清代', cat: '吉祥纹',
    desc: '蝙蝠取“福”之谐音，与铜钱组合为“福在眼前”，是清代民间最流行的吉祥纹样之一，常见于剪纸、玉雕与服饰刺绣。', tags: ['清代','福文化','民间'] },
  { id: 'p8', name: '蟠龙戏珠', type: 'dragon', img: '/images/patterns/dragon.png', dynasty: '唐宋', cat: '吉祥纹',
    desc: '蟠龙盘绕成环，昂首追逐火焰宝珠，龙身鳞片层叠、须发飞扬。象征皇权与祥瑞，是唐宋织物、建筑与器物上最具气势的纹样之一。', tags: ['唐宋','龙纹','皇权'] },
  { id: 'p9', name: '凤舞九天', type: 'phoenix', img: '/images/patterns/phoenix.png', dynasty: '汉代', cat: '吉祥纹',
    desc: '凤凰展翅高飞，尾羽舒卷如流云。汉代画像石与织锦中常见，与龙纹相配寓意“龙凤呈祥”，象征高贵与太平。', tags: ['汉代','凤纹','祥瑞'] },
  { id: 'p10', name: '饕餮纹', type: 'taotie', img: '/images/patterns/taotie.png', dynasty: '商周', cat: '几何纹',
    desc: '饕餮纹是商周青铜器上的核心纹样，以夸张的双目与对称的兽面构成，线条方折凝重。古人借其威严震慑邪祟，体现早期礼制文化。', tags: ['商周','青铜','礼制'] },
  { id: 'p11', name: '缠枝牡丹', type: 'peony', img: '/images/patterns/peony.png', dynasty: '元代', cat: '植物纹',
    desc: '缠枝牡丹以牡丹为主体、藤蔓为骨架，花叶缠绕连绵不绝。牡丹象征富贵，缠枝寓意生生不息，是元明清织物与瓷器上的经典纹样。', tags: ['元代','牡丹','富贵'] },
  { id: 'p12', name: '蟠螭纹', type: 'chi', img: '/images/patterns/chi.png', dynasty: '战国', cat: '几何纹',
    desc: '蟠螭纹由无角小龙相互缠绕构成，线条圆转回旋、连绵不断。盛行于战国青铜器，象征权力与灵动，是早期抽象几何纹样的代表。', tags: ['战国','青铜','螭龙'] },
  { id: 'p13', name: '敦煌藻井', type: 'dunhuang', img: '/images/patterns/dunhuang.png', dynasty: '唐代', cat: '自然纹',
    desc: '藻井是敦煌石窟顶部的装饰，以莲花为中心层层向外展开，配以卷云、飞天与几何边饰。色彩绚烂、结构对称，是佛教艺术与中国纹样融合的典范。', tags: ['唐代','敦煌','莲花'] }
]

const {CHALLENGES}=require('./challenges.js')

const ELEMENTS = [
  { name: '团花', type: 'flower', img: '/images/patterns/flower.png' },
  { name: '祥云', type: 'cloud', img: '/images/patterns/cloud.png' },
  { name: '回纹', type: 'meander', img: '/images/patterns/meander.png' },
  { name: '缠枝', type: 'vine', img: '/images/patterns/vine.png' },
  { name: '水波', type: 'wave', img: '/images/patterns/wave.png' },
  { name: '团寿', type: 'circle', img: '/images/patterns/circle.png' },
  { name: '蟠龙', type: 'dragon', img: '/images/patterns/dragon.png' },
  { name: '凤鸟', type: 'phoenix', img: '/images/patterns/phoenix.png' },
  { name: '饕餮', type: 'taotie', img: '/images/patterns/taotie.png' },
  { name: '牡丹', type: 'peony', img: '/images/patterns/peony.png' },
  { name: '蟠螭', type: 'chi', img: '/images/patterns/chi.png' },
  { name: '藻井', type: 'dunhuang', img: '/images/patterns/dunhuang.png' }
]

const PALETTES = [
  { name: '原色', color: '#CDBBA0' },
  { name: '朱砂', color: '#A84232' },
  { name: '青黛', color: '#3E6B58' },
  { name: '柿染', color: '#A67C2E' },
  { name: '水墨', color: '#3E4440' }
]

module.exports = { PATTERNS, CHALLENGES, ELEMENTS, PALETTES }
