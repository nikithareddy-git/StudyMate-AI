import test from "node:test";
import assert from "node:assert/strict";
import {parseExamOutline,normalizeSyllabusRows,mergeExamSyllabus} from "../app/exam-syllabus";
import {emptyState,generatePlan,dateKey,addDays} from "../app/planner";
test("whole-exam paste separates multiple subjects, repeated unit numbers and different exams",()=>{
 const state:any=emptyState(), exam={id:"exam1",name:"Midterm",date:addDays(dateKey(),21),revision:2};
 state.exams=[exam,{...exam,id:"exam2"}];state.subjects=[{id:"other",name:"Data Structures",examId:"exam2"}];
 const rows=parseExamOutline("Subject: Data Structures\nUnit 1: Arrays\nLinked Lists\nUnit 2: Trees\nAVL Trees\nSubject: DBMS\nUnit 1: Basics\nER Model\nSQL");
 assert.equal(rows.length,4);assert.deepEqual(rows.map(r=>r.subject),["Data Structures","Data Structures","DBMS","DBMS"]);
 state.files=[{id:"file1",name:"Full syllabus.pdf"}];const result=mergeExamSyllabus(state,"exam1",rows,"file1");
 assert.equal(result.createdSubjects,2);assert.equal(result.createdTopics,4);
 assert.equal(state.files[0].examId,"exam1");assert.equal(state.files[0].subjectIds.length,2);
 assert.equal(state.subjects.filter((s:any)=>s.examId==="exam2").length,1);
 state.topics[0].done=true; const again=mergeExamSyllabus(state,"exam1",rows,"file1");assert.equal(again.duplicates,4);assert.equal(again.createdTopics,0);assert.equal(state.topics[0].done,true);
 const plan=generatePlan(state,"exam1");assert(plan.tasks.some((t:any)=>t.subjectId===result.subjectIds[0]));assert(plan.tasks.some((t:any)=>t.subjectId===result.subjectIds[1]));assert(plan.tasks.every((t:any)=>t.date<exam.date));
});
test("rows with missing subjects need explicit review and cannot corrupt the exam",()=>{const state:any=emptyState();state.exams=[{id:"exam"}];assert.throws(()=>mergeExamSyllabus(state,"exam",parseExamOutline("Unit 1\nTopic 1")),/subject, unit and topic/);assert.equal(state.subjects.length,0)});
test("Gemini result is normalized, repeated topics in different units stay separate",()=>{const s:any=emptyState();s.exams=[{id:"e"}];const rows=normalizeSyllabusRows({topics:[{subject:"DBMS",unit:"Unit 1",title:"Query",minutes:"30"},{subject:"DBMS",unit:"Unit 2",title:"Query",minutes:60}]});const r=mergeExamSyllabus(s,"e",rows);assert.equal(r.createdSubjects,1);assert.equal(r.createdTopics,2)});
test("JNTU-style course codes and Roman unit headings, comma-separated topics, ignore references",()=>{
 const rows=parseExamOutline("CS401PC: DATA STRUCTURES\nCourse Objectives: Learn things\nUNIT - I\nArrays, Linked Lists, Stacks (push, pop), Queues\nUNIT – II\nSorting: insertion, selection, merge\nTEXT BOOKS:\nA book\nCS402PC DATABASES\nUNIT-I:\nER model; SQL");
 assert.equal(rows.length,9);
 assert.equal(rows[0].subject,"DATA STRUCTURES");
 assert.ok(rows.some(r=>r.title==="Stacks (push, pop)"));
 assert.ok(rows.some(r=>r.title==="Sorting: merge"));
 assert.equal(rows[rows.length-1].subject,"DATABASES");
 assert.ok(!rows.some(r=>r.title.includes("A book")));
});
test("reimport recognizes equivalent unit numbering and preserves completion",()=>{
 const s:any=emptyState();s.exams=[{id:"e"}];const r=normalizeSyllabusRows({topics:[{subject:"Course",unit:"Unit 1: Intro",title:"Arrays"}]});mergeExamSyllabus(s,"e",r);s.topics[0].done=true;const updated=normalizeSyllabusRows({topics:[{subject:"Course",unit:"UNIT - I",title:"Arrays"},{subject:"Course",unit:"UNIT - I",title:"Queues"}]});const merged=mergeExamSyllabus(s,"e",updated);assert.equal(merged.duplicates,1);assert.equal(s.topics.length,2);assert.equal(s.topics[0].done,true);assert.equal(s.topics[1].unit,s.topics[0].unit)
});
