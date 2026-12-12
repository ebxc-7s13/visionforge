import fs from "node:fs";
import crypto from "node:crypto";
const paths = fs
  .readdirSync("dist", { recursive: true })
  .filter((p) => fs.statSync("dist/" + p).isFile() && p !== "sw.js");
const hash = crypto.createHash("sha256");
let size = 0;
for (const p of paths) {
  const b = fs.readFileSync("dist/" + p);
  hash.update(b);
  size += b.length;
  if (p.endsWith("tflite")) throw Error("Do not distribute weights");
}
if (size > 30000000) throw Error("Shell size");
console.log("Shell bytes before service worker:", size);
fs.writeFileSync(
  "dist/sw.js",
  `const id='vf-shell-${hash.digest("hex").slice(0, 12)}'
self.oninstall=e=>e.waitUntil(caches.open(id).then(c=>c.addAll(${JSON.stringify(paths)})))
self.onactivate=e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('vf-shell-')&&k!==id)await caches.delete(k);await clients.claim()})())
self.onfetch=e=>{
const r=e.request
if(!r.url.startsWith(self.registration.scope)||r.method!=='GET')return
e.respondWith((async()=>{
const res=await(await caches.open(id)).match(r.mode==='navigate'?'index.html':r.url)
if(!res)return fetch(r)
const range=r.headers.get('Range')
if(!range)return res
const m=/^bytes=([0-9]+)-([0-9]*)$/.exec(range)
if(!m)return res
const data=await res.arrayBuffer(),n=data.byteLength,start=Number(m[1]),end=Math.min(n-1,m[2]?Number(m[2]):n-1)
if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}})
return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':res.headers.get('content-type'),'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+n}})
})())}`,
);
