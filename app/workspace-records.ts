export type DeleteKind="exam"|"subject"|"topic"|"task"|"note"|"file"|"card"|"quiz"|"chat"|"notification";
const collections:Record<DeleteKind,string>={exam:"exams",subject:"subjects",topic:"topics",task:"tasks",note:"notes",file:"files",card:"cards",quiz:"quizzes",chat:"chats",notification:"notifications"};
export function deletionInfo(s:any,kind:DeleteKind,id:string){
 const target=s[collections[kind]]?.find((x:any)=>x.id===id);
 if(!target)return null;
 const label=target.name||target.title||target.question||"this "+kind;
 if(kind==="exam"||kind==="subject"){
  const ids=new Set(kind==="exam"?s.subjects.filter((x:any)=>x.examId===id).map((x:any)=>x.id):[id]);
  const topics=s.topics.filter((x:any)=>ids.has(x.subjectId)).length,notes=s.notes.filter((x:any)=>ids.has(x.subjectId)).length;
  return {label,message:"This will delete "+(kind==="exam"?ids.size+" associated subjects, ":"")+topics+" syllabus topics, "+notes+" written notes and related study tasks, flashcards and quizzes. Uploaded documents and recorded study time will be kept."};
 }
 if(kind==="topic")return {label,message:"This will remove the syllabus topic and related study tasks. Written notes and uploaded documents will be kept."};
 if(kind==="file")return {label,message:"This permanently removes the uploaded document. Written notes and syllabus topics will be kept."};
 return {label,message:"This "+kind+" will be permanently removed from your workspace."};
}
export function deleteWorkspaceRecord(s:any,kind:DeleteKind,id:string){
 if(!deletionInfo(s,kind,id))return s;
 const subjects=new Set<string>(kind==="exam"?s.subjects.filter((x:any)=>x.examId===id).map((x:any)=>x.id):kind==="subject"?[id]:[]);
 const topics=new Set<string>(kind==="topic"?[id]:s.topics.filter((t:any)=>subjects.has(t.subjectId)).map((t:any)=>t.id));
 const tasks=new Set<string>(s.tasks.filter((t:any)=>(kind==="task"&&t.id===id)||(kind==="exam"&&t.examId===id)||subjects.has(t.subjectId)||topics.has(t.topicId)).map((t:any)=>t.id));
 s[collections[kind]]=s[collections[kind]].filter((x:any)=>x.id!==id);
 if(subjects.size){
  s.subjects=s.subjects.filter((x:any)=>!subjects.has(x.id));s.notes=s.notes.filter((x:any)=>!subjects.has(x.subjectId));
  s.cards=s.cards.filter((x:any)=>!subjects.has(x.subjectId));s.quizzes=s.quizzes.filter((x:any)=>!subjects.has(x.subjectId));
 }
 s.topics=s.topics.filter((t:any)=>!topics.has(t.id));s.tasks=s.tasks.filter((t:any)=>!tasks.has(t.id));
 for(const f of s.files){
  if(subjects.has(f.subjectId))f.subjectId="";
  if(Array.isArray(f.subjectIds))f.subjectIds=f.subjectIds.filter((x:string)=>!subjects.has(x));
  if(topics.has(f.topicId))f.topicId="";
  if(kind==="exam"&&f.examId===id){delete f.examId;if(f.kind==="examSyllabus")delete f.kind}
 }
 for(const n of [...s.notes,...s.cards,...s.quizzes,...s.sessions,...(s.timer?[s.timer]:[])]){
  if(subjects.has(n.subjectId))n.subjectId="";
  if(topics.has(n.topicId))n.topicId="";
  if(tasks.has(n.taskId))n.taskId="";
 }
 if(kind==="file")for(const t of s.topics){
  if(t.fileId===id){delete t.fileId;t.covered="unknown"}
  if(t.syllabusFileId===id)delete t.syllabusFileId;
 }
 return s;
}
