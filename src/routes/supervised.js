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
 const row={participant_id:id,session_id:'W10',assessment_id:f.id,instrument_version:f.version,measurement_stage:'W10_supervised_retest',administration:'teacher_supervised',attempt_id:'supervised-1',operation_id:operation,complete:true,responses,scores:scoreForm(f,responses),elapsed_seconds:Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=7200?Math.round(elapsed):null,saved_at:new Date().toISOString()};
 await save(key,row);return {complete:true,saved_at:row.saved_at};
}));
async function rows(prefix){const keys=await storage.listObjects(prefix),out=[];for(let i=0;i<keys.length;i+=8){const batch=await Promise.all(keys.slice(i,i+8).map(k=>read(k.key)));if(batch.some(x=>x==null))throw fail('记录读取不完整',503);out.push(...batch)}return out.sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at)))}
router.get('/supervised/interview/:id',wrap(async req=>{const id=idOf(req),review='participants/'+id+'/sessions/W10/design-review-v1';const bank=await read(review+'/bank-v2.json')||await read(review+'/bank.json'),answers=await rows(review+'/answers/');return {id,bank,answers:Object.fromEntries(answers.map(a=>[a.record_id,a])),rewrites:await rows(review+'/rewrites/'),notes:await rows(root(id)+'/interview/')}}));
router.post('/supervised/interview/:id',guard,wrap(async req=>{const id=idOf(req),notes=req.body?.notes;if(!notes||typeof notes!=='object'||Array.isArray(notes))throw fail('访谈格式无效');const clean={};for(const k of ['difficulty','help_source','evaluation','processing','non_use','other'])clean[k]=String(notes[k]||'').trim().slice(0,3000);if(!Object.values(clean).some(Boolean))throw fail('请填写实际访谈记录');return save(root(id)+'/interview/'+randomUUID()+'.json',{participant_id:id,session_id:'W10',source:'teacher_interview_summary',notes:clean,saved_at:new Date().toISOString()})}));
router.get('/supervised/export/:id',wrap(async req=>{const id=idOf(req);return {id,stage:'W10_supervised_retest',original_assessments:await workshop.rows({id},'assessment'),supervised:await Promise.all(FORMS.map(f=>read(answerKey(id,f)))),interviews:await rows(root(id)+'/interview/'),review_bank:await read('participants/'+id+'/sessions/W10/design-review-v1/bank-v2.json')||await read('participants/'+id+'/sessions/W10/design-review-v1/bank.json'),review_answers:await rows('participants/'+id+'/sessions/W10/design-review-v1/answers/'),prompt_revisions:await rows('participants/'+id+'/sessions/W10/design-review-v1/rewrites/')}}));
export default router;
