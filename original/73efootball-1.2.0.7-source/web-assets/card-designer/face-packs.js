// Face-pack picker (DIY lab): visual cards for the device face library. Pick one as this work's face, import a
// .efp file, remove unused packs. The browser never names a path or a face key on its own: it only echoes
// {key, manifestHash} of a pack the device registry listed, and the host re-verifies that pair at preview/generation.
(()=>{
  const $=id=>document.getElementById(id);
  let packs=null,storage=null,busy=false,root=null,armed=null,armTimer,glbJob=null,cancelRequested=false;
  const glbEnabled=()=>{try{return window.AndroidCardDesigner?.faceGlbVersion?.()===1;}catch{return false;}};
  function b64(buffer){let out='';const bytes=new Uint8Array(buffer);for(let i=0;i<bytes.length;i+=0x8000)out+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(out);}
  let sayFn=null;
  function say(text){if(sayFn)sayFn(text);else if(root)root.querySelector('.fp-status').textContent=text||'';}
  // E384: retry a start-up read that queued behind or was rejected by the editor's other requests; keep a loaded list.
  let retry=null;
  async function load(attempt=0){
    clearTimeout(retry);
    try{const r=await request('/api/generation/face-list',{});packs=Array.isArray(r.packs)?r.packs:[];storage=r.storage||null;if(attempt)say('');}
    catch(e){
      if(attempt<4){say('脸模库读取中，稍后自动重试…');retry=setTimeout(()=>load(attempt+1),1500*(attempt+1));return;}
      if(packs===null){packs=[];storage=null;}say('脸模库仅手机端可用，或暂时读取失败：'+e.message);
    }
    fill();
  }
  // The library page can be opened straight from the launcher before any work is loaded: no selection then, not a crash.
  function current(){try{return window.DiyFacePack?.get()||null;}catch{return null;}}
  function choose(pack){window.DiyFacePack?.set(pack?{key:pack.key,manifestHash:pack.manifestHash}:null);armed=null;fill();}
  function card(kind,title,sub,selected,onpick,avatar){
    const b=document.createElement('button');b.type='button';b.className='fp-card'+(kind==='default'?' fp-default':'');b.setAttribute('aria-pressed',String(selected));
    const a=document.createElement('span');a.className='fp-avatar';a.textContent=avatar;
    const t=document.createElement('strong');t.textContent=title;
    const s=document.createElement('small');s.textContent=sub;
    b.append(a,t,s);b.onclick=onpick;return b;
  }
  function fill(){
    if(!root)return;const list=root.querySelector('.fp-list'),ref=current();list.replaceChildren();
    root.querySelector('.fp-storage').textContent=storage?'脸模库 '+storage.count+'/'+storage.maxPacks+' 个 · 已占用 '+(storage.bytes/1048576).toFixed(1)+' MB · 设备可用 '+(storage.freeBytes/1073741824).toFixed(1)+' GB':'';
    list.append(card('default','默认','模型自带的脸',!ref,()=>choose(null),'◎'));
    const known=(packs||[]).some(p=>ref&&p.key===ref.key&&p.manifestHash===ref.manifestHash);
    for(const p of packs||[]){
      const selected=!!ref&&p.key===ref.key&&p.manifestHash===ref.manifestHash;
      list.append(card('pack',p.name,String(p.key)+(p.inUse?' · 使用中':''),selected,()=>choose(p),String(p.name||'?').trim().slice(0,1).toUpperCase()));
    }
    if(ref&&!known)list.append(card('pack','已保存的脸模','编号 '+ref.key+' · 本机未导入',true,()=>{},'!'));
    const selectedPack=(packs||[]).find(p=>ref&&p.key===ref.key&&p.manifestHash===ref.manifestHash);
    const remove=root.querySelector('.fp-remove');
    remove.hidden=!selectedPack||!!selectedPack.inUse;remove.disabled=busy;remove.textContent=armed&&selectedPack&&armed===selectedPack.key?'确认删除':'删除所选脸模';
    root.querySelector('.fp-add').disabled=busy;
    root.querySelector('.fp-cancel').hidden=!busy||!glbJob;
  }
  async function importGlb(file){
    if(!glbEnabled())throw Error('当前安装版本尚未提供GLB导入');
    if(file.size>32*1024*1024)throw Error('GLB文件过大（上限32MB）');
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
    const begin=await request('/api/generation/face-glb-begin',{name:file.name.replace(/\.glb$/i,'').trim().slice(0,40)||'Face',size:file.size,sha256:digest});
    glbJob=begin.token;fill();
    try{
      for(let offset=0;offset<file.size;offset+=262144){
        if(cancelRequested)throw Error('已取消导入');
        const part=await file.slice(offset,Math.min(file.size,offset+262144)).arrayBuffer();
        await request('/api/generation/face-glb-chunk',{token:glbJob,offset,dataBase64:b64(part)});
        say('正在读取模型… '+Math.floor(Math.min(file.size,offset+262144)*100/file.size)+'%');
      }
      if(cancelRequested)throw Error('已取消导入');
      await request('/api/generation/face-glb-start',{token:glbJob});
      const deadline=Date.now()+30*60*1000;
      while(Date.now()<deadline){
        const status=await request('/api/generation/face-glb-status',{token:glbJob});
        if(status.state==='IMPORTED')return status.receipt;
        if(status.state==='FAILED'||status.state==='CANCELLED')throw Error(status.message||'模型转换未完成');
        say(cancelRequested?'正在取消…':'正在手机上转换模型… '+status.percent+'%');
        await new Promise(resolve=>setTimeout(resolve,800));
      }
      throw Error('模型转换超时，请重试');
    }catch(error){
      try{await request('/api/generation/face-glb-cancel',{token:glbJob});}catch{}
      throw error;
    }finally{glbJob=null;}
  }
  async function importFile(file){
    if(!file)return;if(file.size>64*1024*1024){say('脸模文件过大（上限64MB）');return;}
    busy=true;cancelRequested=false;say('正在导入并校验…');fill();
    try{const r=/\.glb$/i.test(file.name)?await importGlb(file):await request('/api/generation/face-import',{dataBase64:b64(await file.arrayBuffer())});await load();
      window.DiyFacePack?.set({key:r.key,manifestHash:r.manifestHash});fill();say((r.reused?'该脸模已在脸模库：':'已导入：')+r.name+'。保存作品并重新预览后生效。');}
    catch(e){say('导入失败：'+e.message);}
    finally{busy=false;fill();}
  }
  async function removeSelected(){
    const ref=current();const pack=(packs||[]).find(p=>ref&&p.key===ref.key&&p.manifestHash===ref.manifestHash);if(!pack||pack.inUse)return;
    // WebView confirm() is not wired in this panel: deletion is a deliberate second tap within 3 s.
    if(armed!==pack.key){armed=pack.key;clearTimeout(armTimer);armTimer=setTimeout(()=>{armed=null;fill();},3000);fill();return;}
    armed=null;clearTimeout(armTimer);busy=true;fill();
    try{await request('/api/generation/face-remove',{key:pack.key});window.DiyFacePack?.set(null);await load();say('已删除');}
    catch(e){say('删除失败：'+e.message);}
    finally{busy=false;fill();}
  }
  function build(anchor){
    root=document.createElement('div');root.id='facePackBox';root.className='face-pack-box';
    const title=document.createElement('strong');title.className='fp-title';title.textContent='脸模（只换脸，身体仍用所选模型）';
    const list=document.createElement('div');list.className='fp-list';list.setAttribute('role','group');list.setAttribute('aria-label','选择脸模');
    const file=document.createElement('input');file.type='file';file.accept=glbEnabled()?'.efp,.glb':'.efp';file.hidden=true;file.onchange=()=>{importFile(file.files[0]);file.value='';};
    const add=document.createElement('button');add.type='button';add.className='fp-add';add.textContent='＋ 导入脸模';add.onclick=()=>file.click();
    const remove=document.createElement('button');remove.type='button';remove.className='fp-remove';remove.hidden=true;remove.onclick=removeSelected;
    const cancel=document.createElement('button');cancel.type='button';cancel.className='fp-cancel';cancel.textContent='取消导入';cancel.hidden=true;
    cancel.onclick=async()=>{cancelRequested=true;if(glbJob){try{await request('/api/generation/face-glb-cancel',{token:glbJob});say('正在取消…');}catch(e){say(e.message);}}};
    const row=document.createElement('div');row.className='fp-actions';row.append(add,remove,cancel);
    const status=document.createElement('p');status.className='fp-status';status.setAttribute('role','status');
    const space=document.createElement('p');space.className='fp-storage';
    root.append(title,list,row,file,space,status);anchor.after(root);
  }
  window.FacePackUi={refresh(){if(root)fill();}};
  // Used by the face-library import page (face-import-page.js): same conversion/import pipeline, its own progress text.
  window.FaceImportCore={
    glbEnabled,
    async run(file,progress){
      if(busy)throw Error('正在导入另一个脸模');
      busy=true;cancelRequested=false;sayFn=progress;fill();
      try{
        const r=/\.glb$/i.test(file.name)?await importGlb(file):await request('/api/generation/face-import',{dataBase64:b64(await file.arrayBuffer())});
        await load();return r;
      }finally{busy=false;sayFn=null;fill();}
    },
    async cancel(){cancelRequested=true;if(glbJob){try{await request('/api/generation/face-glb-cancel',{token:glbJob});say('正在取消…');}catch(e){say(e.message);}}}
  };
  const ready=setInterval(()=>{const anchor=$('vpModelLaunch');if(anchor&&window.DiyFacePack){clearInterval(ready);build(anchor);load();}},100);
})();
