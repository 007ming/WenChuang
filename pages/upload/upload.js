const api=require('../../api/index.js')
const F=require('../../utils/feedback.js')
const app=getApp()
Page({
  data:{name:'',categories:['盘扣纹','织锦纹','刺绣纹'],category:0,desc:'',meaning:'',origin:'',file:'',uploading:false},
  onLoad(opt){this._purpose=opt.purpose||""},
  choose(){
    wx.chooseImage({count:1,sizeType:['compressed'],sourceType:['album','camera'],success:res=>{
      const file=res.tempFiles&&res.tempFiles[0]
      if(file&&file.size>5*1024*1024)return F.explain('图片过大','请选择小于 5MB 的 JPG 或 PNG 图片')
      const path=res.tempFilePaths[0]
      this.setData({file:path})
    },fail:error=>{if(!String(error.errMsg||'').includes('cancel'))F.explain('选择图片失败',error.errMsg)}})
  },
  name(e){this.setData({name:e.detail.value})},
  category(e){this.setData({category:Number(e.detail.value)})},
  desc(e){this.setData({desc:e.detail.value})},
  meaning(e){this.setData({meaning:e.detail.value})},
  origin(e){this.setData({origin:e.detail.value})},
  async upload(){
    if(this.data.uploading)return
    if(!app.globalData.userInfo)return F.loginRequired({status:401})
    if(!this.data.file)return F.toast('请先选择图片')
    if(!this.data.name.trim())return F.toast('请填写素材名称')
    this.setData({uploading:true})
    try{
      const data=await new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({filePath:this.data.file,encoding:'base64',success:r=>resolve(r.data),fail:()=>reject(new Error('未能读取图片，请重新选择'))}))
      const res=await api.uploadMaterial({name:this.data.name.trim(),cat:this.data.categories[this.data.category],desc:this.data.desc.trim(),meaning:this.data.meaning.trim(),origin:this.data.origin.trim(),base64:data})
      F.toast('素材上传成功','success')
      if(this._purpose==='mockup'){app.globalData.mockupSelection={type:'upload',material:res.data,label:res.data.name};wx.navigateBack({delta:2})}
      else wx.redirectTo({url:'/pages/pattern-detail/pattern-detail?id='+res.data.id})
    }catch(error){if(!F.loginRequired(error))F.explain('上传失败',error.message+'。已填写的内容仍保留。')}
    finally{this.setData({uploading:false})}
  }
})
