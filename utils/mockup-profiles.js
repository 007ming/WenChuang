// Printable areas calibrated against the blank studio photographs (normalized coordinates).
// Material parameters approximate how ink, texture, reflection and perspective interact.
const PROFILES = [
  { key:'bookmark',name:'书签',material:'厚纸 · 哑光印刷',template:'/images/mockups/bookmark.jpg',zone:{x:.362,y:.158,w:.266,h:.750,radius:.035},
    warp:'flat',ink:.89,saturation:.92,grain:.026,weave:0,highlight:.045,paperWhite:247,description:'细腻纸纹，哑光油墨吸收，边缘平直。'},
  { key:'cup',name:'马克杯',material:'陶瓷 · 亮釉',template:'/images/mockups/cup.jpg',zone:{x:.175,y:.253,w:.496,h:.535,radius:.07},
    warp:'cylinder',curvature:.86,ink:.97,saturation:1.02,grain:.003,weave:0,highlight:.36,paperWhite:249,description:'图案随杯身弧度收缩，保留亮釉反光与侧面阴影。'},
  { key:'hoodie',name:'卫衣',material:'棉质 · 织物印花',template:'/images/mockups/hoodie.jpg',zone:{x:.254,y:.363,w:.468,h:.286,radius:.045},
    warp:'fabric',fold:.013,ink:.87,saturation:.91,grain:.035,weave:.055,highlight:.05,paperWhite:246,description:'柔软棉布的起伏、织纹与褶皱透过印花呈现。'},
  { key:'bag',name:'帆布包',material:'帆布 · 织物印花',template:'/images/mockups/bag.jpg',zone:{x:.195,y:.385,w:.592,h:.545,radius:.045},
    warp:'fabric',fold:.009,ink:.83,saturation:.89,grain:.055,weave:.075,highlight:.035,paperWhite:246,description:'保留天然帆布的纤维、粗糙感和袋面阴影。'},
  { key:'case',name:'手机壳',material:'硅胶 · 磨砂表面',template:'/images/mockups/case.jpg',zone:{x:.310,y:.328,w:.370,h:.560,radius:.085},
    warp:'soft',curvature:.20,ink:.93,saturation:.97,grain:.012,weave:0,highlight:.12,paperWhite:248,description:'略带柔和边缘弯曲，呈现平滑的磨砂印花。'}
]
const getProfile = key => PROFILES.find(profile => profile.key === key) || PROFILES[0]
module.exports = { PROFILES, getProfile }
