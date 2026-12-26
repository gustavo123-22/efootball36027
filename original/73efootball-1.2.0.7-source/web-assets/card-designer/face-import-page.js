// Phone face-import page (DIY lab, face library "导入脸模"): pick a .glb or .efp, look at the model in 3D,
// then import it into the device face library. The preview is local-only (three.js is bundled in /vendor-three);
// the file only goes to the host through the same face-glb-* / face-import actions the face picker uses.
(()=>{
  const $=id=>document.getElementById(id);
  const css=`
#faceImportPage{position:fixed;inset:0;z-index:60;overflow-y:auto;-webkit-overflow-scrolling:touch;color:var(--text,#f4efff);background:linear-gradient(180deg,#32205f 0,#150f22 220px,#100d17 100%);padding:calc(var(--native-safe-top,0px) + 14px) 16px 28px;font-family:inherit}
#faceImportPage[hidden]{display:none}
#faceImportPage .fi-top{display:flex;align-items:center;gap:12px;margin-bottom:16px}
#faceImportPage .fi-back{width:44px;height:44px;border-radius:14px;border:1px solid var(--line2,#4c385e);background:#1c1626;color:inherit;font-size:22px}
#faceImportPage .fi-eyebrow{display:block;font-family:LGothic,sans-serif;letter-spacing:.2em;color:var(--gold,#d1acff);font-size:13px}
#faceImportPage h2{margin:0;font-size:24px;line-height:1.1}
#faceImportPage .fi-pick{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:100%;min-height:104px;border-radius:18px;border:1.5px dashed var(--line2,#4c385e);background:rgba(255,255,255,.03);color:inherit;font-size:16px;font-weight:700}
#faceImportPage .fi-pick small{font-weight:400;color:var(--muted,#b8aac9);font-size:12px}
#faceImportPage .fi-plus{font-size:30px;line-height:1;color:var(--gold,#d1acff)}
#faceImportPage .fi-file{margin:10px 2px 0;color:var(--muted,#b8aac9);font-size:13px;word-break:break-all}
#faceImportPage .fi-card{margin-top:14px;border:1px solid var(--line2,#4c385e);border-radius:18px;background:var(--s2,#21182e);padding:12px}
#faceImportPage .fi-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}
#faceImportPage .fi-row button{min-height:34px;padding:0 14px;border-radius:999px;border:1px solid var(--line2,#4c385e);background:#1c1626;color:inherit;font-size:13px;font-weight:700}
#faceImportPage .fi-row button[aria-pressed=true]{border-color:var(--ember,#b58aec);background:#33244a}
#faceImportPage .fi-stage{position:relative;height:340px;border-radius:14px;overflow:hidden;touch-action:none;background:radial-gradient(circle at 50% 40%,#3a2a58,#181220 72%)}
#faceImportPage .fi-stage canvas{display:block;width:100%;height:100%}
#faceImportPage .fi-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;text-align:center;color:var(--muted,#b8aac9);font-size:13px;pointer-events:none}
#faceImportPage .fi-info{margin:10px 2px 0;color:var(--muted,#b8aac9);font-size:12px;line-height:1.5}
#faceImportPage .fi-go{width:100%;min-height:52px;margin-top:16px;border-radius:16px;border:0;background:var(--grad,linear-gradient(135deg,#9b6fe0,#c4a0ff));color:var(--on,#140d20);font-size:17px;font-weight:800}
#faceImportPage .fi-go:disabled{opacity:.45}
#faceImportPage .fi-cancel{width:100%;min-height:44px;margin-top:10px;border-radius:14px;border:1px solid var(--line2,#4c385e);background:#1c1626;color:inherit;font-size:15px}
#faceImportPage .fi-status{min-height:20px;margin:12px 2px 0;color:var(--gold,#d1acff);font-size:14px;line-height:1.5}`;
  const style=document.createElement('style');style.textContent=css;document.head.append(style);
  let page=null,file=null,busy=false,previewToken=0;
  const preview={three:null,renderer:null,scene:null,camera:null,controls:null,model:null,GLTFLoader:null,mode:'material',head:null,full:null};
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const core=()=>window.FaceImportCore;
  const glbOk=()=>!!core()?.glbEnabled();
  function status(text){if(page)page.querySelector('.fi-status').textContent=text||'';}
  function stageMsg(text){const m=page.querySelector('.fi-msg');m.textContent=text||'';m.hidden=!text;}
  async function ensureStage(){
    if(preview.renderer)return;
    const THREE=await import('three');const {GLTFLoader}=await import('/vendor-three/GLTFLoader.js');const {OrbitControls}=await import('/vendor-three/OrbitControls.js');
    const stage=page.querySelector('.fi-stage');
    const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;stage.prepend(renderer.domElement);
    const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0x6a5a80,1.25));
    const rig=(color,power,x,y,z)=>{const l=new THREE.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);};
    rig(0xfff4ea,2.8,.9,1.4,2.2);rig(0xcfc4ff,1.5,-2,.5,1.4);rig(0xd1acff,.9,0,1.2,-2.2);rig(0xffffff,.8,0,-1,1.5);
    const camera=new THREE.PerspectiveCamera(30,1,.01,1000);const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;
    Object.assign(preview,{three:THREE,GLTFLoader,renderer,scene,camera,controls});
    const resize=()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
    new ResizeObserver(resize).observe(stage);resize();
    renderer.setAnimationLoop(()=>{if(page.hidden)return;controls.update();renderer.render(scene,camera);});
  }
  function setView(name){
    if(!preview.model)return;const dir={front:[0,0,1],full:[0,0,1],side:[1,0,0],back:[0,0,-1]}[name];const focus=name==='full'?preview.full:preview.head;
    const d=focus.radius/Math.sin(preview.camera.fov*Math.PI/360)*1.05;
    preview.controls.target.copy(focus.center);preview.camera.position.set(focus.center.x+dir[0]*d,focus.center.y+dir[1]*d,focus.center.z+dir[2]*d);
    preview.camera.near=d/100;preview.camera.far=d*20;preview.camera.updateProjectionMatrix();preview.controls.update();
    for(const b of page.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===name));
  }
  function applyMode(){
    if(!preview.model)return;const T=preview.three;
    preview.model.traverse(o=>{if(!o.isMesh)return;if(!o.userData.orig)o.userData.orig=o.material;
      o.material=preview.mode==='material'?o.userData.orig:(preview.wire||(preview.wire=new T.MeshBasicMaterial({color:0xd1acff,wireframe:true})));});
    for(const b of page.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===preview.mode));
  }
  async function showPreview(f){
    const token=++previewToken;const card=page.querySelector('.fi-preview');card.hidden=!f;if(!f)return;stageMsg('正在载入预览…');
    try{
      await ensureStage();const T=preview.three;const url=URL.createObjectURL(f);
      const gltf=await new preview.GLTFLoader().loadAsync(url).finally(()=>URL.revokeObjectURL(url));
      if(token!==previewToken){gltf.scene.traverse(o=>{o.geometry&&o.geometry.dispose();});return;}
      if(preview.model){preview.scene.remove(preview.model);preview.model.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
      preview.model=gltf.scene;preview.wire=null;preview.scene.add(gltf.scene);gltf.scene.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(gltf.scene),size=box.getSize(new T.Vector3()),mid=box.getCenter(new T.Vector3());
      const radius=Math.max(size.length()/2,1e-3);preview.full={center:mid,radius};
      preview.head=size.y<0.8?{center:new T.Vector3(mid.x,box.min.y+size.y*0.70,mid.z),radius:size.y*0.34}:preview.full;
      gltf.scene.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){if(m.metalness!==undefined)m.metalness=0;if(m.alphaTest>0){m.alphaToCoverage=true;m.transparent=false;m.roughness=1;}else if(m.roughness>0.7)m.roughness=0.62;}});
      stageMsg('');preview.mode='material';setView('front');applyMode();
      page.querySelector('.fi-info').textContent='模型尺寸 '+size.x.toFixed(2)+' × '+size.y.toFixed(2)+' × '+size.z.toFixed(2)+'。单指旋转，双指缩放；预览只用于肉眼确认，不代表游戏内效果。';
    }catch(error){if(token===previewToken)stageMsg('预览无法载入（'+(error.message||'未知原因')+'），不影响导入。');}
  }
  function sync(){
    page.querySelector('.fi-go').disabled=busy||!file;
    page.querySelector('.fi-pick').disabled=busy;
    page.querySelector('.fi-cancel').hidden=!busy;
  }
  function choose(f){
    if(!f)return;const isGlb=/\.glb$/i.test(f.name);
    if(isGlb&&!glbOk()){file=null;status('当前安装版本尚未提供GLB导入，请选择 .efp 脸模包');sync();return;}
    if(isGlb&&f.size>32*1024*1024){file=null;status('GLB文件过大（上限32MB）');sync();return;}
    if(!isGlb&&f.size>64*1024*1024){file=null;status('脸模文件过大（上限64MB）');sync();return;}
    file=f;page.querySelector('.fi-file').textContent=f.name+' · '+(f.size/1048576).toFixed(1)+' MB';status('');sync();
    if(isGlb)showPreview(f);else{previewToken++;page.querySelector('.fi-preview').hidden=true;}
  }
  // Square-ish JPEG of the face (front view, material mode) for the library grid; '' when no preview is showing.
  function captureThumb(){
    try{
      if(!preview.model||!preview.renderer)return '';
      preview.mode='material';applyMode();setView('front');preview.renderer.render(preview.scene,preview.camera);
      const src=preview.renderer.domElement,w=src.width,h=src.height;if(!w||!h)return '';
      const ratio=3/4,cw=Math.min(w,Math.round(h*ratio)),ch=Math.round(cw/ratio),sx=Math.round((w-cw)/2),sy=Math.max(0,Math.round((h-ch)/2));
      const out=document.createElement('canvas');out.width=240;out.height=320;const g=out.getContext('2d');
      g.fillStyle='#241a38';g.fillRect(0,0,240,320);g.drawImage(src,sx,sy,cw,Math.min(ch,h),0,0,240,320);
      const url=out.toDataURL('image/jpeg',0.8);return url.length<60000?url:'';
    }catch{return '';}
  }
  async function run(){
    if(!file||busy)return;busy=true;sync();status('正在导入并校验…');
    const thumb=/\.glb$/i.test(file.name)?captureThumb():'';
    try{
      const r=await core().run(file,status);
      if(thumb&&r&&r.key!==undefined&&r.manifestHash){try{localStorage.setItem('diyFaceThumb:'+r.key+':'+String(r.manifestHash).slice(0,16),thumb);}catch{/* storage full: the library falls back to a letter */}}
      status((r.reused?'该脸模已在脸模库：':'已导入：')+r.name);file=null;page.querySelector('.fi-file').textContent='';
      window.dispatchEvent(new CustomEvent('diy-faces-changed'));
    }catch(e){status('导入失败：'+e.message);}
    finally{busy=false;sync();}
  }
  function build(){
    page=el('section');page.id='faceImportPage';page.hidden=true;
    const back=el('button','fi-back','‹');back.type='button';back.setAttribute('aria-label','返回脸模库');back.onclick=close;
    const head=el('div');head.append(el('span','fi-eyebrow','FACE'),el('h2','','导入脸模'));
    const top=el('div','fi-top');top.append(back,head);
    const input=el('input');input.type='file';input.hidden=true;input.accept='.glb,.efp';input.onchange=()=>{choose(input.files[0]);input.value='';};
    const pick=el('button','fi-pick');pick.type='button';pick.append(el('span','fi-plus','＋'),el('span','','选择脸模文件'),el('small','','.glb 模型（在手机上转换）或 .efp 脸模包'));pick.onclick=()=>input.click();
    const fileLine=el('p','fi-file');
    const card=el('div','fi-card fi-preview');card.hidden=true;
    const views=el('div','fi-row');
    for(const [k,t] of [['front','正面'],['full','全景'],['side','侧面'],['back','背面']]){const b=el('button','',t);b.type='button';b.dataset.view=k;b.onclick=()=>setView(k);views.append(b);}
    const modes=el('div','fi-row');
    for(const [k,t] of [['material','材质'],['wire','线框']]){const b=el('button','',t);b.type='button';b.dataset.mode=k;b.onclick=()=>{preview.mode=k;applyMode();};modes.append(b);}
    const stage=el('div','fi-stage');stage.append(el('div','fi-msg'));
    card.append(views,modes,stage,el('p','fi-info'));
    const go=el('button','fi-go','导入到脸模库');go.type='button';go.disabled=true;go.onclick=run;
    const cancel=el('button','fi-cancel','取消导入');cancel.type='button';cancel.hidden=true;cancel.onclick=()=>core()?.cancel();
    page.append(top,input,pick,fileLine,card,go,cancel,Object.assign(el('p','fi-status'),{role:'status'}));
    document.body.append(page);
  }
  function open(){if(!page)build();file=null;busy=false;page.querySelector('.fi-file').textContent='';page.querySelector('.fi-preview').hidden=true;status('');sync();page.hidden=false;page.scrollTop=0;}
  function close(){if(busy)return;previewToken++;if(page)page.hidden=true;}
  window.FaceImportPage={open,close};
})();
