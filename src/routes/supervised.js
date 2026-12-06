import express from 'express';
import {randomUUID} from 'node:crypto';
import {requireAdmin} from '../middleware/auth.js';
import {storageService as storage} from '../services/storageService.js';
import * as workshop from '../services/workshopService.js';
import {FORMS,getForm,publicForm,canonicalAssessment,validateResponses,scoreForm} from '../config/workshopAssessment.js';
const router=express.Router(),ids=Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0'));
const root=id=>'research-supervised-v1/W10/'+id;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const read=async k=>{const v=await storage.getObject(k);return v==null?null:JSON.parse(v)};
const save=async(k,v)=>{await storage.putObject(k,JSON.stringify(v));return v};
const idOf=req=>{const id=String(req.params.id||'').toUpperCase();if(!ids.includes(id))throw fail('学生编号无效');return id};
const formOf=req=>{const f=getForm(req.params.form);if(!f)throw fail('测评类型无效');return f};
const guard=(req,res,next)=>req.get('X-Supervised-Review')==='1'?next():res.status(403).json({error:'请求校验失败'});
const wrap=fn=>async(req,res)=>{res.setHeader('Cache-Control','no-store');try{res.json(await fn(req))}catch(e){res.status(e.status||503).json({error:e.status?e.message:'读取或保存失败，请重试；原答卷未修改。'})}};
router.use('/supervised',requireAdmin);
const answerKey=(id,f)=>root(id)+'/assessment/'+f.id+'.json';
router.get('/supervised/catalog',wrap(async()=>({ids,forms:FORMS.map(publicForm)})));
router.get('/supervised/status/:id',wrap(async req=>{const id=idOf(req),rows=await workshop.rows({id},'assessment');return {id,forms:await Promise.all(FORMS.map(async f=>{const old=canonicalAssessment(rows,f).record,repeat=await read(answerKey(id,f));return {id:f.id,title:f.title,original:old?.complete===true?'complete':old?'draft':'missing',repeat:repeat?.complete===true?'complete':'pending'}}))}}));
router.get('/supervised/form/:id/:form',wrap(async req=>{const id=idOf(req),f=formOf(req);return {form:publicForm(f),complete:(await read(answerKey(id,f)))?.complete===true}}));
router.post('/supervised/form/:id/:form',guard,wrap(async req=>{
 const id=idOf(req),f=formOf(req),key=answerKey(id,f),operation=String(req.body?.operation_id||'');
 if(!/^[a-f0-9-]{36}$/i.test(operation))throw fail('提交编号无效');
 const responses=validateResponses(f,req.body?.responses,true),old=await read(key);
 if(old){if(old.operation_id===operation&&JSON.stringify(old.responses)===JSON.stringify(responses))return {complete:true,saved_at:old.saved_at};throw fail('本次监督测评已提交，不允许覆盖。',409)}
 const elapsed=Number(req.body?.elapsed_seconds);
 const row={participant_id:id,session_id:'W10',assessment_id:f.id,instrument_version:f.version,measurement_stage:'W10_supervised_retest',administration:'teacher_supervised',entry_mode:'student_self_response_supervised',attempt_id:'supervised-1',operation_id:operation,complete:true,responses,scores:scoreForm(f,responses),elapsed_seconds:Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=7200?Math.round(elapsed):null,saved_at:new Date().toISOString()};
 await save(key,row);return {complete:true,saved_at:row.saved_at};
}));
async function rows(prefix){const keys=await storage.listObjects(prefix),out=[];for(let i=0;i<keys.length;i+=8){const batch=await Promise.all(keys.slice(i,i+8).map(k=>read(k.key)));if(batch.some(x=>x==null))throw fail('记录读取不完整',503);out.push(...batch)}return out.sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at)))}
router.get('/supervised/interview/:id',wrap(async req=>{const id=idOf(req),review='participants/'+id+'/sessions/W10/design-review-v1';const bank=await read(review+'/bank-v2.json')||await read(review+'/bank.json'),answers=await rows(review+'/answers/');return {id,bank,answers:Object.fromEntries(answers.map(a=>[a.record_id,a])),rewrites:await rows(review+'/rewrites/'),notes:await rows(root(id)+'/interview/')}}));
router.post('/supervised/interview/:id',guard,wrap(async req=>{const id=idOf(req),notes=req.body?.notes;if(!notes||typeof notes!=='object'||Array.isArray(notes))throw fail('访谈格式无效');const clean={};for(const k of ['difficulty','help_source','evaluation','processing','non_use','other'])clean[k]=String(notes[k]||'').trim().slice(0,3000);if(!Object.values(clean).some(Boolean))throw fail('请填写实际访谈记录');return save(root(id)+'/interview/'+randomUUID()+'.json',{participant_id:id,session_id:'W10',source:'teacher_interview_summary',notes:clean,saved_at:new Date().toISOString()})}));
router.get('/supervised/export/:id',wrap(async req=>{const id=idOf(req);return {id,stage:'W10_supervised_retest',original_assessments:await workshop.rows({id},'assessment'),supervised:await Promise.all(FORMS.map(f=>read(answerKey(id,f)))),interviews:await rows(root(id)+'/interview/'),review_bank:await read('participants/'+id+'/sessions/W10/design-review-v1/bank-v2.json')||await read('participants/'+id+'/sessions/W10/design-review-v1/bank.json'),review_answers:await rows('participants/'+id+'/sessions/W10/design-review-v1/answers/'),prompt_revisions:await rows('participants/'+id+'/sessions/W10/design-review-v1/rewrites/')}}));

/* Teacher transcription is separate from original assessments and W10 retests. */
const preRoot=id=>'research-supervised-v1/pretest-entry-v1/'+id;
const preKey=(id,kind,form)=>preRoot(id)+'/'+kind+'/'+form+'/';
const preKinds=['historical_pretest','historical_previous_assessment','late_measurement'];
const preKind=req=>{const k=String(req.params.kind||'');if(!preKinds.includes(k))throw fail('录入类型无效');return k};
const preLatest=async(id,kind,f)=>{const all=await rows(preKey(id,kind,f.id));return all.at(-1)||null};
const cleanDate=value=>{const s=String(value||'').trim();if(!s)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw fail('请填写实际施测日期');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s||s>new Date().toISOString().slice(0,10))throw fail('实际施测日期无效');return s};
router.get('/supervised/pretest/status/:id/:kind',wrap(async req=>{const id=idOf(req),kind=preKind(req);return {id,kind,forms:await Promise.all(FORMS.map(async f=>{const record=await preLatest(id,kind,f);return {id:f.id,title:f.title,total:f.items.length,answered:record?Object.keys(record.responses).length:0,record:!!record,complete:record?.complete===true}}))}}));
router.get('/supervised/pretest/form/:id/:kind/:form',wrap(async req=>{const id=idOf(req),kind=preKind(req),f=formOf(req);return {form:publicForm(f),record:await preLatest(id,kind,f)}}));
router.post('/supervised/pretest/form/:id/:kind/:form',guard,wrap(async req=>{
 const id=idOf(req),kind=preKind(req),f=formOf(req),body=req.body||{},operation=String(body.operation_id||'');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(operation))throw fail('保存编号无效');
 const source=String(body.source_note||'').trim(),date=cleanDate(body.administered_date);
 if(!source||source.length>500)throw fail('请填写原始答卷来源或实际测评说明（不超过500字）');
 if(kind==='late_measurement'&&!date)throw fail('补测必须填写实际施测日期');
 const responses=validateResponses(f,body.responses,false);
 if(!Object.keys(responses).length)throw fail('至少录入一道有真实答案的题目');
 const complete=Object.keys(responses).length===f.items.length,key=preKey(id,kind,f.id)+operation+'.json',old=await read(key);
 if(old){if(JSON.stringify(old.responses)!==JSON.stringify(responses)||old.source_note!==source||old.administered_date!==date)throw fail('保存编号冲突，请重新打开',409);return old;}
 const prior=await preLatest(id,kind,f);
 if(String(body.previous_operation_id||'')!==String(prior?.operation_id||''))throw fail('已有更新的录入，请重新打开后核对',409);
 return save(key,{participant_id:id,assessment_id:f.id,instrument_version:f.version,measurement_stage:kind==='historical_pretest'?'historical_pretest_transcription_unverified':kind==='historical_previous_assessment'?'previous_assessment_transcription_unverified':'late_measurement_not_pretest',administration:'teacher_entry',entry_mode:'teacher_manual_entry',source_note:source,administered_date:date,complete,responses,scores:complete?scoreForm(f,responses):null,operation_id:operation,previous_operation_id:prior?.operation_id||null,saved_at:new Date().toISOString()});
}));
router.get('/supervised/pretest/export/:kind',wrap(async req=>{
 const kind=preKind(req),students=[];
 for(let i=0;i<ids.length;i+=3){const batch=await Promise.all(ids.slice(i,i+3).map(async id=>({participant_id:id,forms:Object.fromEntries(await Promise.all(FORMS.map(async f=>[f.id,await preLatest(id,kind,f)])))})));students.push(...batch)}
 return {kind,students,forms:FORMS.map(publicForm),exported_at:new Date().toISOString()};
}));

router.get('/supervised/retest-export',wrap(async()=>{const students=[];for(let i=0;i<ids.length;i+=3){students.push(...await Promise.all(ids.slice(i,i+3).map(async id=>({participant_id:id,forms:Object.fromEntries(await Promise.all(FORMS.map(async f=>[f.id,await read(answerKey(id,f))])))}))))}return {kind:'supervised_retest',students,forms:FORMS.map(publicForm),exported_at:new Date().toISOString()}}));

/* Read-only teacher answer viewer, including earlier completed attempts after reopening. */
router.get('/supervised/answer-view/:id/:form',wrap(async req=>{
 const id=idOf(req),f=formOf(req),original=await workshop.rows({id},'assessment'),canonical=canonicalAssessment(original,f).record;
 const same=(a,b)=>a===b||!!(a?.operation_id&&a.operation_id===b?.operation_id);
 const history=original.filter(x=>x.assessment_id===f.id&&x.record_type!=='reopen'&&x.responses&&typeof x.responses==='object'&&!Array.isArray(x.responses));
 const completed=history.filter(x=>x.complete===true);
 const draft=history.filter(x=>x.complete!==true);
 const latestDrafts=Object.values(draft.reduce((acc,x)=>{const key=String(x.instrument_version||'unknown')+'|'+String(x.attempt_id||'initial');const a=acc[key];if(!a||Number(x.client_updated_ms||0)>Number(a.client_updated_ms||0)||(Number(x.client_updated_ms||0)===Number(a.client_updated_ms||0)&&String(x.saved_at||'')>=String(a.saved_at||'')))acc[key]=x;return acc},{}));
 const describe=(record,source,label)=>({source,label,current:source==='original'&&same(record,canonical),version_matches:record.instrument_version===f.version,record});
 const entries=[...completed,...latestDrafts].sort((a,b)=>String(b.saved_at||'').localeCompare(String(a.saved_at||''))).map(x=>describe(x,'original',x.complete?'上次原测评 · 已提交':'上次原测评 · 草稿'));
 const repeat=await read(answerKey(id,f));if(repeat)entries.push(describe(repeat,'retest','学生本人课堂复测'));
 for(const kind of preKinds){const row=await preLatest(id,kind,f);if(row)entries.push(describe(row,kind,({historical_pretest:'教师手动录入 · 历史前测',historical_previous_assessment:'教师手动录入 · 上次测评',late_measurement:'教师手动录入 · 其他时点'})[kind]));}
 return {id,form:publicForm(f),entries,original_reopen_count:original.filter(x=>x.assessment_id===f.id&&x.record_type==='reopen').length};
}));

export default router;
