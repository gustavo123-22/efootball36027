/* Native images live in immutable local files; project/history retain short references. */
(() => {
  const enabled=()=>typeof window.AndroidCardDesigner?.assetStorageVersion==='function'&&AndroidCardDesigner.assetStorageVersion()>=1;
  async function compact(project){
    if(!enabled())return project;
    const changes=[],known=new Map();
    async function visit(object){
      for(const key of Object.keys(object)){
        const value=object[key];
        if(['asset','src','screenshot'].includes(key)&&typeof value==='string'&&value.startsWith('data:image/')){
          let path=known.get(value);
          if(!path){const response=await fetch('/api/assets/store',{method:'POST',body:JSON.stringify({image:value})});
            const result=await response.json();if(!response.ok||result.error)throw Error(result.error||'素材保存失败');
            path=result.path;if(!/^\/assets\/diy-local\/[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(path))throw Error('素材回执错误');
            known.set(value,path);
          }
          changes.push([object,key,value,path]);
        }else if(value&&typeof value==='object')await visit(value);
      }
    }
    await visit(project);
    // No references change unless every image is durable. Preserve concurrent edits.
    for(const [object,key,before,path] of changes)if(object[key]===before)object[key]=path;
    return project;
  }
  window.DiyProjectAssets={compact,enabled};
})();
