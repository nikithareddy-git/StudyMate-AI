import {uid} from "./planner";

export type SyllabusRow={subject:string;subjectCode?:string;unit:string;title:string;subtopics:string[];minutes:number;difficulty:number;pages:string;summary?:string;fileId?:string};
const norm=(s:unknown)=>String(s||"").normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const clean=(s:unknown)=>String(s||"").trim().replace(/^\s*(?:[-•*▪]\s*|\d+[.)]\s+)/,"").trim();

/** Split lists at top-level delimiters while preserving formulas, parenthetical
 * definitions and examples. A colon-led heading supplies context to each topic. */
export function splitTopicList(value:unknown):string[]{
 const raw=String(value??"").replace(/\r/g,"").replace(/[•▪●]/g,";");
 const chunks:string[]=[];let depth=0,chunk="",context="";
 const push=()=>{let t=clean(chunk.replace(/^[–—-]\s*/,"").replace(/[;,.]$/,""));chunk="";if(!t)return;
  const colon=t.match(/^([^:]{2,70}):\s*(.+)$/);
  if(colon){context=colon[1].trim();t=colon[2].trim();if(t)chunks.push(context+": "+t)}
  else chunks.push(context&&!norm(t).includes(norm(context))?context+": "+t:t);
 };
 for(const ch of raw){
  if("([{".includes(ch))depth++;
  if(")]}".includes(ch))depth=Math.max(0,depth-1);
  if(depth===0&&(ch===","||ch===";"||ch==="\n")){push();if(ch!==",")context=""}
  else chunk+=ch;
 }
 push();return chunks.filter(Boolean);
}
const unitPattern=/^(?:unit|module|chapter)\s*[-:–—.]*\s*([0-9]+|[IVXLCDM]+)\b\s*[:–—.\-]*\s*(.*)$/i;
const roman:Record<string,string>={I:"1",II:"2",III:"3",IV:"4",V:"5",VI:"6",VII:"7",VIII:"8",IX:"9",X:"10"};
export function unitIdentity(unit:unknown){const m=String(unit||"").trim().match(unitPattern);return m?"unit "+(roman[m[1].toUpperCase()]||m[1]):norm(unit)}
/** Offline parser for explicitly labeled outlines and common JNTU-style course
 * headings. Does not guess an unidentified course or semester. */
export function parseExamOutline(text:string):SyllabusRow[]{
 let subject="",subjectCode="",unit="Unclassified",active=true;const rows:SyllabusRow[]=[];
 const push=(line:string)=>{for(const title of splitTopicList(line)){if(!title)continue;rows.push({subject,subjectCode,unit,title,subtopics:[],minutes:45,difficulty:2,pages:""})}};
 for(const raw of text.replace(/\r/g,"").split("\n")){
   const line=raw.trim().replace(/^#+\s*/,"").replace(/^\*\*(.*?)\*\*$/,"$1");
   if(!line)continue;
   const heading=line.match(/^(?:subject|course|paper)(?:\s*\d+)?\s*[:–—-]\s*(.+)$/i);
   const codeHeading=line.match(/^([A-Z]{2,}[\s-]?\d{2,}[A-Z0-9]*)\s*(?:[:–—-]\s*|\s+)([A-Za-z][^\n]*)$/);
   const nameThenCode=line.match(/^(.+?)\s*\(([A-Z]{2,}\d{2,}[A-Z0-9]*)\)\s*$/);
   if(heading||codeHeading||nameThenCode){subject=clean(heading?.[1]||codeHeading?.[2]||nameThenCode?.[1]);subjectCode=codeHeading?.[1]||nameThenCode?.[2]||"";unit="Unclassified";active=false;continue}
   const unitHeading=line.match(unitPattern);
   if(unitHeading){
    const label=unitHeading[2]||"",num=unitHeading[1].toUpperCase();
    // Inline lists after UNIT-I contain actual topics, not just a title.
    const inline=label.includes(",")||label.includes(";")||label.includes(":");
    unit="Unit "+num+(!inline&&label?": "+label:"");active=true;if(inline)push(label);continue;
   }
   if(/^(?:text\s*books?|reference\s*books?|references|course\s*objectives?|course\s*outcomes?|learning\s*outcomes?|prerequisites?|credits|assessment|suggested\s*readings?|web\s*resources?)\b/i.test(line)){active=false;continue}
   if(/^(?:[IVX]+|[1-5](?:st|nd|rd|th)?)\s*year\s*(?:[IVX]+|[12](?:st|nd)?)\s*(?:semester|sem)\b/i.test(line)){active=false;subject="";subjectCode="";unit="Unclassified";continue}
   if(active)push(line);
 }
 return rows;
}
export function normalizeSyllabusRows(value:unknown,fileId?:string):SyllabusRow[]{
 const arr=Array.isArray(value)?value:((value as any)?.topics??[]);
 if(!Array.isArray(arr))return [];
 return arr.filter(r=>r&&typeof r==="object").map(r=>({
  subject:clean(r.subject||r.subjectName),subjectCode:clean(r.subjectCode||r.code),
  unit:clean(r.unit)||"Unclassified",title:clean(r.title||r.topic),
  subtopics:Array.isArray(r.subtopics)?r.subtopics.map(clean).filter(Boolean):[],
  minutes:Math.max(5,Math.min(600,Number(r.minutes)||45)),difficulty:Math.max(1,Math.min(3,Number(r.difficulty)||2)),
  pages:String(r.pages||"").trim(),summary:String(r.summary||""),fileId
 })).filter(r=>r.title);
}
/** Turn an AI's grouped unit output (or older flat rows) into independent
 * study topics. The unit transcript is a coverage safety net, not external data. */
const topicKey=(v:unknown)=>norm(v).replace(/[^\p{L}\p{N}]+/gu," ").trim();
const asList=(v:any)=>Array.isArray(v)?v:typeof v==="string"?[v]:[];
export function expandDetailedSyllabus(value:any,fileId?:string):SyllabusRow[]{
 const rows:SyllabusRow[]=[];
 const emit=(base:SyllabusRow,title:string,minutes=base.minutes)=>{
  title=clean(title);if(!title)return;
  if(!rows.some(r=>norm(r.subject)===norm(base.subject)&&unitIdentity(r.unit)===unitIdentity(base.unit)&&topicKey(r.title)===topicKey(title)))rows.push({...base,title,subtopics:[],minutes});
 };
 const expand=(raw:any)=>{
  const [base]=normalizeSyllabusRows([raw],fileId);if(!base)return;
  const children=asList(raw.subtopics).flatMap(splitTopicList);
  if(children.length){
   const context=base.title,withContext=(child:string)=>topicKey(child).includes(topicKey(context))||unitIdentity(context)===unitIdentity(base.unit)||/^unit\b/i.test(context)?child:context+": "+child;
   const parts=children.map(withContext);for(const part of parts)emit(base,part,Math.max(10,Math.round(base.minutes/parts.length)));
  }else{
   const parts=splitTopicList(base.title);for(const part of parts)emit(base,part,Math.max(10,Math.round(base.minutes/Math.max(1,parts.length))));
  }
 };
 if(Array.isArray(value?.units)){
  for(const u of value.units){
   if(!u||typeof u!=="object"||!clean(u.unit)||!clean(u.subject))continue;
   const base={subject:u.subject,subjectCode:u.subjectCode,unit:u.unit,pages:u.pages,difficulty:2,minutes:30};
   for(const t of asList(u.topics)){const topic=typeof t==="string"?{title:t}:t;if(topic&&typeof topic==="object")expand({...base,...topic,subject:u.subject,subjectCode:u.subjectCode,unit:u.unit,pages:topic.pages||u.pages})}
   const covered=()=>topicKey(rows.filter(r=>norm(r.subject)===norm(u.subject)&&unitIdentity(r.unit)===unitIdentity(u.unit)).map(r=>r.title).join(" "));
   for(const phrase of splitTopicList(u.sourceText)){
    const key=topicKey(phrase),words=key.split(" ").filter(Boolean),all=covered().split(" ");
    if(key&&words.length&&!words.every(w=>all.includes(w)))expand({...base,title:phrase});
   }
  }
 }else for(const raw of (Array.isArray(value)?value:asList(value?.topics)))expand(raw);
 return rows;
}
export function mergeExamSyllabus(state:any,examId:string,rows:SyllabusRow[],fileId?:string){
 if(!state.exams.some((e:any)=>e.id===examId))throw new Error("Choose an existing examination.");
 if(!rows.length||rows.some(r=>!norm(r.subject)||!norm(r.unit)||!norm(r.title)))throw new Error("Enter a subject, unit and topic for every row.");
 const colors=["#605bdd","#119b91","#e19438","#aa68c8","#d8668f","#3684d5"];
 let createdSubjects=0,createdTopics=0,duplicates=0;
 const subjectIds=new Set<string>();
 for(const row of rows){
  const code=norm(row.subjectCode),name=norm(row.subject);
  let subject=state.subjects.find((x:any)=>x.examId===examId&&(norm(x.name)===name||(code&&norm(x.code)===code)));
  if(!subject){subject={id:uid(),examId,name:row.subject.trim(),code:row.subjectCode||"",color:colors[state.subjects.length%colors.length],priority:2,difficulty:2};state.subjects.push(subject);createdSubjects++}
  subjectIds.add(subject.id);
  const existingUnit=state.topics.find((t:any)=>t.subjectId===subject.id&&unitIdentity(t.unit)===unitIdentity(row.unit))?.unit||row.unit;
  const match=state.topics.find((t:any)=>t.subjectId===subject.id&&unitIdentity(t.unit)===unitIdentity(row.unit)&&topicKey(t.title)===topicKey(row.title));
  if(match){duplicates++;if(fileId&&!match.syllabusFileId)match.syllabusFileId=fileId;continue}
  state.topics.push({id:uid(),subjectId:subject.id,unit:existingUnit,title:row.title,subtopics:row.subtopics||[],minutes:Math.max(5,Number(row.minutes)||45),difficulty:row.difficulty||2,done:false,covered:"unknown",fileId,syllabusFileId:fileId,pages:row.pages||"",summary:row.summary||""});
  createdTopics++;
 }
 if(fileId){const file=state.files.find((f:any)=>f.id===fileId);if(file){file.examId=examId;file.subjectIds=[...new Set([...(file.subjectIds||[]),...subjectIds])];file.subjectId=subjectIds.size===1?[...subjectIds][0]:"";file.kind="examSyllabus";file.analyzed=true}}
 return {createdSubjects,createdTopics,duplicates,subjectIds:[...subjectIds]};
}
