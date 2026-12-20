import express from 'express';
import { randomUUID } from 'node:crypto';
import * as XLSXNamespace from 'xlsx';
import { requireAdmin } from '../middleware/auth.js';
import { storageService } from '../services/storageService.js';
import { cozeService } from '../services/cozeService.js';
import { getSessionConfig, COMMON_AI_RESPONSE_RULES, AI_VARIANT_RUNTIME_RULES } from '../config/researchConfig.js';

const XLSX = XLSXNamespace.default || XLSXNamespace;
const router = express.Router();
const prefix = 'w12-onsite-v1/';
const ids = Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0'));
const validBatch = id => /^[0-9a-f-]{36}$/.test(id);
const now = () => new Date().toISOString();
const read = async key => { const raw=await storageService.getObject(key);return raw===null?null:JSON.parse(raw); };
const write = (key,data) => storageService.putObject(key,JSON.stringify(data));
const batchKey = id => prefix+id+'/submission.json';
const answerKey = (id,n) => prefix+id+'/answer-'+n+'.json';
const course = getSessionConfig('W12');
const task = {title:course.student_label,brief:course.brief,requirements:course.requirements,task:course.ai_public_context.task,stage:course.ai_public_context.stage};
const wrap = fn => async(req,res)=>{try{await fn(req,res);}catch(e){console.error('W12 onsite',e);res.status(e.status||500).json({error:e.status?e.message:'现场采集服务暂时不可用，请重试。'});}};
const fail = (status,message)=>Object.assign(new Error(message),{status});
router.use(requireAdmin);
router.use((_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});

async function batch(id){
 if(!validBatch(id))throw fail(400,'无效采集编号');
 const b=await read(batchKey(id));
 if(!b)throw fail(404,'未找到采集记录');
 return b;
}
async function details(b){
 const answers=await Promise.all(b.questions.map(q=>read(answerKey(b.batch_id,q.order))));
 return {...b,answers,complete:answers.every(a=>a?.status==='answered')};
}
async function all(){
 const objects=await storageService.listObjects(prefix,10000);
 const keys=objects.filter(x=>x.key.endsWith('/submission.json'));
 return Promise.all(keys.map(async k=>{const b=await read(k.key);if(!b)throw new Error('Missing submission');return details(b);}));
}
function roster(records){
 return ids.map(id=>{const rows=records.filter(b=>b.student_id===id);const done=rows.filter(b=>b.complete);return {student_id:id,status:done.length?'已完成':rows.length?'已提交，回复未齐':'未提交',attempts:rows.length,completed_attempts:done.length,question_count:rows.reduce((n,b)=>n+b.questions.length,0)};});
}
router.get('/task',wrap(async(_req,res)=>res.json({task})));
router.get('/status',wrap(async(_req,res)=>{
 const records=await all();
 res.json({students:roster(records),pending:records.filter(b=>!b.complete).map(b=>({batch_id:b.batch_id,student_id:b.student_id,submitted_at:b.submitted_at,missing:b.questions.filter((q,i)=>b.answers[i]?.status!=='answered').map(q=>q.order)}))});
}));
router.post('/submit',wrap(async(req,res)=>{
 const id=String(req.body?.student_id||'');
 if(!ids.includes(id))throw fail(400,'请选择 S01—S30 的编号');
 const input=req.body?.questions;
 if(!Array.isArray(input)||input.length<1||input.length>3||input.some(q=>typeof q!=='string'||q.length>10000))throw fail(400,'请输入1至3个有效问题');
 const questions=input.map((text,i)=>({order:i+1,text})).filter(q=>q.text.trim());
 if(!questions.length)throw fail(400,'请至少输入一个真实问题');
 const batch_id=String(req.body?.batch_id||'');
 if(!validBatch(batch_id))throw fail(400,'无效采集编号');
 const saved=await read(batchKey(batch_id));
 if(saved){
   if(saved.student_id!==id||JSON.stringify(saved.questions)!==JSON.stringify(questions))throw fail(409,'这次采集编号已使用，请重新开始');
   return res.json({batch_id,orders:saved.questions.map(q=>q.order)});
 }
 await write(batchKey(batch_id),{batch_id,student_id:id,session_id:'W12',capture_method:'teacher_onsite_batch',ai_variant:'free',submitted_at:now(),questions});
 res.json({batch_id,orders:questions.map(q=>q.order)});
}));
router.get('/batch/:id',wrap(async(req,res)=>res.json(await details(await batch(req.params.id)))));
router.post('/answer/:id/:order',wrap(async(req,res)=>{
 const b=await batch(req.params.id);
 const q=b.questions.find(x=>x.order===Number(req.params.order));
 if(!q)throw fail(404,'没有该问题');
 const key=answerKey(b.batch_id,q.order);
 const existing=await read(key);
 if(existing?.status==='answered')return res.json(existing);
 if(existing?.status==='processing'&&Date.now()-Date.parse(existing.started_at)<180000)throw fail(409,'AI正在回复，请稍后刷新或重试');
 const started_at=now();
 await write(key,{status:'processing',started_at});
 try{
  const context=['【当前任务已切换】辅助阅读装置设计，不是之前的辅助绘画装置。只修改或绘制图纸，不制作实物，不使用旧任务约束。',task.task,...task.brief,'设计要求：'+task.requirements.join('；'),'当前阶段：'+task.stage,'【共同回答表达规则】',...COMMON_AI_RESPONSE_RULES,'【回答规则】',...AI_VARIANT_RUNTIME_RULES.free,'不主动训练求助策略，不强制反思。','【学生实际输入】',q.text].join('\n');
  // Each answer is an independent ordinary-AI conversation; questions were all captured first.
  const ai=await cozeService.sendMessage({participantId:b.student_id,sessionId:b.batch_id+'-'+q.order,courseSessionId:'W12',conversationId:'',message:context,variant:'free'});
  const answer={status:'answered',started_at,received_at:now(),reply:ai.assistant_message,conversation_id:ai.conversation_id,chat_id:ai.chat_id,message_id:ai.message_id,model:ai.model,bot_id:ai.bot_id,mock:process.env.COZE_MOCK==='1'};
  // Mock responses must never be marked as actual research responses.
  if(answer.mock)throw new Error('Mock AI enabled');
  if(!answer.reply||answer.reply==='抱歉，这一轮没有生成可显示的回复。')throw new Error('No actual AI reply');
  await write(key,answer);
  res.json(answer);
 }catch(e){
  console.error('W12 onsite AI request failed',e?.message);
  await write(key,{status:'failed',started_at,failed_at:now(),error:'AI未返回有效回复'});
  throw fail(502,'AI暂未返回有效回复，原始问题已保存，可以重试。');
 }
}));
router.get('/export.xlsx',wrap(async(_req,res)=>{
 const records=await all();
 const rows=records.flatMap(b=>b.questions.map((q,i)=>{const a=b.answers[i];return {'学生编号':b.student_id,'课次':b.session_id,'采集编号':b.batch_id,'采集方式':b.capture_method,'AI模式':b.ai_variant,'提交时间':b.submitted_at,'问题顺序':q.order,'原始问题':q.text,'AI原始回复':a?.reply||'','回复状态':a?.status||'pending','AI请求时间':a?.started_at||'','AI回复时间':a?.received_at||'','整次完成':b.complete?'是':'否','会话ID':a?.conversation_id||'','对话ID':a?.chat_id||'','回复ID':a?.message_id||'','模型':a?.model||''};}));
 const headers=['学生编号','课次','采集编号','采集方式','AI模式','提交时间','问题顺序','原始问题','AI原始回复','回复状态','AI请求时间','AI回复时间','整次完成','会话ID','对话ID','回复ID','模型'];
 const book=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(rows,{header:headers}),'现场问题与回复');
 XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(roster(records).map(r=>({'学生编号':r.student_id,'完成状态':r.status,'提交次数':r.attempts,'完成次数':r.completed_attempts,'实际问题数':r.question_count}))),'完成名单');
 const buf=XLSX.write(book,{type:'buffer',bookType:'xlsx'});
 res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
 res.setHeader('Content-Disposition','attachment; filename="W12_onsite_capture.xlsx"');
 res.send(buf);
}));
export default router;
