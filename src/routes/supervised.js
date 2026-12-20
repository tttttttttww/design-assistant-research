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


/* Retrospective self-report: never write to historical pretest or retest keys.
   Same survey items and response scale; only the retrospective time anchor changes. */
const recallKey=id=>'research-supervised-v1/retrospective-pretest-v1/'+id+'/survey.json';
const recallForm=()=>{
 const form=publicForm(getForm('survey'));
 form.title='学习情况回顾';
 form.instruction='请回想参加这次设计思维工作坊初期、开始系统学习使用人工智能求助方法之前的真实情况，而不是现在的表现。没有正确或错误答案。';
 form.pages=form.pages.map(p=>({...p,instruction:p.title==='第一部分'?'请回想课程初期、尚未系统学习求助方法时，对以下说法的真实感受。':p.title==='第二部分'?'请回想当时遇到这些情况时自己的真实想法，不要按现在的想法回答。':'请回想课程初期、开始系统学习求助方法之前，在设计任务中实际做过以下事情多少次。没有发生过请选择没有；记不清时请选择记不清，不要猜测。'}));
 return form;
};
router.get('/supervised/recall/status/:id',wrap(async req=>{
 const id=idOf(req),row=await read(recallKey(id));
 return {id,complete:row?.complete===true,answered:Object.keys(row?.responses||{}).length,unknown:(row?.unknown_item_ids||[]).length,total:35,saved_at:row?.saved_at||null};
}));
router.get('/supervised/recall/form/:id',wrap(async req=>{
 const id=idOf(req),row=await read(recallKey(id));
 return {form:recallForm(),complete:row?.complete===true};
}));
router.post('/supervised/recall/form/:id',guard,wrap(async req=>{
 const id=idOf(req),f=getForm('survey'),body=req.body||{},op=String(body.operation_id||'');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(op))throw fail('提交编号无效');
 const responses=validateResponses(f,body.responses,false),unknown=body.unknown_item_ids;
 if(!Array.isArray(unknown)||new Set(unknown).size!==unknown.length||unknown.some(k=>!f.items.some(i=>i.id===k)||Object.hasOwn(responses,k))||Object.keys(responses).length+unknown.length!==f.items.length)throw fail('请逐题作答或选择记不清');
 const old=await read(recallKey(id));
 if(old){if(old.operation_id===op&&JSON.stringify(old.responses)===JSON.stringify(responses)&&JSON.stringify(old.unknown_item_ids)===JSON.stringify(unknown))return {complete:true,saved_at:old.saved_at};throw fail('回顾性问卷已提交，不允许覆盖',409)}
 const now=new Date(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now),part=k=>date.find(p=>p.type===k)?.value;
 const row={participant_id:id,assessment_id:'survey',instrument_version:f.version,measurement_stage:'retrospective_pretest_not_contemporaneous',administration:'teacher_supervised',entry_mode:'student_self_response_retrospective',reference_period:'课程初期、系统学习人工智能求助方法之前',administered_date:part('year')+'-'+part('month')+'-'+part('day'),source_note:'学生本人事后回忆，非当时真实前测；频次回忆时段与后测不同',complete:true,responses,unknown_item_ids:unknown,scores:unknown.length?null:scoreForm(f,responses),operation_id:op,saved_at:now.toISOString()};
 await save(recallKey(id),row);return {complete:true,saved_at:row.saved_at};
}));
router.get('/supervised/recall/export',wrap(async()=>{
 const students=[];for(let i=0;i<ids.length;i+=5)students.push(...await Promise.all(ids.slice(i,i+5).map(async id=>({participant_id:id,forms:{survey:await read(recallKey(id))}}))));
 return {kind:'retrospective_pretest',students,forms:[publicForm(getForm('survey'))],exported_at:new Date().toISOString()};
}));


/* One submission contains all 47 items. Legacy split records remain untouched. */
const bundleModes=['recall','retest'];
const bundleMode=req=>{const mode=String(req.params.mode||'');if(!bundleModes.includes(mode))throw fail('测评类型无效');return mode;};
const bundleKey=(id,mode)=>'research-supervised-v1/measurement-bundle-v1/'+mode+'/'+id+'.json';
const readBundle=(id,mode)=>read(bundleKey(id,mode));
// Additional teacher-authorized attempts are separate from all existing measurement keys.
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const additionalRoot=id=>'research-supervised-v1/additional-retest-v1/'+id;
const permitKey=(id,attempt)=>additionalRoot(id)+'/permits/'+attempt+'.json';
const attemptKey=(id,attempt)=>additionalRoot(id)+'/answers/'+attempt+'.json';
async function authorizedAttempt(req,id,mode){
 const attempt=req.query?.attempt;
 if(attempt===undefined)return null;
 if(mode!=='retest'||typeof attempt!=='string'||!uuidPattern.test(attempt))throw fail('重测编号无效');
 const permit=await read(permitKey(id,attempt));
 if(!permit||permit.participant_id!==id||permit.attempt_id!==attempt)throw fail('该学生未开启本次重测',404);
 return permit;
}
async function additionalAttempts(id){
 const permits=await rows(additionalRoot(id)+'/permits/');
 return Promise.all(permits.map(async p=>({permit:p,record:await read(attemptKey(id,p.attempt_id))})));
}
router.get('/supervised/retest-attempts/:id',wrap(async req=>{
 const id=idOf(req),initial=await readBundle(id,'retest'),attempts=await additionalAttempts(id);
 return {id,attempts:[...(initial?.complete?[{attempt_id:'initial',complete:true,saved_at:initial.saved_at}]:[]),...attempts.map(({permit,record})=>({attempt_id:permit.attempt_id,opened_at:permit.saved_at,complete:record?.complete===true,saved_at:record?.saved_at||null}))]};
}));
router.post('/supervised/retest-attempts/:id',guard,wrap(async req=>{
 const id=idOf(req),attempt=String(req.body?.operation_id||'');
 if(!uuidPattern.test(attempt))throw fail('重测编号无效');
 const key=permitKey(id,attempt),old=await read(key);
 if(old)return old;
 const existing=await additionalAttempts(id),pending=existing.find(a=>!a.record?.complete);
 if(pending)return pending.permit;
 return save(key,{participant_id:id,attempt_id:attempt,saved_at:new Date().toISOString()});
}));
router.get('/supervised/retest-attempt-export/:id',wrap(async req=>{
 const id=idOf(req),initial=await readBundle(id,'retest'),attempts=await additionalAttempts(id),requested=req.query?.attempt;
 const records=[...(initial?.complete?[{attempt_id:'initial',record:initial}]:[]),...attempts.filter(a=>a.record?.complete).map(a=>({attempt_id:a.permit.attempt_id,record:a.record}))];
 const chosen=requested===undefined?records:records.filter(a=>a.attempt_id===requested);
 if(!chosen.length)throw fail('尚无完整重测答卷',404);
 return {kind:'supervised_retest',students:chosen.map(a=>({participant_id:id,forms:a.record.forms})),forms:FORMS.map(publicForm),exported_at:new Date().toISOString()};
}));
const COMPACT_BUNDLE_VERSION='compact-47-v1-20261207';
const COMPACT_KNOWLEDGE_LABELS=[["请人工智能介绍常见的画笔固定方法，再选一种修改。","观察晃动的位置和情况，再根据发现的问题决定怎样求助。","把作品图片发给人工智能，请它推荐新的固定结构。"],["请人工智能解释支架稳定的原理，并介绍几种参考结构。","请人工智能根据现有材料选出最稳定的结构，再照其方案制作。","请人工智能生成完整方案，再修改其中部分结构。"],["请人工智能推荐较轻的材料，优先采用新建议。","先用金属夹完成制作，再根据使用效果决定是否更换。","比较加上金属夹后的总重量和固定效果，再决定是否采用。"],["根据自己装置的结构确定固定点位置，尝试修改并检查效果。","继续请人工智能介绍其他固定方法，收集更多建议后再决定。","参照人工智能的示例，在对应位置增加固定点，完成这部分制作。"],["怎样让手工制作中的材料连接更牢固？","除了胶带和双面胶，还有哪些常见的材料连接方法？","硬纸板和塑料片连接处容易脱落，试过胶带和双面胶，还有什么适合这两种材料的方法？"],["先请人工智能确认调整方案，再动手。","根据已有知识完成调整，遇到新困难再求助。","请人工智能提供其他调整方案，比较后再选择。"],["结合自己的材料条件，重新比较两种结构的适用性。","采用人工智能推荐的第一种结构，同时加强材料连接。","请人工智能再次推荐，根据新的推荐选择方案。"],["继续增加固定点，直到画笔不再转动。","请人工智能提供另一种固定方案，重新制作。","检查转动原因，结合实际情况调整之前的建议。"],["按之前的设计继续调整，希望通过更多尝试找到解决方法。","向人工智能说明失败情况和已尝试的方法，请它分析原因。","请人工智能提供能达到承重要求的完整纸桥设计，作为新制作方案。"],["请人工智能根据自己的设计生成一张规范的完整设计图。","请人工智能展示完整参考图，尽量按参考图的画法修改。","请人工智能说明怎样标注材料连接位置，并提供局部示例。"],["结合实际试用情况，比较两种佩戴位置的使用效果。","告诉人工智能同伴的反馈，请它决定最终佩戴位置。","优先保留原佩戴位置，因为同伴已经实际试用。"],["请人工智能推荐另一种连接方法，暂不考虑原建议。","理解原建议的连接原理，结合现有材料调整并检查效果。","选与推荐材料最相似的材料，按原步骤完成制作。"]];
function compactBundleForm(form){
 const k=form.items.slice(0,12),surveyPages=form.pages.filter(p=>p.ids.some(id=>!k.some(q=>q.id===id)));
 const first=form.pages.find(p=>p.ids.includes(k[0].id)),pages=[];
 for(let i=0;i<k.length;i+=4)pages.push({...first,ids:k.slice(i,i+4).map(q=>q.id)});
 // Keep the original three survey constructs and their instructions separate.
 const groups=[];
 for(const p of surveyPages){const last=groups.at(-1);if(last&&last.instruction===p.instruction&&last.title===p.title)last.ids.push(...p.ids);else groups.push({...p,ids:[...p.ids]});}
 for(const group of groups)for(let i=0;i<group.ids.length;i+=7)pages.push({...group,ids:group.ids.slice(i,i+7)});
 const items=form.items.map((q,i)=>i<12?{...q,options:q.options.map((o,j)=>({...o,label:COMPACT_KNOWLEDGE_LABELS[i][j]}))}:q);
 return {...form,items,pages,presentation_version:COMPACT_BUNDLE_VERSION};
}
const bundleForm=mode=>{
 const recall=mode==='recall';
 const k=publicForm(getForm('knowledge')),s=recall?recallForm():publicForm(getForm('survey'));
 const kp=k.pages.map(p=>({...p,title:'第一部分 · 情境判断（12题）',instruction:recall?'请回想课程初期、尚未系统学习求助方法时，遇到这样的情况你当时可能会选择怎样的做法。不是现在的知识水平测验；记不清可选择记不清。':'请根据每道题提供的信息，选择最合适的做法。每道题只有一个最佳选项，请独立完成。'}));
 const sp=s.pages.map(p=>({...p,title:'第二部分 · 学习情况调查（35题）'}));
 return {title:recall?'学习情况回顾':'学生本人补测',items:[...k.items,...s.items],pages:[...kp,...sp]};
};
router.get('/supervised/bundle/:mode/:id',wrap(async req=>{
 const id=idOf(req),mode=bundleMode(req),permit=await authorizedAttempt(req,id,mode),row=permit?await read(attemptKey(id,permit.attempt_id)):await readBundle(id,mode);
 const legacy=mode==='recall'?Boolean(await read(recallKey(id))):(await Promise.all(FORMS.map(f=>read(answerKey(id,f))))).some(Boolean);
 const form=bundleForm(mode);return {id,mode,form:req.query?.display===COMPACT_BUNDLE_VERSION?compactBundleForm(form):{...form,presentation_version:'original-47'},complete:row?.complete===true,answered:row?.complete?47:0,legacy,saved_at:row?.saved_at||null};
}));
router.post('/supervised/bundle/:mode/:id',guard,wrap(async req=>{
 const id=idOf(req),mode=bundleMode(req),recall=mode==='recall',body=req.body||{},op=String(body.operation_id||'');
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(op))throw fail('提交编号无效');
 const presentation_version=body.presentation_version===COMPACT_BUNDLE_VERSION?COMPACT_BUNDLE_VERSION:body.presentation_version==='original-47'?'original-47':'unspecified';
 const input=body.responses,unknown=body.unknown_item_ids;
 if(!input||typeof input!=='object'||Array.isArray(input)||!Array.isArray(unknown)||new Set(unknown).size!==unknown.length||(!recall&&unknown.length))throw fail('答案格式无效');
 const itemIds=FORMS.flatMap(f=>f.items.map(i=>i.id));
 if(Object.keys(input).some(k=>!itemIds.includes(k))||unknown.some(k=>!itemIds.includes(k)||Object.hasOwn(input,k))||Object.keys(input).length+unknown.length!==47)throw fail('请完成全部47题');
 const permit=await authorizedAttempt(req,id,mode),key=permit?attemptKey(id,permit.attempt_id):bundleKey(id,mode),old=await read(key);
 if(old){if(old.operation_id===op&&JSON.stringify(old.responses)===JSON.stringify(input)&&JSON.stringify(old.unknown_item_ids)===JSON.stringify(unknown))return {complete:true,saved_at:old.saved_at};throw fail('本次完整答卷已提交，不允许覆盖',409)}
 const now=new Date(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now),part=k=>date.find(p=>p.type===k)?.value,actualDate=part('year')+'-'+part('month')+'-'+part('day'),elapsed=Number(body.elapsed_seconds);
 const forms={};
 for(const f of FORMS){
  const keys=f.items.map(i=>i.id),responses=validateResponses(f,Object.fromEntries(Object.entries(input).filter(([k])=>keys.includes(k))),!recall),missing=unknown.filter(k=>keys.includes(k));
  const stage=recall?(f.id==='knowledge'?'retrospective_hypothetical_choice_not_baseline_knowledge':'retrospective_pretest_not_contemporaneous'):'supervised_retest_current';
  forms[f.id]={participant_id:id,assessment_id:f.id,instrument_version:f.version,presentation_version,measurement_stage:stage,administration:'teacher_supervised',entry_mode:recall?'student_self_response_retrospective':'student_self_response_supervised',reference_period:recall?'课程初期、系统学习人工智能求助方法之前':null,administered_date:actualDate,source_note:recall?(f.id==='knowledge'?'事后回忆当时可能的选择，非真实前测知识成绩，不计分':'学生本人事后回忆，非真实前测；频次回忆时段与后测不同'):(permit?'学生本人追加重测（47题完整答卷；重测编号 '+permit.attempt_id+'）':'学生本人当前水平补测（47题完整答卷）'),complete:true,responses,unknown_item_ids:missing,scores:(recall&&f.id==='knowledge')||missing.length?null:scoreForm(f,responses),operation_id:op,bundle_id:op,saved_at:now.toISOString()};
 }
 const record={participant_id:id,mode,...(permit?{attempt_id:permit.attempt_id,opened_at:permit.saved_at}:{}),presentation_version,complete:true,responses:input,unknown_item_ids:unknown,forms,operation_id:op,administered_date:actualDate,elapsed_seconds:Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=7200?Math.round(elapsed):null,saved_at:now.toISOString()};
 await save(key,record);return {complete:true,saved_at:record.saved_at};
}));
async function exportBundles(mode){
 const students=[];for(let i=0;i<ids.length;i+=5){students.push(...await Promise.all(ids.slice(i,i+5).map(async id=>{const b=await readBundle(id,mode);return {participant_id:id,forms:b?.forms||Object.fromEntries(FORMS.map(f=>[f.id,null]))}})));}
 return {kind:mode==='recall'?'retrospective_pretest':'supervised_retest',students,forms:FORMS.map(publicForm),exported_at:new Date().toISOString()};
}
router.get('/supervised/bundle-export/:mode',wrap(async req=>exportBundles(bundleMode(req))));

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
 const combinedRetest=await readBundle(id,'retest');if(combinedRetest?.forms?.[f.id])entries.push(describe(combinedRetest.forms[f.id],'combined_retest','学生本人补测 · 47题完整答卷'));
 for(const {permit,record} of await additionalAttempts(id))if(record?.forms?.[f.id])entries.push(describe(record.forms[f.id],'additional_retest_'+permit.attempt_id,'学生本人追加重测 · 47题完整答卷'));
 const combinedRecall=await readBundle(id,'recall');if(combinedRecall?.forms?.[f.id])entries.push(describe(combinedRecall.forms[f.id],'combined_recall',f.id==='knowledge'?'回顾性测评 · 当时可能的选择（非真实知识前测，不计分）':'回顾性测评 · 学生本人事后回忆'));
 const repeat=await read(answerKey(id,f));if(repeat)entries.push(describe(repeat,'retest','学生本人课堂复测（旧分卷）'));
 if(f.id==='survey'){const row=await read(recallKey(id));if(row)entries.push(describe(row,'retrospective_pretest','回顾性前测 · 学生本人事后回忆（非真实前测）'));}
 for(const kind of preKinds){const row=await preLatest(id,kind,f);if(row)entries.push(describe(row,kind,({historical_pretest:'教师手动录入 · 历史前测',historical_previous_assessment:'教师手动录入 · 上次测评',late_measurement:'教师手动录入 · 其他时点'})[kind]));}
 return {id,form:publicForm(f),entries,original_reopen_count:original.filter(x=>x.assessment_id===f.id&&x.record_type==='reopen').length};
}));

export default router;
