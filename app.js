const COMPUTER_API='http://127.0.0.1:3001/api'
const PHONE_API='http://YOUR_LAN_IP:3001/api'

App({
  globalData: {
    baseUrl:COMPUTER_API, useMock:false,
    userInfo:null, design:null, currentPattern:null, addPattern:false, pendingDesign:null, challengeId:'', works:[], mockupDraft:null, mockupSelection:null, mockupEntry:'', resumeMockup:false,
    communityFilter:'',communityChallengeId:'', materialFilter:''
  },
  onLaunch() {
    // The simulator runs on the backend computer. A physical device uses its LAN address.
    const device=typeof wx.getDeviceInfo==='function'?wx.getDeviceInfo():wx.getSystemInfoSync()
    this.globalData.baseUrl=device.platform==='devtools'?COMPUTER_API:PHONE_API
    if(wx.getStorageSync('wc_token_v2'))this.globalData.userInfo=wx.getStorageSync('wc_user_v2')||null
    this.globalData.design=wx.getStorageSync('wc_draft_v2')||null
    this.globalData.mockupDraft=wx.getStorageSync('wc_mockup_v1')||null
  },
  setSession(user,token) {
    this.globalData.userInfo=user
    wx.setStorageSync('wc_user_v2',user)
    wx.setStorageSync('wc_token_v2',token)
  },
  clearSession(clearDraft=false) {
    this.globalData.userInfo=null
    this.globalData.works=[]
    wx.removeStorageSync('wc_token_v2')
    wx.removeStorageSync('wc_user_v2')
    if(clearDraft){this.globalData.design=null;this.globalData.pendingDesign=null;wx.removeStorageSync('wc_draft_v2');this.globalData.mockupDraft=null;this.globalData.mockupSelection=null;wx.removeStorageSync('wc_mockup_v1')}
  },
  saveDraft(design){this.globalData.design=design;wx.setStorageSync('wc_draft_v2',design)},
  saveMockupDraft(design,sourceType,sourceLabel){const draft={design,sourceType,sourceLabel};this.globalData.mockupDraft=draft;wx.setStorageSync('wc_mockup_v1',draft)},
  saveWorks(works){this.globalData.works=works}
})
