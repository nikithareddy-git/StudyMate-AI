import {unitIdentity} from "./exam-syllabus";
export const sameUnit=(a:any,b:any)=>!!a&&!!b&&unitIdentity(a)===unitIdentity(b);
export const unitsFor=(topics:any[],subjectId:string)=>[...new Map(topics.filter(t=>t.subjectId===subjectId).map(t=>[unitIdentity(t.unit),t.unit])).values()];
export function recordUnit(record:any,topics:any[]){return record.unit||topics.find(t=>t.id===record.topicId)?.unit||""}
export function chapterMaterials(files:any[],topics:any[],subjectId:string,unit:string){
 const mapped=new Set(topics.filter(t=>t.subjectId===subjectId&&sameUnit(t.unit,unit)&&t.fileId&&t.fileId!==t.syllabusFileId).map(t=>t.fileId));
 return files.filter(f=>!["examSyllabus","subjectSyllabus","chatAttachment","paperFormat","noteImage"].includes(f.kind)&&(mapped.has(f.id)||(f.subjectId===subjectId&&sameUnit(recordUnit(f,topics),unit))||f.unitLinks?.some((l:any)=>l.subjectId===subjectId&&sameUnit(l.unit,unit))));
}
export function scopedTopics(topics:any[],subjectId:string,unit="",topicId=""){return topics.filter(t=>(!subjectId||t.subjectId===subjectId)&&(!unit||sameUnit(t.unit,unit))&&(!topicId||t.id===topicId))}
const escape=(v:any)=>String(v??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]!));
function inline(s:string){return escape(s).replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\*\*(.+?)\*\*|__(.+?)__/g,(_,a,b)=>"<strong>"+(a||b)+"</strong>").replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,!?;:]|$)/g,"$1<em>$2</em>")}
export function markdownHtml(value:any){
 const lines=String(value??"").replace(/\r/g,"").split("\n");let out="",list="",code=false,codeLines:string[]=[];
 const end=()=>{if(list){out+="</"+list+">";list=""}};
 for(let i=0;i<lines.length;i++){const line=lines[i];if(/^\s*```/.test(line)){end();if(code){out+="<pre><code>"+escape(codeLines.join("\n"))+"</code></pre>";codeLines=[]}code=!code;continue}if(code){codeLines.push(line);continue}
 const cells=(v:string)=>v.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
 if(line.includes("|")&&i+1<lines.length&&/^\s*\|?\s*:?-{2,}/.test(lines[i+1])&&lines[i+1].includes("|")){
  end();out+="<table><thead><tr>"+cells(line).map(c=>"<th>"+inline(c)+"</th>").join("")+"</tr></thead><tbody>";i+=2;
  while(i<lines.length&&lines[i].includes("|")){out+="<tr>"+cells(lines[i]).map(c=>"<td>"+inline(c)+"</td>").join("")+"</tr>";i++}i--;out+="</tbody></table>";continue}
 const head=line.match(/^#{1,6}\s+(.+)$/);const bullet=line.match(/^\s*([-+*]|\d+[.)])\s+(.+)$/);
 if(head){end();out+="<h3>"+inline(head[1])+"</h3>"}else if(bullet){const tag=/\d/.test(bullet[1])?"ol":"ul";if(list!==tag){end();list=tag;out+="<"+tag+">"}out+="<li>"+inline(bullet[2])+"</li>"}else{end();if(line.trim())out+="<p>"+inline(line)+"</p>"}
 }end();if(code)out+="<pre><code>"+escape(codeLines.join("\n"))+"</code></pre>";return out;
}
export function normalizeQuiz(data:any,count:number){
 const questions=(Array.isArray(data?.questions)?data.questions:[]).filter((q:any)=>q&&String(q.question||"").trim()&&Array.isArray(q.options)&&q.options.length===4&&new Set(q.options.map((o:any)=>String(o).trim().toLowerCase())).size===4&&Number.isInteger(Number(q.answer))&&Number(q.answer)>=0&&Number(q.answer)<4).map((q:any)=>({...q,answer:Number(q.answer),question:String(q.question),options:q.options.map(String)}));
 if(questions.length!==count)throw new Error("AI did not return the requested number of valid questions. Try again with a shorter quiz.");
 return questions;
}
export function normalizePaper(data:any,requestedMarks?:number){
 const sections=(Array.isArray(data?.sections)?data.sections:[]).map((s:any)=>{
  const questions=(Array.isArray(s.questions)?s.questions:[]).map((q:any)=>({question:String(q.question||"").trim(),marks:Number(q.marks),answer:String(q.answer||"")}));
  const attempt=Number(s.attempt??questions.length);
  if(!questions.length||questions.some((q:any)=>!q.question||!Number.isFinite(q.marks)||q.marks<=0)||!Number.isInteger(attempt)||attempt<1||attempt>questions.length)throw new Error("The generated paper has invalid questions or section instructions.");
  if(attempt<questions.length&&questions.some((q:any)=>q.marks!==questions[0].marks))throw new Error("Optional questions must carry equal marks in this format. Try generating again.");
  const total=attempt===questions.length?questions.reduce((a:number,q:any)=>a+q.marks,0):attempt*questions[0].marks;
  return {title:String(s.title||"Section"),instructions:String(s.instructions||""),attempt,questions,total};
 });
 const totalMarks=sections.reduce((a:number,s:any)=>a+s.total,0);
 if(!sections.length||!totalMarks||(requestedMarks&&totalMarks!==requestedMarks))throw new Error("The paper's section marks don't match the requested total. Please retry or refine the pattern.");
 return {title:String(data.title||"Practice question paper"),instructions:String(data.instructions||""),sections,totalMarks,duration:Math.max(5,Number(data.duration)||60)};
}
