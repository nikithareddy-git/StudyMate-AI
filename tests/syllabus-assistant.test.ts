import test from "node:test";
import assert from "node:assert/strict";
import {buildSyllabusPrompt,getSyllabusScope,validateScope,readSyllabusResult,SOURCE_ONLY_INSTRUCTION} from "../app/syllabus-assistant";
test("semester scope is specific by default and requires explicit selection or request",()=>{
 assert.ok(validateScope({}));
 assert.ok(validateScope({year:"2"}));
 assert.equal(validateScope({year:"2",semester:"2"}),"");
 assert.equal(validateScope({scopeRequest:"Extract only JNTUH AIML 2-2"}),"");
 assert.equal(validateScope({scopeMode:"all"}),"");
 assert.deepEqual(getSyllabusScope({scopeMode:"all",year:"2",semester:"2",scopeRequest:"only 2-2"}),{mode:"all",year:"",semester:"",academicContext:"",request:""});
});
test("prompt includes selected 2-2 criteria and document, prohibits inferred material",()=>{
 const prompt=buildSyllabusPrompt({year:"2",semester:"2",academicContext:"JNTUH R25 AIML",scopeRequest:"Only unit topics"},"TEST SOURCE");
 assert.match(prompt,/"year":"2","semester":"2"/);
 assert.match(prompt,/JNTUH R25 AIML/);
 assert.match(prompt,/TEST SOURCE/);
 assert.match(prompt,/Do not silently substitute/);
 assert.match(SOURCE_ONLY_INSTRUCTION,/Never use external knowledge/);
});
test("source-only questions do not create import rows",()=>{
 const prompt=buildSyllabusPrompt({},"document content","question","Which semesters are listed?");
 assert.match(prompt,/Which semesters are listed\?/);
 assert.match(prompt,/Do not output import rows/);
});
test("ambiguous, missing and incomplete source sections cannot generate imports",()=>{
 for(const status of ["needs_clarification","not_found","incomplete"]){
  const r=readSyllabusResult({status,message:"Choose a branch",topics:[{subject:"Wrong subject",unit:"Unit 1",title:"Wrong topic"}]});
  assert.equal(r.rows.length,0);assert.equal(r.message,"Choose a branch");
 }
 assert.throws(()=>readSyllabusResult({topics:[]}),/verified section/);
 assert.throws(()=>readSyllabusResult({status:"ok",topics:[{subject:"A",title:"B"}]}),/source section/);
});
test("a confirmed section retains source references, separate subjects and units",()=>{
 const result=readSyllabusResult({status:"ok",sourceSection:"II Year II Semester, AI & ML, p. 42",message:"Matched 2-2",topics:[{subject:"Example A",unit:"Unit 1",title:"Topic 1",pages:"42"},{subject:"Example B",unit:"Unit 1",title:"Topic 2",pages:"43"}]},"document-1");
 assert.equal(result.rows.length,2);assert.equal(result.rows[0].fileId,"document-1");assert.equal(result.rows[0].pages,"42");
 assert.match(result.sourceSection,/II Year II Semester/);
});
test("JNTU grouped units recover every source item and expand grouped subtopics",()=>{
 const result=readSyllabusResult({status:"ok",sourceSection:"II Year II Semester",units:[{subject:"Example course",subjectCode:"CS401PC",unit:"UNIT - I",sourceText:"Arrays, Linked lists, Stacks, Queues; Sorting: insertion, selection, merge",pages:"10",topics:[{title:"Arrays"},{title:"Linked lists"},{title:"Stacks",subtopics:["Stacks","Queues"]},{title:"Sorting",subtopics:["insertion","selection"]}]}]});
 const titles=result.rows.map(r=>r.title.toLowerCase());
 for(const name of ["arrays","linked lists","stacks","queues","insertion","selection","merge"])assert.ok(titles.some(t=>t.includes(name)),name);
 assert.ok(result.rows.length>=7);
});
test("incomplete unit transcript cannot be presented as exhaustive",()=>{
 assert.throws(()=>readSyllabusResult({status:"ok",sourceSection:"2-2",units:[{subject:"Course",unit:"Unit I",topics:["Introduction"]}]}),/source text/);
});
