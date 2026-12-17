// Preserve folder paths and fully enumerate nested directories; do not match by ordering.
export const isImageFile=f=>/\.(png|jpe?g|webp|avif|gif)$/i.test(f.name);
export const isWorkbookFile=f=>/\.xlsx$/i.test(f.name);
const entryFile=e=>new Promise((res,rej)=>e.file(res,rej));
const readBatch=r=>new Promise((res,rej)=>r.readEntries(res,rej));
function setPath(file,path){Object.defineProperty(file,'webkitRelativePath',{value:path.replace(/^\/+/,''),configurable:true});return file;}
async function walkEntry(e,out){if(e.isFile){out.push(setPath(await entryFile(e),e.fullPath||e.name));return;}if(e.isDirectory){const reader=e.createReader();while(true){const batch=await readBatch(reader);if(!batch.length)break;for(const child of batch)await walkEntry(child,out);}}}
async function walkHandle(h,out,prefix=''){if(h.kind==='file'){out.push(setPath(await h.getFile(),prefix+h.name));}else if(h.kind==='directory'){for await(const child of h.values())await walkHandle(child,out,prefix+h.name+'/');}}
export async function readDroppedFiles(dt){
 const plain=[...dt.files],items=[...dt.items].filter(i=>i.kind==='file');
 // Capture the drag store before first await (browser clears it after event).
 const captures=items.map(i=>({entry:i.webkitGetAsEntry?.(),handle:i.getAsFileSystemHandle?.().catch(()=>null),file:i.getAsFile?.()}));
 const out=[];for(const c of captures){if(c.entry){try{const batch=[];await walkEntry(c.entry,batch);out.push(...batch);continue;}catch(e){const h=await c.handle;if(!h)throw e;const batch=[];await walkHandle(h,batch);out.push(...batch);continue;}}const h=await c.handle;if(h){await walkHandle(h,out);continue;}if(c.file&&(c.file.size||c.file.type||isWorkbookFile(c.file)||isImageFile(c.file)))out.push(c.file);else if(c.file)throw Error('資料夾無法讀取，請點選資料夾匯入');}
 return captures.length?out:plain;
}
