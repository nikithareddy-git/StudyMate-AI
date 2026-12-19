const CACHE="studymate-shell-v6";
const isAsset=u=>u.origin===self.location.origin&&(/^\/(?:_next|assets|@vite|@id|node_modules)\//.test(u.pathname)||/\.(?:js|css|woff2?|png|ico)$/.test(u.pathname))&&!u.pathname.startsWith("/api/");
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>fetch("/",{cache:"reload"}).then(r=>{if(r.ok)return c.put("/",r)}).catch(()=>{})))});
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim().then(()=>caches.keys()).then(keys=>Promise.all(keys.filter(k=>k.startsWith("studymate-shell-")&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("message",e=>{if(e.data?.type==="warm")e.waitUntil(caches.open(CACHE).then(async c=>{await Promise.all((e.data.paths||[]).slice(0,180).filter(p=>{try{return isAsset(new URL(p,self.location.origin))}catch{return false}}).map(async p=>{try{const r=await fetch(p);if(r.ok)await c.put(p,r)}catch{}}))}))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==self.location.origin||u.pathname.startsWith("/api/")||u.pathname.includes("signin")||u.pathname.includes("signout")||u.pathname.includes("callback"))return;
 if(e.request.mode==="navigate"&&u.pathname==="/"){e.respondWith(fetch(e.request).then(async r=>{if(r.ok&&r.headers.get("content-type")?.includes("text/html")){const c=await caches.open(CACHE);await c.put("/",r.clone())}return r}).catch(async()=>await caches.match("/")||new Response("Open StudyMate once online to enable offline access.",{status:503})));return}
 if(isAsset(u))e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone())}return r})));
});
