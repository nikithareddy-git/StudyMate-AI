// Only the browser's local storage is used here. No API key or auth token is cached.
const DB="studymate-offline-v1";
function db():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore("files");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function run<T>(mode:IDBTransactionMode,fn:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction("files",mode),r=fn(tx.objectStore("files"));let v:T;r.onsuccess=()=>v=r.result;tx.oncomplete=()=>{d.close();resolve(v)};tx.onerror=()=>{d.close();reject(tx.error)};tx.onabort=()=>{d.close();reject(tx.error)}})}
export const offlineOwner=(u:any)=>u?.userId||"guest";
export const getOfflineFile=(owner:string,id:string)=>run<Blob|undefined>("readonly",s=>s.get(owner+"/"+id));
export const putOfflineFile=(owner:string,id:string,blob:Blob)=>run("readwrite",s=>s.put(blob,owner+"/"+id));
export const deleteOfflineFile=(owner:string,id:string)=>run("readwrite",s=>s.delete(owner+"/"+id));
export const offlineKey=(owner:string)=>"studymate-local-v2:"+owner;
export function readOffline(owner:string){try{return JSON.parse(localStorage.getItem(offlineKey(owner))||"null")}catch{return null}}
export function writeOffline(owner:string,data:any,base:number,pending:boolean){localStorage.setItem(offlineKey(owner),JSON.stringify({data,base,pending}));}
export async function cacheDocument(owner:string,file:any){const old=await getOfflineFile(owner,file.id);if(old)return old;if(file.localOnly)throw new Error("This local document is not available on this device.");const r=await fetch("/api/files?id="+encodeURIComponent(file.id));if(!r.ok)throw new Error("Document unavailable; connect to the internet to download it.");const blob=await r.blob();await putOfflineFile(owner,file.id,blob);return blob}
export async function registerOffline(){if(!("serviceWorker" in navigator))return;try{const reg=await navigator.serviceWorker.register("/study-offline.js",{scope:"/"});const ready=await navigator.serviceWorker.ready;const paths=[...document.querySelectorAll("script[src],link[rel=stylesheet],link[rel=modulepreload]")].map((e:any)=>e.src||e.href).concat(performance.getEntriesByType("resource").map(r=>r.name));(ready.active||reg.active)?.postMessage({type:"warm",paths})}catch{}}
