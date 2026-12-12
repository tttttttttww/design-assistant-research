import assert from 'node:assert/strict';
import {validV2,question,validAnswers,skipActions,usageQuestion,actionQuestion,overallQuestion} from '../public/js/design-review-model.js';
assert.equal(usageQuestion.options.length,10);assert.equal(actionQuestion.options.length,12);assert.equal(overallQuestion.options.length,12);
for(let i=0;i<10;i++){assert.equal(validV2({usage:i}),skipActions(i));assert.equal(validV2({usage:i,actions:[0,3,8]}),!skipActions(i));}
assert.ok(validV2({usage:4,actions:[10]}));assert.ok(validV2({usage:7,actions:[0]}));assert.ok(!validV2({usage:0,actions:[0,10]}));assert.ok(!validV2({usage:0,actions:[0,0]}));assert.ok(!validV2({usage:0,actions:[12]}));assert.ok(!validV2({usage:0,actions:[]}));assert.ok(!validV2({usage:8,actions:[11]}));assert.ok(validV2({non_use:[0,1,2]},true));assert.ok(!validV2({non_use:[0,9]},true));assert.ok(validV2({non_use:[10]},true));assert.ok(!validV2({non_use:[]},true));assert.ok(validAnswers({read:2}));assert.equal(question('read',{}).options[2],'没有看');assert.equal(question('usage',{}).options[4],'准备尝试，但还没有做');
console.log('W10 V2 full review model checks passed');

import XLSX from 'xlsx';
import {parseRecallWorkbook,matchRecallReference} from '../src/utils/recallWorkbook.js';
const workbook=XLSX.utils.book_new(),headers=['学生编号','课次（原始/归档）','原始时间','学生提问原文','AI回复原文','实际AI条件','记录状态','图片附件'];
XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([headers,['S02','W3',46293,'怎样固定纸板？','可以尝试夹子。'],['S02','W3',46294,'怎样固定纸板？','可以尝试夹子。'],['S02','W3',46294,'！','无关回复'],['S02','W1',46293,'早期任务','早期回复'],['S02','W5',46293,'未答问题','']]),'实验组B');
XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([headers,['S01','W6',46300,'设计如何改进？','可尝试增加支撑。','free','完整问答'],['S01','W6',46300,'未答问题','','free','未见AI回复']]),'对照组A');
const buffer=XLSX.write(workbook,{type:'buffer',bookType:'xlsx'});
const reference=parseRecallWorkbook(buffer,x=>Boolean(x.reply&&/[\p{L}\p{N}]/u.test(x.prompt)));
assert.equal(reference.raw,7);assert.equal(reference.eligible,3);assert.equal(reference.outside,1);assert.equal(reference.excluded,3);assert.equal(Object.keys(reference.byStudent).length,30);
assert.equal(reference.byStudent.S02.length,2);assert.equal(reference.byStudent.S01.length,1);assert.equal(reference.byStudent.S30.length,0);
const items=[{...reference.byStudent.S02[0],record_id:'existing-answer-id',source:'platform'},{record_id:'extra',source_session_id:'W3',prompt:'其他有效问题',reply:'其他回复'}];
const result=matchRecallReference(items,reference.byStudent.S02);
assert.equal(result.reference_count,2);assert.equal(result.reference_matched,1);assert.equal(result.reference_added,1);assert.equal(result.reference_uncovered,0);assert.equal(result.cloud_extra,1);assert.equal(items[0].record_id,'existing-answer-id');assert.equal(items.length,3);
const again=matchRecallReference(items,reference.byStudent.S02);assert.equal(again.reference_added,0);assert.equal(again.reference_matched,2);assert.equal(items.length,3);
console.log('Excel recall reconciliation tests passed');


import {selectRequiredRecall} from '../src/utils/recallWorkbook.js';
const baseline=reference.byStudent.S02;
const oldAnswered={...baseline[0],record_id:'answered-platform',source:'platform'};
const pendingCloud={record_id:'pending-cloud',source_session_id:'W3',prompt:'云端另一个问题',reply:'待核实回复',source:'platform'};
const selected=selectRequiredRecall([oldAnswered,pendingCloud],baseline,{'answered-platform':{answers:{usage:0,actions:[1]}}});
assert.equal(selected.items.length,2);assert.equal(selected.items[0].record_id,'answered-platform');assert.equal(selected.items[1].record_id,baseline[1].record_id);
assert.equal(selected.extras.length,1);assert.equal(selected.extras[0].record_id,'pending-cloud');assert.equal(selected.reference_uncovered,0);
const reconstructed=selectRequiredRecall([],baseline,{});assert.equal(reconstructed.items.length,2);assert.equal(reconstructed.reference_added,2);
const zero=selectRequiredRecall([pendingCloud],[],{});assert.equal(zero.items.length,0);assert.equal(zero.extras.length,1);
const twoSameText=selectRequiredRecall([baseline[0],baseline[1],oldAnswered],baseline,{'answered-platform':{answers:{usage:0,actions:[1]}}});
assert.equal(twoSameText.items.length,2);assert.equal(new Set(twoSameText.items.map(x=>x.record_id)).size,2);
assert.ok(twoSameText.items.some(x=>x.record_id===baseline[1].record_id));
const refreshed=selectRequiredRecall([...selected.items,...selected.extras],baseline,{'answered-platform':{answers:{usage:0,actions:[1]}}});
assert.equal(refreshed.items[0].record_id,'answered-platform');assert.equal(refreshed.extras.length,1);
console.log('V6 required workbook scope and pending archive tests passed');
