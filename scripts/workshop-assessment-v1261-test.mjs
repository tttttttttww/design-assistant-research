import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'assessment1261-'));process.env.NODE_ENV='test';process.env.USE_LOCAL_STORAGE='1';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='assessment-isolation';
const {FORMS,publicForm,formPages,scoreForm,assessmentComplete}=await import('../src/config/workshopAssessment.js');
const {QUESTIONNAIRE_ITEMS}=await import('../src/config/researchConfig.js');
const {getAssessments,saveAssessment,assessmentExport,assessmentCsv}=await import('../src/services/workshopAssessmentService.js');
const w=await import('../src/services/workshopService.js');
try{
 const [k,s]=FORMS;assert.equal(k.items.length,12);assert.equal(s.items.length,35);assert.deepEqual(s.items.slice(7,21).map(x=>x.text),QUESTIONNAIRE_ITEMS.map(x=>x.text));assert.deepEqual(s.items.map(x=>x.source_no),Array.from({length:35},(_,i)=>i+10));assert.equal(formPages(k).length,4);assert.equal(formPages(s).length,8);assert.ok(!JSON.stringify(publicForm(k)).includes('"answer"'));
 const kr=Object.fromEntries(k.items.map(i=>[i.id,i.answer])),sr=Object.fromEntries(s.items.map(i=>[i.id,i.options[0].value]));assert.equal(scoreForm(k,kr).total,12);assert.equal(scoreForm(s,sr).dimension_sums.benefit,7);assert.equal(scoreForm(s,sr).dimensions.executive_frequency,0);assert.equal(scoreForm(s,sr).total,undefined);
 const ctx={id:'S01'},body=(f,responses,submit)=>({assessment_id:f.id,instrument_version:f.version,operation_id:randomUUID(),responses,submit,client_updated_ms:Date.now(),timing:{page_visits:[{page:1,active_ms:1000}],item_timing:{[f.items[0].id]:{change_count:1}}}});
 await assert.rejects(()=>saveAssessment(ctx,body(k,{},true)),/未作答/);const draft=body(k,{K01:'B'},false);await saveAssessment(ctx,draft);assert.equal((await getAssessments(ctx)).forms[0].saved.responses.K01,'B');const sub=body(k,kr,true);const a=await saveAssessment(ctx,sub);assert.deepEqual(await saveAssessment(ctx,sub),a);assert.equal((await w.check(ctx,await w.control())).assessment,false);await saveAssessment(ctx,body(s,sr,true));assert.equal(assessmentComplete(await w.rows(ctx,'assessment')),true);assert.equal((await w.check(ctx,await w.control())).assessment,true);
 const test=await w.createTest('S01');await saveAssessment(test,body(k,kr,true));assert.equal((await assessmentExport('S01')).length,2);const test2=await w.resetTest(test);assert.equal((await getAssessments(test2)).forms[0].saved,null);assert.equal((await getAssessments(ctx)).forms[0].saved.complete,true);
 await Promise.all(w.IDS.slice(1).map(id=>saveAssessment({id},body(k,kr,true))));const rows=await assessmentExport();assert.equal(rows.length,31);const csv=assessmentCsv(rows);assert.ok(csv.includes('benefit_mean')&&csv.includes('instrumental_frequency_mean')&&csv.includes('K12')&&csv.includes('F14')&&csv.includes('W9_pre_activity_interim'));assert.equal(rows.filter(r=>r.assessment_id==='knowledge').length,30);
 console.log('V12.6.1 ASSESSMENT PASS: 47 items, legacy 14 exact, independent draft/submit/retry, scores, test isolation, 30-student parallel local save, CSV.');
}finally{await rm(dir,{recursive:true,force:true});}
