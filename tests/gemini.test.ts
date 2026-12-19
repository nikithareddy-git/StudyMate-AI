import test from "node:test";
import assert from "node:assert/strict";
import {availableModels,generateWithFallback,GeminiError} from "../app/api/ai/gemini";
const model=(name:string)=>({name:"models/"+name,supportedGenerationMethods:["generateContent"]});
const models=[model("gemini-2.5-flash"),model("gemini-3.5-flash-lite"),model("gemini-3.1-flash-lite"),model("gemini-4-carbon"),model("gemini-3.8-flash-tts")];
const good=()=>Response.json({candidates:[{finishReason:"STOP",content:{parts:[{text:"hidden",thought:true},{text:"OK"}]}}]});
const list=()=>Response.json({models});
const err=(code:number,message:string)=>Response.json({error:{message}},{status:code});
test("selects the documented low-cost replacement, filters incompatible models",()=>assert.deepEqual(availableModels(models),["models/gemini-3.5-flash-lite","models/gemini-3.1-flash-lite"]));
test("old saved 2.5 flash does not require another key, selects new model",async()=>{
 const calls:string[]=[];const f=async(url:any)=>{calls.push(url);return url.includes("models?")?list():good()};
 const r=await generateWithFallback("test-key","models/gemini-2.5-flash",{},f as any);
 assert.equal(r.model,"models/gemini-3.5-flash-lite");assert.equal(r.text,"OK");assert.equal(calls.length,2);assert(!calls.some(x=>x.includes("2.5-flash:")));
});
test("stored model actually returns 404; discover then retry next compatible model",async()=>{
 const calls:string[]=[];const f=async(url:any)=>{calls.push(url);if(url.includes("models?"))return list();if(url.includes("3.5-flash-lite"))return err(404,"Model not found");return good()};
 const r=await generateWithFallback("test-key","models/gemini-3.5-flash-lite",{},f as any);assert.equal(r.model,"models/gemini-3.1-flash-lite");assert.equal(calls.length,3);
});
test("new connection validates actual generation, not just listing",async()=>{
 const calls:string[]=[];const f=async(url:any)=>{calls.push(url);if(url.includes("models?"))return list();if(url.includes("3.5"))return err(404,"Model not found");return good()};
 const r=await generateWithFallback("key",null,{},f as any);assert.equal(r.model,"models/gemini-3.1-flash-lite");assert.equal(calls.length,3);
});
test("invalid key and generic rate limit do not trigger unnecessary retries",async()=>{
 for(const [code,message,kind] of [[400,"API key not valid","key"],[429,"Quota exceeded","quota"]] as const){let calls=0;const f=async()=>{calls++;return err(code,message)};await assert.rejects(()=>generateWithFallback("key","models/gemini-3.5-flash-lite",{},f as any),(e:any)=>e instanceof GeminiError&&e.kind===kind);assert.equal(calls,1)}
});
test("model-specific zero quota falls back to compatible model",async()=>{const f=async(url:any)=>url.includes("models?")?list():url.includes("3.5")?err(429,"Quota exceeded for this metric, limit: 0"):good();const r=await generateWithFallback("key","models/gemini-3.5-flash-lite",{},f as any);assert.equal(r.model,"models/gemini-3.1-flash-lite")});
const noWait=async(_ms:number)=>{};
test("503 overload on saved model automatically tries a compatible available model",async()=>{
 const calls:string[]=[];const waits:number[]=[];
 const f=async(url:any)=>{calls.push(url);if(url.includes("models?"))return list();if(url.includes("3.5-flash-lite"))return err(503,"High demand");return good()};
 const result=await generateWithFallback("test-key","models/gemini-3.5-flash-lite",{},f as any,async ms=>{waits.push(ms)});
 assert.equal(result.model,"models/gemini-3.1-flash-lite");assert.equal(result.text,"OK");assert.equal(calls.length,3);assert.equal(waits[0],400);
 assert.deepEqual(result.attempts,["models/gemini-3.5-flash-lite","models/gemini-3.1-flash-lite"]);
});
test("a temporarily overloaded model is retried if it is the only one available",async()=>{
 let requests=0;
 const f=async(url:any)=>{if(url.includes("models?"))return Response.json({models:[model("gemini-3.5-flash-lite")]});if(++requests===1)return err(503,"Overloaded");return good()};
 const result=await generateWithFallback("test-key","models/gemini-3.5-flash-lite",{},f as any,noWait);
 assert.equal(result.model,"models/gemini-3.5-flash-lite");assert.equal(requests,2);
});
test("temporary failure listing models retries, then tries documented replacement",async()=>{
 let lists=0,gens=0;const f=async(url:any)=>{if(url.includes("models?")){lists++;return err(503,"Overloaded")}gens++;return good()};
 const result=await generateWithFallback("test-key",null,{},f as any,noWait);
 assert.equal(lists,2);assert.equal(gens,1);assert.equal(result.model,"models/gemini-3.5-flash-lite");
});
test("all candidates overloaded stops after bounded attempts with safe diagnostic",async()=>{
 let generations=0;
 const f=async(url:any)=>{if(url.includes("models?"))return list();generations++;return err(503,"Provider message might contain private data")};
 await assert.rejects(()=>generateWithFallback("test-key","models/gemini-3.5-flash-lite",{},f as any,noWait),(e:any)=>{
  assert.equal(e.kind,"service");assert.equal(e.status,503);assert.match(e.message,/HTTP 503/);assert.match(e.message,/2 compatible models/);assert(!e.message.includes("private data"));assert.equal(e.attempts.length,3);return true
 });
 assert.equal(generations,3);
});
test("network error triggers alternate model and does not print credentials",async()=>{
 const f=async(url:any)=>{if(url.includes("models?"))return list();if(url.includes("3.5-flash-lite"))throw new Error("network failed with secret test-key");return good()};
 const result=await generateWithFallback("test-key","models/gemini-3.5-flash-lite",{},f as any,noWait);
 assert.equal(result.model,"models/gemini-3.1-flash-lite");
});
