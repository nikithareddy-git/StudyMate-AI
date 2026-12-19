const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/";

// Prefer general-purpose, free-tier-capable Flash-Lite/Flash models, not
// specialist audio/image/live models or paid-only Pro models.
const PREFERRED = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-4-hydrogen", "gemini-2.5-flash-lite", "gemini-3-flash-preview"];
export const DEFAULT_MODEL = "models/" + PREFERRED[0];
type Model = {name:string;supportedGenerationMethods?:string[]};
const nameOf=(name:string)=>name.startsWith("models/")?name:"models/"+name;
function eligible(name:string){return /^models\/gemini-[\w.-]+$/.test(name)&&!/(?:tts|image|live|embedding|robotics|computer-use|transcribe|omni|exp|nano-banana|preview.*vision|deep-research|aqa|pro|carbon|neon|argon)/i.test(name)&&
  (/flash|hydrogen/i.test(name))&&!/^models\/gemini-(?:1\.|2\.0|2\.5-flash(?:$|-preview))/.test(name)}
function modelScore(name:string){const n=name.replace(/^models\//,"");const rank=PREFERRED.indexOf(n);if(rank>=0)return rank;const version=Number(n.match(/gemini-(\d+(?:\.\d+)?)/)?.[1]||0);return 20-(version*2)+(n.includes("flash-lite")?0:4)+(n.includes("preview")?10:0)}
export function availableModels(models:Model[]){return [...new Set(models.filter(m=>m.supportedGenerationMethods?.includes("generateContent")&&typeof m.name==="string"&&eligible(m.name)).map(m=>m.name))].sort((a,b)=>modelScore(a)-modelScore(b))}
export class GeminiError extends Error{
  constructor(public status:number, public kind:"model"|"key"|"quota"|"quota-model"|"network"|"service"|"request"|"blocked"|"empty",message:string,public attempts:string[]=[]){super(message)}
}
export async function geminiCall(path:string,key:string,body?:unknown,fetcher:typeof fetch=fetch):Promise<any>{
 let res:Response;
 try{res=await fetcher(ENDPOINT+path,{method:body===undefined?"GET":"POST",headers:{"x-goog-api-key":key,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})})}
 catch{throw new GeminiError(503,"network","The server could not reach Google Gemini. Try again shortly; your saved key has not been changed.")}
 if(!res.ok){
  // Provider messages are used solely to classify errors; never return or log them.
  let detail:any={};try{detail=(await res.json() as any)?.error||{}}catch{}
  const msg=String(detail.message||"");const info=Array.isArray(detail.details)?detail.details:[];
  const keyIssue=info.some((x:any)=>/API_KEY|CREDENTIAL|AUTHENTICATION/.test(String(x.reason||"")))||/API key (?:not valid|invalid|expired|missing)|invalid api key|credentials are invalid|API_KEY_INVALID/i.test(msg);
  if(res.status===401||keyIssue)throw new GeminiError(res.status,"key","Gemini rejected the API key. Check your key in Google AI Studio, then update it in Settings.");
  if(res.status===404&&path.includes(":generateContent")||[400,403].includes(res.status)&&/(?:model.{0,90}(?:not found|not supported|not available|unavailable|not enabled|not accessible|does not support|not permitted)|(?:access|permission).{0,60}model|(?:not supported|unavailable).{0,60}model|generateContent.{0,50}not supported)/i.test(msg))throw new GeminiError(res.status,"model","The Gemini model is no longer accessible to this project.");
  if(res.status===429){
    const noModelQuota=/limit:\s*0\b|quota.{0,70}(?:limit|value)\s*[:=]\s*0\b/i.test(msg)||info.some((x:any)=>x.violations?.some((v:any)=>String(v.quotaValue)==="0"));
    throw new GeminiError(res.status,noModelQuota?"quota-model":"quota","Gemini quota or rate limit reached. Try again later or check your AI Studio usage limits.");
  }
  if(res.status===403)throw new GeminiError(res.status,"key","Gemini access was denied. Check the API key's project and API restrictions in Google AI Studio.");
  if(res.status===400||res.status===413)throw new GeminiError(res.status,"request","Gemini could not process this request. Check the document format and size, or split a large syllabus into smaller sections.");
  if([500,502,503,504].includes(res.status))throw new GeminiError(res.status,"service","Gemini returned a temporary server error (HTTP "+res.status+").");
  if(res.status>=500)throw new GeminiError(res.status,"service","Gemini service error (HTTP "+res.status+").");
  throw new GeminiError(res.status,"request","Gemini request failed (HTTP "+res.status+"). Try again.");
 }
 return res.json();
}
export async function discoverModels(key:string,fetcher:typeof fetch=fetch){
 let token="",all:Model[]=[];
 for(let i=0;i<5;i++){
  const response=await geminiCall("models?pageSize=100"+(token?"&pageToken="+encodeURIComponent(token):""),key,undefined,fetcher);
  all.push(...(Array.isArray(response.models)?response.models:[]));token=String(response.nextPageToken||"");if(!token)break;
 }
 return availableModels(all);
}
function answerText(output:any){const candidate=output?.candidates?.find((c:any)=>c?.content?.parts?.some((p:any)=>typeof p.text==="string"&&!p.thought));if(output?.promptFeedback?.blockReason||output?.candidates?.some((c:any)=>c.finishReason==="SAFETY"))throw new GeminiError(400,"blocked","Gemini blocked this request. Try rephrasing the question.");if(!candidate)throw new GeminiError(502,"empty","Gemini returned no answer. Try a shorter request.");if(candidate.finishReason==="MAX_TOKENS")throw new GeminiError(400,"request","The response reached Gemini's output limit. Split the syllabus or request into smaller sections.");return candidate.content.parts.filter((p:any)=>!p.thought).map((p:any)=>p.text||"").join("").trim()}
const transient=(e:unknown)=>e instanceof GeminiError&&(e.kind==="service"||e.kind==="network");
const recoverable=(e:unknown)=>e instanceof GeminiError&&(e.kind==="model"||e.kind==="quota-model"||transient(e));
const defaultSleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
/** Use a working saved model first. Recover from retirement and transient overload.
 * Fallback is limited to compatible free-tier-capable models; never retry invalid
 * credentials, general quota errors, document-size errors or blocked content. */
export async function generateWithFallback(key:string,savedModel:string|null|undefined,body:unknown,fetcher:typeof fetch=fetch,sleep:(ms:number)=>Promise<void>=defaultSleep){
 const tried=new Set<string>(), attempts:string[]=[];
 const failures:GeminiError[]=[];
 let temporaryFailures=0,onlyTransientModel:string|undefined;
 const maxGenerationAttempts=5;
 async function attempt(model:string){
   tried.add(model);attempts.push(model);
   try{return {model,text:answerText(await geminiCall(model+":generateContent",key,body,fetcher)),attempts:attempts.slice()}}
   catch(e){if(!(e instanceof GeminiError)||!recoverable(e))throw e;failures.push(e);if(transient(e)){temporaryFailures++;onlyTransientModel=model}return null}
 }
 const pause=async()=>{if(temporaryFailures)await sleep(Math.min(1800,400*2**Math.min(temporaryFailures-1,3)))};
 if(savedModel&&eligible(nameOf(savedModel))){
   const result=await attempt(nameOf(savedModel));if(result)return result;await pause();
 }
 let models:string[]=[];
 try{models=await discoverModels(key,fetcher)}catch(e){
   if(!transient(e))throw e;
   // Listing itself can be overloaded. Retry once, then try a short list of
   // known compatible, free-tier-capable IDs directly rather than giving up.
   if(e instanceof GeminiError)failures.push(e);
   await sleep(500);
   try{models=await discoverModels(key,fetcher)}catch(second){
     if(!transient(second))throw second;
     if(second instanceof GeminiError)failures.push(second);
     models=PREFERRED.slice(0,4).map(nameOf);
   }
 }
 if(!models.length&&!attempts.length)throw new GeminiError(404,"model","No supported Gemini Flash models are available for this API project. Check model access in Google AI Studio.");
 for(const model of models.filter(m=>!tried.has(m))){
   if(attempts.length>=maxGenerationAttempts)break;
   const result=await attempt(model);if(result)return result;
   await pause();
 }
 // If every alternative failed and at least one failure was temporary, retry
 // that model once after a short backoff. Keep the total request count bounded.
 if(onlyTransientModel&&attempts.length<maxGenerationAttempts){
   await sleep(1200);
   const result=await attempt(onlyTransientModel);if(result)return result;
 }
 const lastService=[...failures].reverse().find(e=>e.kind==="service"||e.kind==="network");
 const uniqueCount=tried.size;
 if(lastService){
   const errorLabel=lastService.kind==="network"?"network error":"HTTP "+lastService.status;
   throw new GeminiError(lastService.status,lastService.kind,
     "Gemini did not respond after trying "+uniqueCount+" compatible "+(uniqueCount===1?"model":"models")+" ("+errorLabel+"). Your saved key is unchanged. Try again later or check Google AI Studio. For now, you can paste a clearly labeled syllabus and use the planner without AI.",
     attempts);
 }
 if(failures.some(e=>e.kind==="quota-model"))throw new GeminiError(429,"quota","Your available Gemini models have no generation quota in this project. Check AI Studio usage limits.",attempts);
 throw new GeminiError(404,"model","Google Gemini has no usable generation model for this project right now. Check model availability in AI Studio; your saved key is still intact.",attempts);
}
