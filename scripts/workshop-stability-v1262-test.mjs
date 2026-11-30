import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'workshop1262-'));process.env.NODE_ENV='test';process.env.USE_LOCAL_STORAGE='1';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='stability1262';
const {storageService:s}=await import('../src/services/storageService.js');
const {exportIds,readChatExport,chatCsv}=await import('../src/services/workshopExportService.js');
const {assessmentExport,saveAssessment,assessmentCsv}=await import('../src/services/workshopAssessmentService.js');
const {FORMS}=await import('../src/config/workshopAssessment.js');
const w=await import('../src/services/workshopService.js');
try{
 const batches=Array.from({length:6},(_,i)=>exportIds('',i*5));assert.deepEqual(batches.flat(),w.IDS);assert.deepEqual(exportIds('S13'),['S13']);for(const v of [-1,1,30,'5x','',[],{}])assert.throws(()=>exportIds('',v));assert.throws(()=>exportIds('S01',0));assert.throws(()=>exportIds('S99'));
 await Promise.all(w.IDS.map(async id=>{await s.putObject(`participants/${id}/sessions/W9/chat/messages/00001.json`,JSON.stringify({participant_id:id,course_session_id:'W9',role:'user',message_index:1,content:'实际内容\n第二行，含"引号"'}));const k=FORMS[0];await saveAssessment({id},{assessment_id:k.id,instrument_version:k.version,operation_id:randomUUID(),responses:Object.fromEntries(k.items.map(x=>[x.id,x.answer])),submit:true});}));
 for(let i=0;i<6;i++){const d=await readChatExport('W9','',i*5);assert.equal(d.errors.length,0);assert.deepEqual(d.messages.map(x=>x.participant_id),batches[i]);assert.deepEqual((await assessmentExport('',i*5)).map(x=>x.participant_id),batches[i]);assert.ok(chatCsv(d.messages).includes('第二行'));assert.ok(assessmentCsv(await assessmentExport('',i*5)).includes('knowledge_total'));}
 const empty=await readChatExport('W7','',10);assert.equal(empty.indexed_objects,0);assert.equal(empty.errors.length,0);assert.equal(chatCsv([]).split('\r\n').length,1);
 await s.putObject('participants/S12/sessions/W9/chat/messages/00002.json','BROKEN');const failed=await readChatExport('W9','',10);assert.equal(failed.errors.length,1);assert.equal(failed.errors[0].id,'S12');assert.equal(failed.indexed_objects,6);assert.equal((await readChatExport('W9','',5)).errors.length,0);
 const t=await w.createTest('S01');await saveAssessment(t,{assessment_id:FORMS[0].id,instrument_version:FORMS[0].version,operation_id:randomUUID(),responses:{K01:'A'},submit:false});assert.equal((await assessmentExport('',0)).length,5);
 const ws=await readFile(new URL('../public/js/workshop.js',import.meta.url),'utf8');assert.ok(ws.includes("fileStore('deleteIfOp',key,item.operation_id)"));assert.ok(ws.includes('activeAssessmentReconnect'));assert.ok(ws.includes('pendingSubmit'));const routes=await readFile(new URL('../src/routes/workshop.js',import.meta.url),'utf8');assert.ok(routes.includes('X-Storage-Namespace')&&routes.includes('allow_empty')&&routes.includes('batch_start'));
 console.log('V12.6.2 STABILITY SERVICE PASS: six disjoint 5-person batches, 30 real local stored messages/assessments, empty/corrupt read distinction, scoped error, isolated test excluded. Browser interaction covered by separate test.');
}finally{await rm(dir,{recursive:true,force:true});}
