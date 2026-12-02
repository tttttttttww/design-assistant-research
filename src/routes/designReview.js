import {randomUUID,createHash} from 'node:crypto';
import {storageService as storage} from '../services/storageService.js';
import {researchService as research} from '../services/researchService.js';
import {isAllowedParticipant,normalizeParticipantId} from '../utils/validators.js';
import {requireAdmin} from '../middleware/auth.js';
import {validAnswers,emptyReasons} from '../../public/js/design-review-model.js';

const sessions=['W3','W4','W6','W7','W8','W9'];
const ids=Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0'));
const root=id=>'participants/'+id+'/sessions/W10/design-review-v1';
const read=async key=>{const v=await storage.getObject(key);return v==null?null:JSON.parse(v);};
const write=async(key,v)=>{await storage.putObject(key,JSON.stringify(v));return v;};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const handle=fn=>async(req,res)=>{res.setHeader('Cache-Control','no-store');try{res.json(await fn(req));}catch(e){res.status(e.status||500).json({error:e.status?e.message:'读取或保存失败，请重试；旧记录不会被覆盖。'});}};
async function student(req,writing=false){
 const id=normalizeParticipantId(req.body?.participantId??req.query?.participantId);
 if(!ids.includes(id)&&id!=='S99'&&id!=='S00')throw fail('编号无效',403);
 if(!isAllowedParticipant(id))throw fail('编号无效',403);
 const s=await research.getSettings();
 if(!s.session_open||s.active_session_id!=='W10')throw fail('设计回顾暂未开放，请听老师安排。',409);
 if(ids.includes(id)&&(!s.cohort_revision||String(req.headers['x-cohort-revision']||'')!==s.cohort_revision))throw fail('学生名单已更新，请重新登录。',409);
 if(writing&&s.locked_session_ids?.includes('W10'))throw fail('本节已锁定，不能修改。',409);
 return id;
}
const textOf=m=>String(m?.content||'').trim();
const filler=/^(你好[呀啊]?|您好|嗨|哈[哈]+|谢谢[你啦]?|好的?|嗯+|哦+|ok|okay|再见|收到|知道了|在吗)[！!。？?，,\s]*$/i;
async function bank(id){
 const key=root(id)+'/bank.json',saved=await read(key);if(saved)return saved;
 const items=[],coverage=[];
 for(const sid of sessions){
  const messages=await research.getMessages(id,sid);
  let pending=null,paired=0;
  for(const m of messages){
   if(m.role==='user'){pending=m;continue;}
   if(m.role!=='assistant'||!pending)continue;
   const u=pending;pending=null;
   const prompt=textOf(u),reply=textOf(m);
   if(!reply||(!prompt&&!u.image_url&&!u.image_path)||filler.test(prompt)||filler.test(reply))continue;
   if(!m.message_id||!u.message_id)continue;
   const record_id=createHash('sha256').update(sid+'|'+u.message_id+'|'+m.message_id).digest('hex').slice(0,32);
   if(items.some(x=>x.record_id===record_id))continue;
   items.push({record_id,source_session_id:sid,user_message_id:u.message_id,assistant_message_id:m.message_id,prompt:prompt||'（图片提问）',reply,created_at:m.created_at||'',source:'platform'});paired++;
  }
  coverage.push({source_session_id:sid,message_count:messages.length,candidate_pairs:paired});
 }
 // Snapshot holds only this student's server-side data; no student records in repository.
 return write(key,{items,coverage,created_at:new Date().toISOString(),source_note:'平台可配对历史回复；不包含未导入的Coze外部记录；W4为原始课次字段'});
}
async function records(id){
 const prefix=root(id)+'/answers/';
 const objects=await storage.listObjects(prefix),out=[];
 for(let i=0;i<objects.length;i+=8){const batch=await Promise.all(objects.slice(i,i+8).map(x=>read(x.key)));out.push(...batch.filter(Boolean));}
 return out.sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at))||String(a.operation_id).localeCompare(String(b.operation_id)));
}
const latest=rows=>Object.fromEntries(rows.map(x=>[x.record_id,x]));
export function installDesignReview(router){
 router.get('/design-review',handle(async req=>{const id=await student(req);const b=await bank(id);return {...b,answers:latest(await records(id))};}));
 router.post('/design-review',handle(async req=>{
  const id=await student(req,true),b=await bank(id),record_id=String(req.body?.record_id||''),answers=req.body?.answers;
  const item=b.items.find(x=>x.record_id===record_id),empty=record_id==='no_history'&&!b.items.length;
  if(!item&&!empty)throw fail('记录不属于当前学生，请刷新。');
  if(empty?(!Number.isInteger(answers?.reason)||answers.reason<0||answers.reason>=emptyReasons.length||Object.keys(answers).length!==1):!validAnswers(answers))throw fail('请完成当前记录的选项。');
  const op=String(req.body?.operation_id||'');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(op))throw fail('保存编号无效');
  const key=root(id)+'/answers/'+op+'.json',old=await read(key);
  if(old){if(old.record_id!==record_id||JSON.stringify(old.answers)!==JSON.stringify(answers))throw fail('保存编号冲突，请刷新。',409);return old;}
  return write(key,{participant_id:id,session_id:'W10',record_id,source_session_id:item?.source_session_id||null,user_message_id:item?.user_message_id||null,assistant_message_id:item?.assistant_message_id||null,answers,operation_id:op,saved_at:new Date().toISOString(),schema_version:'1',is_test:!ids.includes(id)});
 }));
 router.get('/design-review-admin/export',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.query?.participant_id);
  if(!ids.includes(id))throw fail('请指定正式学生编号（S01—S30）');
  return {participant_id:id,bank:await read(root(id)+'/bank.json'),records:await records(id)};
 }));
}
