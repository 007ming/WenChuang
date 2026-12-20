// Product compositing engine. All geometry is in normalized product coordinates.
// The source photographs retain their texture and shadows through pixel-level ink blending.
const bound = (value,min,max) => Math.max(min,Math.min(max,value))
const mix = (a,b,t) => a + (b-a)*t

function projectUV(u, v, profile) {
  if (profile.warp === 'cylinder') {
    const c = profile.curvature || .85
    const angle = Math.asin(bound((u-.5)*2*c,-.999,.999))
    return { u:.5 + angle/(2*Math.asin(c)), v:.5+(v-.5)*(1+.10*(1-Math.cos(angle))) }
  }
  if (profile.warp === 'fabric') {
    const fold=profile.fold||.01
    return {u:u+Math.sin(v*Math.PI*3+u*2)*fold*Math.sin(u*Math.PI),
      v:v+Math.sin(u*Math.PI*4+v*2)*fold*.6*Math.sin(v*Math.PI)}
  }
  if(profile.warp==='soft'){
    const c=profile.curvature||.2
    return {u:.5+(u-.5)*(1+c*Math.pow(2*(v-.5),2)*.2),v}
  }
  return {u,v}
}

function clipAlpha(u,v,zone,width,height) {
  if(u<0||u>1||v<0||v>1)return 0
  const radius=Math.max(1,(zone.radius||.03)*Math.min(width,height))
  const x=u*width,y=v*height
  const dx=Math.max(radius-x, x-(width-radius),0)
  const dy=Math.max(radius-y, y-(height-radius),0)
  return bound(radius-Math.hypot(dx,dy),0,1)
}

// Lightweight deterministic texture, no random variations between preview and saved image.
function inkStrength(x,y,luma,profile) {
  const grain=(((x*73856093 ^ y*19349663)>>>0)%1024)/1023-.5
  const weave=(Math.sin(x*2.31)+Math.sin(y*2.09))*.25
  const reflection=profile.highlight*bound((luma-.80)/.20,0,1)
  return bound(profile.ink*(1+grain*profile.grain+weave*profile.weave)*(1-reflection),0,1)
}

// Bilinear sampling, avoiding dark transparent edges by interpolating premultiplied channels.
function sampleArtwork(data,width,height,u,v,result) {
  const x=bound(u*(width-1),0,width-1),y=bound(v*(height-1),0,height-1)
  const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(width-1,x0+1),y1=Math.min(height-1,y0+1)
  const dx=x-x0,dy=y-y0
  const indices=[(y0*width+x0)*4,(y0*width+x1)*4,(y1*width+x0)*4,(y1*width+x1)*4]
  const weights=[(1-dx)*(1-dy),dx*(1-dy),(1-dx)*dy,dx*dy]
  let alpha=0,r=0,g=0,b=0
  for(let i=0;i<4;i++){
    const a=data[indices[i]+3]/255*weights[i]
    alpha+=a;r+=data[indices[i]]*a;g+=data[indices[i]+1]*a;b+=data[indices[i]+2]*a
  }
  result[0]=alpha?r/alpha:0;result[1]=alpha?g/alpha:0;result[2]=alpha?b/alpha:0;result[3]=alpha
}

function compositeMockup(base,artwork,profile,carrier) {
  const {width,height}=base,zone=profile.zone
  const result=new Uint8ClampedArray(base.data)
  const zw=zone.w*width,zh=zone.h*height,left=zone.x*width,top=zone.y*height
  const square=Math.min(zw,zh),fitX=square/zw,fitY=square/zh
  const scale=bound(carrier.scale,.5,2),cx=carrier.x/100,cy=carrier.y/100
  const sample=[0,0,0,0]
  for(let y=Math.max(0,Math.floor(top));y<Math.min(height,Math.ceil(top+zh));y++){
    for(let x=Math.max(0,Math.floor(left));x<Math.min(width,Math.ceil(left+zw));x++){
      const u=(x+.5-left)/zw,v=(y+.5-top)/zh,mask=clipAlpha(u,v,zone,zw,zh)
      if(mask===0)continue
      const uv=projectUV(u,v,profile)
      const au=(uv.u-cx)/(fitX*scale)+.5,av=(uv.v-cy)/(fitY*scale)+.5
      if(au<0||au>1||av<0||av>1)continue
      sampleArtwork(artwork.data,artwork.width,artwork.height,au,av,sample)
      if(sample[3]<.003)continue
      const at=(y*width+x)*4
      const luma=(base.data[at]*.2126+base.data[at+1]*.7152+base.data[at+2]*.0722)/255
      const strength=inkStrength(x,y,luma,profile)*sample[3]*mask
      const neutral=(sample[0]*.2126+sample[1]*.7152+sample[2]*.0722)
      for(let c=0;c<3;c++){
        // The light, neutral paper in digitized motifs acts as the absence of ink.
        // Darker colored pixels modulate the photograph, retaining its folds and texture.
        const colored=bound(mix(neutral,sample[c],profile.saturation),0,255)
        const ink=Math.min(1,colored/profile.paperWhite)
        result[at+c]=Math.round(base.data[at+c]*(1-strength*(1-ink)))
      }
    }
  }
  return result
}

function recolor(data,color) {
  if(color===0)return
  const degrees=[0,160,90,320,0][color]||0
  const angle=degrees*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle)
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue
    const r=data[i],g=data[i+1],b=data[i+2]
    if(color===4){
      const gray=.2126*r+.7152*g+.0722*b
      data[i]=data[i+1]=data[i+2]=gray
    }else{
      data[i]=(.213+cos*.787-sin*.213)*r+(.715-cos*.715-sin*.715)*g+(.072-cos*.072+sin*.928)*b
      data[i+1]=(.213-cos*.213+sin*.143)*r+(.715+cos*.285+sin*.140)*g+(.072-cos*.072-sin*.283)*b
      data[i+2]=(.213-cos*.213-sin*.787)*r+(.715-cos*.715+sin*.715)*g+(.072+cos*.928+sin*.072)*b
    }
  }
}

// Shared by the WeChat canvas and browser preview.
function renderArtwork(artCanvas,scratchCanvas,items,images,size=512){
  artCanvas.width=size;artCanvas.height=size
  const ctx=artCanvas.getContext('2d')
  ctx.clearRect(0,0,size,size)
  const cache=new Map()
  for(const item of items){
    const img=images.get(item.img)
    if(!img)throw new Error('纹样图片未加载')
    const iw=img.width||img.naturalWidth,ih=img.height||img.naturalHeight
    if(!iw||!ih)throw new Error('纹样图片尺寸无效')
    let sx=0,sy=0,sw=iw,sh=ih
    if(item.crop){sx=item.crop.x*iw;sy=item.crop.y*ih;sw=item.crop.size*iw;sh=item.crop.size*ih}
    const max=size*.46,fit=Math.min(max/sw,max/sh)
    const dw=sw*fit,dh=sh*fit
    ctx.save()
    ctx.translate(item.x/100*size,item.y/100*size)
    ctx.rotate(item.rotation*Math.PI/180)
    ctx.scale((item.mirror?-1:1)*item.scale,item.scale)
    ctx.globalAlpha=item.ghost ? .7 : 1
    if(item.color){
      const key=item.img+'|'+JSON.stringify(item.crop||{})+'|'+item.color
      let converted=cache.get(key)
      if(!converted){
        const factor=Math.min(1,size/Math.max(sw,sh))
        scratchCanvas.width=Math.max(1,Math.round(sw*factor));scratchCanvas.height=Math.max(1,Math.round(sh*factor))
        const scratch=scratchCanvas.getContext('2d')
        scratch.clearRect(0,0,scratchCanvas.width,scratchCanvas.height)
        scratch.drawImage(img,sx,sy,sw,sh,0,0,scratchCanvas.width,scratchCanvas.height)
        converted=scratch.getImageData(0,0,scratchCanvas.width,scratchCanvas.height)
        recolor(converted.data,item.color);cache.set(key,converted)
      }
      scratchCanvas.width=converted.width;scratchCanvas.height=converted.height
      scratchCanvas.getContext('2d').putImageData(converted,0,0)
      ctx.drawImage(scratchCanvas,-dw/2,-dh/2,dw,dh)
    }else ctx.drawImage(img,sx,sy,sw,sh,-dw/2,-dh/2,dw,dh)
    ctx.restore()
  }
  return ctx.getImageData(0,0,size,size)
}

function drawMockup(canvas,artCanvas,scratchCanvas,photo,items,images,profile,carrier,size=768){
  canvas.width=size;canvas.height=size
  const ctx=canvas.getContext('2d')
  ctx.drawImage(photo,0,0,size,size)
  const base=ctx.getImageData(0,0,size,size)
  const artwork=renderArtwork(artCanvas,scratchCanvas,items,images)
  const result=compositeMockup(base,artwork,profile,carrier)
  base.data.set(result)
  ctx.putImageData(base,0,0)
}
const engine={projectUV,clipAlpha,inkStrength,recolor,compositeMockup,renderArtwork,drawMockup}
if(typeof module!=='undefined'&&module.exports)module.exports=engine
else if(typeof window!=='undefined')window.MockupEngine=engine
