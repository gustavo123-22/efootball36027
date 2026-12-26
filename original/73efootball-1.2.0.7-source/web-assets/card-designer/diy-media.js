/* Decoded media is disposable; authored source bytes always remain in project state. */
(() => {
  const entries=new Map(),leases=new Map();let clock=0,evictions=0;
  const MAX_IMAGES=24,MAX_BYTES=48*1024*1024;
  function activeSources(){
    const refs=new Set(),p=state?.players?.[player];
    if(document.body.classList.contains('diy-lab')&&document.documentElement.dataset.diyPage!=='editor')return refs;
    for(const kind of ['small','detail'])for(const l of p?.[kind]||[])if(l.visible)refs.add(l.asset);
    for(const cfg of Object.values(p?.appearance||{}))for(const id of [cfg.background,cfg.frame]){
      const a=window.CardBackgrounds?.resolve(id);if(a?.src)refs.add(a.src);
    }
    for(const cfg of Object.values(p?.calibration||{}))if(cfg.screenshot)refs.add(cfg.screenshot);
    return refs;
  }
  function remove(src){
    const im=images.get(src);if(im){im.onload=im.onerror=null;im.removeAttribute('src');}
    images.delete(src);entries.delete(src);evictions++;
  }
  function trim(clear=false){
    for(const src of entries.keys())if(!images.has(src))entries.delete(src);
    const protectedSources=activeSources();for(const [src,n]of leases)if(n>0)protectedSources.add(src);
    let bytes=[...entries.values()].reduce((n,e)=>n+e.bytes,0);
    for(const [src,e]of [...entries].sort((a,b)=>a[1].last-b[1].last)){
      if(!clear&&images.size<=MAX_IMAGES&&bytes<=MAX_BYTES)break;
      if(protectedSources.has(src))continue;
      bytes-=e.bytes;remove(src);
    }
  }
  window.DiyMedia={
    get(src){
      let im=images.get(src);
      if(!im){
        im=new Image();im.decoding='async';images.set(src,im);
        entries.set(src,{last:++clock,bytes:0});
        im.onload=()=>{const e=entries.get(src);if(!e)return;e.bytes=im.naturalWidth*im.naturalHeight*4;e.last=++clock;render();trim();};
        im.onerror=()=>inform('图片读取失败：'+imageLabel(src)+'；请重新导入或重试加载',true);
        im.src=src;
      }else if(entries.has(src))entries.get(src).last=++clock;
      return im;
    },
    lease(sources,{clear=true}={}){for(const s of sources)leases.set(s,(leases.get(s)||0)+1);
      let done=false;return()=>{if(done)return;done=true;for(const s of sources){const n=(leases.get(s)||1)-1;if(n)leases.set(s,n);else leases.delete(s);}trim(clear);};},
    trim,clear(){trim(true);},
    stats(){return{images:images.size,decodedBytes:[...entries.values()].reduce((n,e)=>n+e.bytes,0),leases:leases.size,evictions,maxImages:MAX_IMAGES,maxBytes:MAX_BYTES};}
  };
  window.addEventListener('pagehide',()=>{leases.clear();for(const src of [...images.keys()])remove(src);});
})();
