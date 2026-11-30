import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=await mkdtemp(join(tmpdir(),'workshop-v1260-'));
process.env.USE_LOCAL_STORAGE='1';process.env.NODE_ENV='test';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='isolated-workshop-test';
const {storageService:s}=await import('../src/services/storageService.js');
const w=await import('../src/services/workshopService.js');
const {readChatExport,chatCsv}=await import('../src/services/workshopExportService.js');
const test=(await w.createTest('S01')),ctx={id:'S01'},ctx2={id:'S02'};
const write=(key,o)=>s.putObject(key,JSON.stringify(o));
const image=(id,sid,k,file_name)=>({file_name,file_path:`uploads/${id}/${sid}/${k}/${file_name}`,uploaded_at:'2026-11-23T01:00:00Z',version_no:2,kind:'revision'});
const a=image('S01','W8','l08_design_versions','design-a.png'),b=image('S01','W8','l08_showcase_photo','work-b.png');
try{
 assert.equal(s.describe().root_prefix,'runs/isolated-workshop-test/course-v11-enhanced');
 // 30-student assignment balance and no self/duplicates, including small attendance sizes.
 for(let n=4;n<=30;n++){const roster=w.IDS.slice(0,n),works=[...new Set(roster.map(x=>w.workId(x,roster)))],counts=Object.fromEntries(works.map(x=>[x,0]));for(const id of roster){const result=w.assignments(id,roster);assert.equal(result.length,Math.min(3,works.length-1));assert.equal(new Set(result).size,result.length);assert.ok(result.every(x=>!w.sameWork(id,x,roster)));for(const to of result)counts[to]++;}assert.ok(Math.max(...Object.values(counts))-Math.min(...Object.values(counts))<=1);}
 await write('participants/S01/sessions/W8/record.json',{artifacts:{l08_design_versions:a,l08_showcase_photo:b},text_fields:{l08_dt_empathize:'真实历史需求'}});
 const original=await s.getObject('participants/S01/sessions/W8/record.json');
 const h=await w.history('S01');assert.equal(h.candidates.design[0].ref,a.file_path);assert.equal(h.candidates.work[0].ref,b.file_path);assert.equal(h.oldSteps.empathize,'真实历史需求');assert.equal((await w.history('S03')).candidates.design.length,0);
 const draft=await w.savePortfolio(ctx,randomUUID(),{title:'我的绘画装置',steps:{empathize:'握笔困难'},design_ref:a.file_path,work_ref:b.file_path});assert.equal(draft.complete,false);assert.equal((await w.check(ctx,await w.control())).portfolio,false);
 const steps=Object.fromEntries(w.STEPS.map(k=>[k,'真实设计记录 '+k]));const op=randomUUID();
 const complete=await w.savePortfolio(ctx,op,{title:'绘画装置',steps,design_ref:a.file_path,work_ref:b.file_path});assert.equal(complete.complete,true);
 assert.deepEqual(await w.savePortfolio(ctx,op,{title:'重复请求',steps,design_ref:a.file_path,work_ref:b.file_path}),complete);assert.equal((await w.rows(ctx,'portfolio')).length,2);
 // Save an independent task before portfolio; no global progress gate.
 const id=w.assignments('S02',w.IDS)[0];await w.save(ctx2,'review',randomUUID(),{to:id,suggestion:'增加固定点',source:'peer'});assert.equal((await w.reviewList(ctx2)).length,1);assert.equal((await w.check(ctx2,await w.control())).portfolio,false);
 // A newly submitted image is append-only; repeating the exact request cannot add a new version.
 const imageOp=randomUUID();const newRef=`uploads/S01/W9/workshop_work/${imageOp}.png`;
 await s.putObject(newRef,Buffer.from('isolated image fixture'));
 const first=await w.save(ctx,'images/work',imageOp,{ref:newRef,url:'/test-image',kind:'work',change_note:'增加固定点'});assert.deepEqual(await w.save(ctx,'images/work',imageOp,{ref:'wrong'}),first);
 await w.save(ctx,'images/work',randomUUID(),{ref:'second',kind:'work'});assert.deepEqual((await w.images(ctx,'work')).map(x=>x.display_version),[1,2]);
 // Formal records remain identical when the same student is tested and the test is reset.
 const formalBefore=JSON.stringify(await w.rows(ctx,'portfolio'));
 await w.save(test,'portfolio',randomUUID(),{title:'教师测试',complete:true});await w.save(test,'review',randomUUID(),{to:'S02',suggestion:'仅测试',source:'peer'});await w.save(test,'vote',randomUUID(),{choices:['S02'],submitted:true});
 const nextTest=await w.resetTest(test);assert.notEqual(nextTest.token,test.token);await assert.rejects(()=>w.testContext(test.token),/已经结束/);assert.equal((await w.rows(nextTest,'portfolio')).length,0);assert.equal(JSON.stringify(await w.rows(ctx,'portfolio')),formalBefore);assert.equal(await s.getObject('participants/S01/sessions/W8/record.json'),original);
 // Published snapshots and hidden counts; no test votes in the official total.
 await w.save(ctx2,'portfolio',randomUUID(),{title:'第二份作品',steps,design:a,work:b,complete:true});
 assert.equal((await w.voteStatus(await w.control())).vote_state,'not_open');
 for(const id of w.IDS.slice(2,15))await w.save({id},'portfolio',randomUUID(),{title:id,complete:true});
 const c=await w.voteStatus(await w.control());assert.equal(c.vote_cards.length,14);assert.equal(c.submitted_count,15);assert.equal(c.vote_state,'open');await assert.rejects(()=>w.setControl({roster:w.IDS.slice(0,10)}),/已固定/);
 await w.save(ctx,'vote',randomUUID(),{choices:['S02'],submitted:true});const final=await w.setControl({vote_action:'finalize'});await assert.rejects(()=>w.setControl({vote_action:'close'}),/3分钟/);const votes=await w.officialVoteResults(final);assert.equal(votes.voters,1);assert.equal(votes.counts.S02,1);assert.equal(votes.counts.S01,0);const closed=final;
 // Historical export distinguishes genuine zero, good data, and corrupt object.
 const empty=await readChatExport('W7','S01');assert.equal(empty.messages.length,0);assert.equal(empty.errors.length,0);
 const k='participants/S01/sessions/W7/chat/messages/00001.json';await write(k,{participant_id:'S01',course_session_id:'W7',message_index:1,role:'user',content:'=1+1'});
 const good=await readChatExport('W7','S01');assert.equal(good.messages.length,1);assert.equal(good.errors.length,0);assert.ok(chatCsv(good.messages).includes("'=1+1"));
 await s.putObject('participants/S01/sessions/W7/chat/messages/00002.json','not-json');const bad=await readChatExport('W7','S01');assert.equal(bad.messages.length,1);assert.equal(bad.errors.length,1);assert.equal(bad.indexed_objects,2);
 // Simulate simultaneous saves across 30 distinct student/module paths.
 await Promise.all(w.IDS.map(id=>w.save({id},'final',randomUUID(),{partial:true,missing:['assessment']})));assert.equal((await Promise.all(w.IDS.map(id=>w.rows({id},'final')))).flat().length,30);
 // The current measurement is deliberately not implemented; no blank form silently completes.
 assert.equal((await w.check(ctx,closed)).assessment,false);
 for(const p of ['public/js/workshop.js','public/js/workshop-admin.js'])new vm.Script(await readFile(new URL('../'+p,import.meta.url),'utf8'),{filename:p});
 console.log('WORKSHOP V12.6.0 SERVICE TEST PASS: 27 balanced roster sizes, legacy image read, independent save/idempotent retry, immutable images, isolated test reset, vote exclusion, zero/error export, 30 concurrent local independent saves, browser JS syntax. No HTTP/real Blob/Coze/browser integration in this test.');
}finally{await rm(dir,{recursive:true,force:true})}
