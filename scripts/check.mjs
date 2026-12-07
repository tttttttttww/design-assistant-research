import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {SESSIONS,getSessionConfig,INTERVENTION_ORIENTATION,SCHEMA_VERSION,aiVariantFor} from '../src/config/researchConfig.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
assert.equal(SCHEMA_VERSION,25,'Do not change the stored data schema or Blob paths');
const allIds=SESSIONS.map(s=>s.id);
assert.equal(new Set(allIds).size,allIds.length,'Duplicate session ids');
for(let n=1;n<=13;n++)assert.ok(getSessionConfig('W'+n),'Missing W'+n);
for(let n=6;n<=10;n++){
 const s=getSessionConfig('W'+n);
 assert.equal(s.actual_lesson,n,'Actual lesson must equal W'+n);
 assert.equal(s.archived,false,'Live lesson incorrectly archived');
 assert.equal(s.ai_mode,'condition');
 assert.deepEqual(s.task_flow?.steps?.map(x=>x.min_ai_exchanges),n===6?[10,5]:n===8?[0,0,0,0]:n===7?[0,0]:n===10?[0,0]:[4,3]);
 assert.ok(s.fields.filter(x=>x.type==='select').length>=3,'Missing observation self-check');
 if(n===8){assert.equal(s.task_flow.key,'lesson8-peer-gallery-v1');assert.ok(s.artifacts.some(a=>a.key==='l08_showcase_photo'));}
 if(n===7){assert.equal(s.task_flow.min_ai_exchanges_total,10);assert.equal(s.task_flow.steps[1].require_prototype_evidence,true);assert.ok(s.artifacts.some(a=>a.key==='l07_design_version'));}
 const names=new Set(s.fields.map(f=>f.key)),photos=new Set(s.artifacts.map(f=>f.key));
 for(const k of ['lesson_review_reference','lesson_review_use','lesson_review_next','lesson_no_history_reason','lesson_exit_note'])assert.ok(names.has(k),'Missing review field '+k);
 for(const step of s.task_flow.steps){
   for(const k of step.required_fields||[])assert.ok(names.has(k),'Missing required '+k);
   for(const k of step.required_artifacts||[])assert.ok(photos.has(k),'Missing photo '+k);
 }
 for(const pair of s.paired_artifacts||[]){
   assert.ok(photos.has(pair.overview)&&photos.has(pair.wear),'Missing overall and worn photo pair');
 }
 assert.equal(aiVariantFor({session:s,condition:'A'}),'free');
 assert.equal(aiVariantFor({session:s,condition:'B'}),'supported');
 assert.equal(INTERVENTION_ORIENTATION[s.id]?.supported?.checks?.length,1);
 assert.equal(INTERVENTION_ORIENTATION[s.id]?.supported?.cards?.length,3);
 assert.match(INTERVENTION_ORIENTATION[s.id].supported.title,/第0步/);
 assert.equal(INTERVENTION_ORIENTATION[s.id].supported.reflection_activity,false);
}
assert.equal(getSessionConfig('W10').questionnaire_after_submit,true,'Posttest belongs after actual lesson 10');
assert.equal(getSessionConfig('W11').carry_from,undefined,'New transfer project must not carry the drawing device task');
assert.equal(getSessionConfig('W12').carry_from,'W11');
assert.equal(SESSIONS.filter(s=>!s.archived&&!s.hidden_from_platform).length,12);
for(const n of [11,12]){
 const s=getSessionConfig('W'+n);
 assert.equal(s.ai_mode,'free');
 assert.equal(s.phase,'transfer');
 assert.equal(s.student_label,'辅助阅读装置设计');
 assert.equal(s.ai_use_required_once,false);
 assert.equal(s.transfer_min_ai_exchanges,7);
 assert.equal(s.condition_protocol,undefined);
 assert.equal(s.task_flow,undefined);
 assert.equal(s.require_questionnaire_before_task,undefined);
 assert.equal(s.questionnaire_after_submit,undefined);
 assert.equal(aiVariantFor({session:s,condition:'A'}),'free');
 assert.equal(aiVariantFor({session:s,condition:'B'}),'free');
 assert.deepEqual(s.artifacts.map(a=>a.key),['reading'+n+'_design']);
 assert.equal(s.artifacts[0].version_book,true);
 assert.ok(s.fields.length>=(n===11?3:2));
 assert.ok(s.brief.join('').includes('纸质书籍'));
 assert.equal(s.artifacts.some(a=>a.key.includes('prototype')),false);
 assert.equal(INTERVENTION_ORIENTATION[s.id],undefined);
}
assert.equal(getSessionConfig('W13').ai_mode,'none');
assert.equal(getSessionConfig('W13').hidden_from_platform,true);
assert.equal(getSessionConfig('W13').archived,true);
for(const n of [14,15])assert.equal(getSessionConfig('W'+n).archived,true,'Legacy sessions must remain archived');
const storage=read('src/services/storageService.js');
for(const marker of ['course-v11-enhanced','BLOB_STORE_NAME','EXPERIMENT_RUN_ID'])assert.ok(storage.includes(marker),'Storage invariant missing: '+marker);
const task=read('public/js/task.js'),service=read('src/services/researchService.js');
for(const k of ['l06_science_point','l06_prototype_versions','lessonReviewHtml','scienceDiagramCardsHtml'])assert.ok(task.includes(k),'Missing new UI '+k);
for(const k of ['getTaskPhaseExchangeCounts','paired_artifacts','lesson_review_reference'])assert.ok(service.includes(k),'Missing backend safeguard '+k);
assert.ok(existsSync(new URL('../README-CLASS.md',import.meta.url)),'Classroom setup guide missing');
assert.ok(existsSync(new URL('../public/js/lesson-wizard.js',import.meta.url)),'Student wizard script is required');
const wizard=read('public/js/lesson-wizard.js');
assert.ok(wizard.includes('lessonWizardHtml')&&wizard.includes('wizardGo'),'Student lesson steps missing');
assert.ok(task.includes('lessonWizardHtml(s,r)'),'Student page still uses old full-height task flow');
assert.ok(!task.includes('关联上一课作品')&&!task.includes('关联一条AI回复'),'Confusing record links must not appear in student UI');
assert.ok(existsSync(new URL('../scripts/v12-3-upload-ui-test.mjs',import.meta.url)),'v12.3 one-picker regression test missing');
assert.ok(existsSync(new URL('../scripts/v12-3-1-ui-test.mjs',import.meta.url)),'v12.3.1 UI regression test is missing');
console.log('V12.4 CLASSROOM BUILD CHECK OK: W6–W12, archived W13, stage AI counts, existing Blob namespace, documents present.');
