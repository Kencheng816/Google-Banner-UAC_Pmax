// Static transport shared by file:// and HTTPS. No fetch/XHR, server or CDN.
const pending = new Map();
export function decodeBlob(base64, mime='application/octet-stream') {
  const raw = atob(base64), bytes = new Uint8Array(raw.length);
  for (let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i);
  return new Blob([bytes],{type:mime});
}
export function mimeFor(name) {
  const extension=String(name).split('.').pop().toLowerCase();
  return ({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',avif:'image/avif',gif:'image/gif',svg:'image/svg+xml',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})[extension] || 'application/octet-stream';
}
export function workbookBlob() {
  if (!globalThis.PMAX_BOOT?.workbook) throw Error('離線工單資料缺失，請完整解壓縮');
  return decodeBlob(globalThis.PMAX_BOOT.workbook,mimeFor('xlsx'));
}
// Each asset script registers only its own immutable byte payload. No base64 image is drawn directly.
globalThis.PMAXOfflineData = Object.freeze({receive(hash,base64){
  const task=pending.get(hash);
  if(task) task.accept(base64);
}});
export function loadPack(asset) {
  if (!asset || !/^[0-9a-f]{64}$/.test(asset.hash)) return Promise.reject(Error('無效素材 Hash'));
  const hash=asset.hash;
  if (pending.has(hash)) return pending.get(hash).promise;
  const script=document.createElement('script');
  script.async=true;
  script.src=`offline-data/blobs/${hash}.js`;
  let resolve,reject,received=false,settled=false,timer;
  const promise=new Promise((res,rej)=>{resolve=res;reject=rej;});
  const finish=(err,blob)=>{
    if(settled)return;settled=true;clearTimeout(timer);pending.delete(hash);script.remove();
    if(err)reject(err);else resolve(blob);
  };
  pending.set(hash,{promise,accept(base64){
    if(settled||received)return;received=true;
    try {const blob=decodeBlob(base64,mimeFor(asset.name));if(blob.size!==asset.bytes)throw Error('素材容量不符 '+asset.name);finish(null,blob);}
    catch(e){finish(e);}
  }});
  script.onerror=()=>finish(Error('離線素材檔缺失 '+asset.name+'，請完整解壓縮')); 
  script.onload=()=>{if(!received)finish(Error('離線素材未註冊 '+asset.name));};
  timer=setTimeout(()=>finish(Error('離線素材讀取逾時 '+asset.name)),30000);
  try{document.head.append(script);}catch(e){finish(e);}
  return promise;
}
