import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'redo1268-'));process.env.NODE_ENV='test';process.env.USE_LOCAL_STORAGE='1';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='redo-isolation';
const {FORMS,assessmentComplete}=await import('../src/config/workshopAssessment.js');
const {getAssessments,saveAssessment,reopenAssessment,assessmentExport,assessmentCsv}=await import('../src/services/workshopAssessmentService.js');
const w=await import('../src/services/workshopService.js');
try{
 const [k,s]=FORMS,ctx={id:'S01'},other={id:'S02'};
 const body=(f,attempt='initial',submit=true)=>({assessment_id:f.id,instrument_version:f.version,attempt_id:attempt,operation_id:randomUUID(),responses:Object.fromEntries(f.items.map(i=>[i.id,i.answer??i.options[0].value])),submit});
 const old=body(k);await saveAssessment(ctx,old);await saveAssessment(ctx,body(s));await saveAssessment(other,body(k));assert.equal(assessmentComplete(await w.rows(ctx,'assessment')),true);
 const r=await reopenAssessment(ctx,k.id,'initial');assert.equal((await getAssessments(ctx)).forms[0].saved,null);assert.equal((await getAssessments(ctx)).forms[1].saved.complete,true);assert.equal((await getAssessments(other)).forms[0].saved.complete,true);assert.equal(assessmentComplete(await w.rows(ctx,'assessment')),false);
 await assert.rejects(()=>saveAssessment(ctx,old),/重新开放/);await assert.rejects(()=>saveAssessment(ctx,body(k)),/重新开放/);await assert.rejects(()=>reopenAssessment(ctx,k.id,'initial'),/状态已改变/);
 const b=body(k,r.attempt_id);const saved=await saveAssessment(ctx,b);assert.deepEqual(await saveAssessment(ctx,b),saved);assert.equal(assessmentComplete(await w.rows(ctx,'assessment')),true);const raw=await w.rows(ctx,'assessment');assert.equal(raw.filter(x=>x.complete&&x.assessment_id===k.id).length,2);assert.equal(raw.filter(x=>x.record_type==='reopen').length,1);const exported=await assessmentExport('S01');assert.equal(exported.length,2);assert.equal(exported.find(x=>x.assessment_id===k.id).attempt_id,r.attempt_id);assert.match(assessmentCsv(exported),/reopen_count/);await assert.rejects(()=>reopenAssessment({id:'S01',test:true},k.id,r.attempt_id),/正式学生/);
 const source=await readFile(new URL('../public/js/workshop.js',import.meta.url),'utf8');assert.match(source,/重试上传<\/button>/);assert.match(source,/if\(imageMemory.has\(key\)\)void upload\(\)/);assert.match(source,/for\(const retry of imageReconnect.values\(\)\)retry\(\)/);
 const routes=await readFile(new URL('../src/routes/workshop.js',import.meta.url),'utf8');assert.match(routes,/reopen-assessment',requireAdmin/);assert.match(routes,/student-assessments',requireAdmin/);
 console.log('V12.6.8 REDO PASS: scoped reopen, original answers preserved, stale requests rejected, independent forms/students, canonical CSV, explicit admin authorization, auto-upload wiring.');
}finally{await rm(dir,{recursive:true,force:true});}
