import {randomUUID,createHash} from 'node:crypto';
import multer from 'multer';
import {parseRecallWorkbook,matchRecallReference,selectRequiredRecall} from '../utils/recallWorkbook.js';
import {storageService as storage} from '../services/storageService.js';
import {researchService as research} from '../services/researchService.js';
import {isAllowedParticipant,normalizeParticipantId} from '../utils/validators.js';
import {requireAdmin} from '../middleware/auth.js';
import {validV2,REVIEW_SCHEMA,OVERALL_ID} from '../../public/js/design-review-model.js';

const sessions=['W3','W4','W5','W6','W7','W8','W9','W10'];
const BANK_FILE='bank-v6.json';
const REFERENCE_POINTER='common-recall-reference-v1/current.json';
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:2*1024*1024,files:1}}).single('workbook');
async function readReference(){const p=await read(REFERENCE_POINTER);if(!p)return null;if(!/^[a-f0-9]{64}$/.test(p.revision))throw Error('invalid reference revision');const v=await read('common-recall-reference-v1/versions/'+p.revision+'.json');if(!v||v.revision!==p.revision)throw Error('reference workbook unavailable');return v;}
const bankPath=id=>root(id)+'/'+BANK_FILE;
const ids=Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0'));
const root=id=>'participants/'+id+'/sessions/W10/design-review-v1';
// Teacher-authorized, single replacement attempt for the two reported invalid surveys.
// Original answer objects are never deleted, rewritten, or used to prefill the replacement.
const retakeIds=new Set(['S04','S05']);
const retakePath=id=>root(id)+'/common-survey-retake-v1.json';
const retakeId=id=>'recall-retake-1-'+id;
async function readRetake(id){
 if(!retakeIds.has(id))return null;
 const marker=await read(retakePath(id));
 if(marker&&(marker.participant_id!==id||marker.attempt_id!==retakeId(id)))throw Error('Invalid recall retake marker');
 return marker;
}
const activeSurveyRows=(rows,marker)=>marker?rows.filter(x=>x.attempt_id===marker.attempt_id):rows.filter(x=>!x.attempt_id);
async function surveyRecords(id){const [rows,marker]=await Promise.all([records(id),readRetake(id)]);return activeSurveyRows(rows,marker);}
async function retakeStatus(id){
 const [marker,b,rows]=await Promise.all([readRetake(id),readExistingBank(id),readRows(root(id)+'/answers/')]);
 const a=currentAnswers(activeSurveyRows(rows,marker)),total=b?.items?.length??0,answered=b?.items?.filter(x=>a[x.record_id]).length??0;
 return {participant_id:id,retake:marker,total,answered,overall_complete:!!a[OVERALL_ID],complete:!!b&&answered===total&&!!a[OVERALL_ID],archived_count:marker?rows.filter(x=>x.attempt_id!==marker.attempt_id).length:0};
}
const read=async key=>{const v=await storage.getObject(key);return v==null?null:JSON.parse(v);};
const write=async(key,v)=>{await storage.putObject(key,JSON.stringify(v));return v;};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const handle=fn=>async(req,res)=>{res.setHeader('Cache-Control','no-store');try{res.json(await fn(req));}catch(e){res.status(e.status||500).json({error:e.status?e.message:'读取或保存失败，请重试；旧记录不会被覆盖。'});}};
async function student(req,writing=false,retakeAccess=false){
 const id=normalizeParticipantId(req.body?.participantId??req.query?.participantId);
 if(!ids.includes(id)&&id!=='S99'&&id!=='S00')throw fail('编号无效',403);
 if(!isAllowedParticipant(id))throw fail('编号无效',403);
 const s=await research.getSettings();
 const special=retakeAccess&&!!(await readRetake(id));
 if(!special&&(!s.session_open||!['W10','W11','W12'].includes(s.active_session_id)))throw fail('设计回顾暂未开放，请听老师安排。',409);
 if(ids.includes(id)&&(!s.cohort_revision||String(req.headers['x-cohort-revision']||'')!==s.cohort_revision))throw fail('学生名单已更新，请重新登录。',409);
 if(writing&&!special&&s.locked_session_ids?.includes(s.active_session_id))throw fail('本节已锁定，不能修改。',409);
 return id;
}
const textOf=m=>String(m?.content||'').trim();
const filler=/^(你好[呀啊]?|您好|嗨|哈[哈]+|谢谢[你啦]?|好的?|嗯+|哦+|ok|okay|再见|收到|知道了|在吗)[！!。？?，,\s]*$/i;
async function readRows(prefix){
 const objects=(await storage.listObjects(prefix)).filter(x=>x.key.endsWith('.json')).sort((a,b)=>a.key.localeCompare(b.key)),out=[];
 for(let i=0;i<objects.length;i+=8){const batch=await Promise.all(objects.slice(i,i+8).map(x=>read(x.key)));if(batch.some(x=>!x))throw Error('记录对象不可读');out.push(...batch)}return out;
}
const img=m=>Boolean(m.image_url||m.image_path||m.message_has_image||(Array.isArray(m.attachments)&&m.attachments.length));
const meaningful=s=>/[\p{L}\p{N}]/u.test(String(s||''));
const usablePair=x=>Boolean(String(x.reply||'').trim()&&meaningful(x.reply)&&(x.has_image||meaningful(x.prompt)&&!filler.test(String(x.prompt||'').trim()))&&!filler.test(String(x.reply||'').trim()));
function pairs(messages,sid,source){
 const items=[],pending=new Map(),seen=new Set();
 // Numeric index is authoritative where present. Storage key order alone is not proof of chronology.
 const ordered=[...messages];if(ordered.every(m=>Number.isInteger(Number(m.message_index))&&Number(m.message_index)>0))ordered.sort((a,b)=>Number(a.message_index)-Number(b.message_index));
 let last=null;
 const stableId=m=>String(m.message_id||'')||(Number(m.message_index)>0?'legacy:'+sid+':'+m.role+':'+m.message_index:'');
 for(const m of ordered){
  if(m.role==='user'){last=m;if(m.interaction_id)pending.set(String(m.interaction_id),m);continue}
  if(m.role!=='assistant')continue;
  const key=String(m.interaction_id||''),u=key?(pending.get(key)||(!last?.interaction_id?last:null)):last;
  if(!u)continue;
  if(u.interaction_id)pending.delete(String(u.interaction_id));if(last===u)last=null;
  if(u.interaction_id&&m.interaction_id&&u.interaction_id!==m.interaction_id)continue;
  const prompt=textOf(u),reply=textOf(m),uid=stableId(u),aid=stableId(m);
  if(!usablePair({prompt,reply,has_image:img(u)})||!uid||!aid||m.request_failed||u.request_failed)continue;
  const record_id=createHash('sha256').update(sid+'|'+uid+'|'+aid).digest('hex').slice(0,32);
  if(seen.has(record_id))continue;seen.add(record_id);
  const variant=['free','supported'].includes(m.ai_variant)?m.ai_variant:['free','supported'].includes(u.ai_variant)?u.ai_variant:'';
  items.push({record_id,source_session_id:sid,user_message_id:uid,assistant_message_id:aid,prompt:prompt||'（图片提问）',reply,created_at:m.created_at||'',source,has_image:img(u),source_ai_variant:variant});
 }return items;
}
function importedPairs(rows,sid){
 // Only explicit paired fields or stable interaction identifiers are accepted.
 const chat=rows.filter(x=>x.type==='chat'),out=[],groups=new Map();
 const val=(r,keys)=>{for(const k of keys)if(r[k]!=null&&String(r[k]).trim())return String(r[k]).trim();return ''};
 for(const x of chat){const r=x.record||{},prompt=val(r,['prompt','user_prompt','学生提问','提问内容','学生提问原文']),reply=val(r,['reply','assistant_reply','AI回复','AI回答','AI回复原文']);
 const rid=String(x.sha||'')+'|'+String(x.key||'');if(prompt&&reply){const u={role:'user',content:prompt,message_id:'import:'+rid+':user'},a={role:'assistant',content:reply,message_id:'import:'+rid+':assistant',created_at:val(r,['created_at','时间','原始时间'])};out.push(...pairs([u,a],sid,'historical_import'));continue}
 const key=val(r,['interaction_id','问答编号','交互编号']),role=val(r,['role','角色','发言者']).toLowerCase(),content=val(r,['content','message_text','消息内容','对话内容']);if(!key||!content)continue;
 const normalized=['user','student','学生','用户'].includes(role)?'user':['assistant','ai','助手'].includes(role)?'assistant':'';
 if(!normalized)continue;const g=groups.get(key)||[];g.push({role:normalized,content,message_id:val(r,['message_id','消息编号'])||'import:'+rid,interaction_id:key,created_at:val(r,['created_at','时间'])});groups.set(key,g);
 }for(const g of groups.values())if(g.length===2&&g.filter(m=>m.role==='user').length===1&&g.filter(m=>m.role==='assistant').length===1)out.push(...pairs(g.sort((a,b)=>a.role==='user'?-1:1),sid,'historical_import'));
 return {items:out,rows:chat.length};
}
async function bank(id,{refresh=false}={}){
 const key=bankPath(id),reference=await readReference(),frozen=await read(key);if(frozen&&!refresh&&String(frozen.reference_revision||'')===String(reference?.revision||''))return frozen;
 const previous=frozen||await read(root(id)+'/bank-v5.json')||await read(root(id)+'/bank-v4.json')||await read(root(id)+'/bank-v3.json')||await read(root(id)+'/bank-v2.json')||await read(root(id)+'/bank.json'),items=[...(previous?.items||[])],coverage=[];
 // The already uploaded reference is independent of slow/unavailable historical cloud scans.
 // Old banks and answer objects remain unchanged. Rebuild all 30 from the same fixed scope.
 if(reference&&ids.includes(id)){
  const prior=[...items,...(previous?.pending_extra_items||[])],a=currentAnswers(await records(id)),required=[],pending=[];
  for(const sid of sessions){
   const c=previous?.coverage?.find(x=>x.source_session_id===sid);
   const source=prior.filter(x=>x.source_session_id===sid&&usablePair(x));
   const expected=(reference.byStudent[id]||[]).filter(x=>x.source_session_id===sid);
   const {items:selected,extras,...counts}=selectRequiredRecall(source,expected,a);
   required.push(...selected);pending.push(...extras);
   coverage.push({...c,source_session_id:sid,errors:c?.errors||[],cloud_scan_status:c?'沿用上次历史读取结果，未重新扫描':'未完成云端历史扫描；Excel独立补齐',...counts});
  }
  if(required.length!==reference.counts[id].eligible||new Set(required.map(x=>x.record_id)).size!==required.length)throw fail('Excel覆盖校验未通过；请联系老师',409);
  const known=new Set([...required,...pending].map(x=>x.record_id));
  const unresolved=Object.keys(a).filter(x=>x!==OVERALL_ID&&!known.has(x));
  return write(key,{items:required,pending_extra_items:pending,unresolved_answer_ids:unresolved,excluded_legacy_count:prior.filter(x=>!usablePair(x)).length,coverage,bank_revision:'20261212-v6',reference_revision:reference.revision,reference_expected:reference.counts[id].eligible,created_at:new Date().toISOString(),source_note:'必答题严格按已上传Excel；云端未匹配原文及历史答案保留待核实，不自动认定重复。'});
 }
 const merge=incoming=>{
 // Match copies across sources one-to-one rather than collapsing repeated real interactions.
 // Within a source, only a stable identical record ID or the same nonempty original
 // timestamp and text is evidence that a historical import is a duplicate.
 const claimed=new Set();
 for(const x of incoming){
 const enrich=y=>{if(!y.source_ai_variant&&x.source_ai_variant)y.source_ai_variant=x.source_ai_variant;if(x.has_image)y.has_image=true;claimed.add(y.record_id);};
 const same=items.find(y=>y.record_id===x.record_id);if(same){enrich(same);continue;}
 const equalText=y=>y.source_session_id===x.source_session_id&&y.prompt===x.prompt&&y.reply===x.reply;
 const sameImported=items.find(y=>x.source==='historical_import'&&y.source==='historical_import'&&equalText(y)&&x.created_at&&y.created_at===x.created_at);
 if(sameImported){enrich(sameImported);continue;}
 const copy=items.find(y=>equalText(y)&&x.source!==y.source&&!claimed.has(y.record_id));
 if(copy){enrich(copy);continue;}
 items.push(x);claimed.add(x.record_id);
 }};

 for(const sid of sessions){const status={source_session_id:sid,message_count:null,candidate_pairs:0,import_rows:0,errors:[]};
 try{const messages=await readRows('participants/'+id+'/sessions/'+sid+'/chat/messages/');status.message_count=messages.length;const p=pairs(messages,sid,'platform');merge(p);status.candidate_pairs=p.length}catch{status.errors.push('线上记录')}
 if(sid==='W3')try{const meta=await research.protectedPreW4SnapshotInfo();if(meta){if(!/^protected-snapshots\/pre-w4-[0-9TZ-]+$/.test(String(meta.prefix||'')))throw Error('invalid snapshot');const messages=await readRows(meta.prefix+'/raw/participants/'+id+'/sessions/'+sid+'/chat/messages/');merge(pairs(messages,sid,'snapshot'));status.snapshot_messages=messages.length}}catch{status.errors.push('历史快照')}
 if(ids.includes(id))try{const imported=importedPairs(await readRows('historical-archive-v1/index/'+sid+'/'+id+'/'),sid);merge(imported.items);status.import_rows=imported.rows;status.import_pairs=imported.items.length}catch{status.errors.push('补充资料')}
 coverage.push(status);
 }
 const excluded=items.filter(x=>!usablePair(x));
 const validItems=items.filter(usablePair);
 // Reconcile each workbook row against exactly one eligible historical record; never replace an existing record ID or answer.
 if(reference&&ids.includes(id))for(const c of coverage){const local=validItems.filter(x=>x.source_session_id===c.source_session_id),expected=(reference.byStudent[id]||[]).filter(x=>x.source_session_id===c.source_session_id),original=local.length;Object.assign(c,matchRecallReference(local,expected));validItems.push(...local.slice(original));}
 validItems.sort((a,b)=>sessions.indexOf(a.source_session_id)-sessions.indexOf(b.source_session_id)||String(a.created_at||'').localeCompare(String(b.created_at||'')));
 const result={items:validItems,excluded_legacy_count:excluded.length,coverage,bank_revision:'20261212-v6',reference_revision:reference?.revision||'',reference_expected:reference?.counts?.[id]?.eligible??null,created_at:new Date().toISOString(),source_note:'真实可配对历史记录；未匹配的导入行与读取异常保留在覆盖说明，不猜测对话。旧题库不覆盖。'};
 // Freeze only after all reads succeed; a transient storage error must not permanently freeze an empty bank.
 if(coverage.some(x=>x.errors.length))throw fail('部分历史记录暂时无法读取，请重试或联系老师。',503);
 return write(key,result);
}
async function readExistingBank(id){return await read(bankPath(id))||await read(root(id)+'/bank-v5.json')||await read(root(id)+'/bank-v4.json')||await read(root(id)+'/bank-v3.json')||await read(root(id)+'/bank-v2.json')||await read(root(id)+'/bank.json');}
async function records(id){
 const prefix=root(id)+'/answers/';
 const objects=await storage.listObjects(prefix),out=[];
 for(let i=0;i<objects.length;i+=8){const batch=await Promise.all(objects.slice(i,i+8).map(x=>read(x.key)));out.push(...batch.filter(Boolean));}
 return out.sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at))||String(a.operation_id).localeCompare(String(b.operation_id)));
}
const latest=rows=>Object.fromEntries(rows.map(x=>[x.record_id,x]));
const rewriteAllowed=async id=>await research.effectiveVariantFor(id,'W10')==='supported';
const rewrites=async id=>latest((await readRows(root(id)+'/rewrites/')).sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at))));
const currentAnswers=rows=>latest(rows.filter(x=>String(x.schema_version)===REVIEW_SCHEMA&&validV2(x.answers,x.record_id===OVERALL_ID)));
function completeReview(b,answers){return b.items.every(x=>Boolean(answers[x.record_id]))&&Boolean(answers[OVERALL_ID])}
export async function reviewProgress(id){
 const b=await bank(id),answers=currentAnswers(await surveyRecords(id)),settings=await research.getSettings(),allow=!(await readRetake(id))&&settings.active_session_id==='W10'&&await rewriteAllowed(id),revisions=allow?await rewrites(id):{};
 const survey_complete=completeReview(b,answers),rewrite_complete=!allow||!b.items.length||b.items.some(x=>Boolean(revisions[x.record_id]));
 return {survey_complete,rewrite_complete,complete:survey_complete&&rewrite_complete,total:b.items.length,answered:b.items.filter(x=>answers[x.record_id]).length,overall_complete:!!answers[OVERALL_ID],rewrite_allowed:allow,coverage:b.coverage};
}
export function installDesignReview(router){
 // The workbook remains in the private run-scoped object store, never in the public repository.
 router.post('/design-review-admin/reference-workbook',requireAdmin,(req,res,next)=>upload(req,res,err=>err?res.status(400).json({error:'Excel上传失败，请选择2MB以内的xlsx文件'}):next()),handle(async req=>{
  if(!req.file?.buffer||!String(req.file.originalname||'').toLowerCase().endsWith('.xlsx'))throw fail('请选择原始xlsx对话文件');
  let reference;try{reference=parseRecallWorkbook(req.file.buffer,usablePair)}catch(e){throw fail(e.message||'无法解析Excel');}
  await write('common-recall-reference-v1/versions/'+reference.revision+'.json',reference);
  await write(REFERENCE_POINTER,{revision:reference.revision,created_at:reference.created_at});
  const {byStudent,...summary}=reference;return summary;
 }));
 router.get('/design-review-admin/reference-workbook',requireAdmin,handle(async()=>{const reference=await readReference();if(!reference)return {configured:false};const {byStudent,...summary}=reference;return {configured:true,...summary};}));
 router.get('/design-review',handle(async req=>{const id=await student(req,false,true);const b=await bank(id);const settings=await research.getSettings();const marker=await readRetake(id);const allow=!marker&&settings.active_session_id==='W10'&&await rewriteAllowed(id);const {pending_extra_items,unresolved_answer_ids,...studentBank}=b;const a=currentAnswers(activeSurveyRows(await records(id),marker)),visible=new Set([...b.items.map(x=>x.record_id),OVERALL_ID]);return {...studentBank,review_schema:REVIEW_SCHEMA,attempt_id:marker?.attempt_id||'',answers:Object.fromEntries(Object.entries(a).filter(([k])=>visible.has(k))),rewrite_allowed:allow,rewrites:allow?await rewrites(id):{}};}));
 router.get('/design-review/status',handle(async req=>{const id=await student(req,false,true),p=await reviewProgress(id),s=await research.getSettings();return s.active_session_id==='W10'?p:{...p,complete:p.survey_complete,rewrite_allowed:false};}));
 router.post('/design-review/rewrite',handle(async req=>{
 const id=await student(req,true);if(await readRetake(id)||(await research.getSettings()).active_session_id!=='W10'||!await rewriteAllowed(id))throw fail('本活动未开放',403);
 const b=await bank(id);if(!completeReview(b,currentAnswers(await records(id))))throw fail('请先完成共同回顾',409);
 const item=b.items.find(x=>x.record_id===req.body?.record_id),decision=String(req.body?.decision||''),revision=String(req.body?.revision||'').trim(),reason=String(req.body?.reason||'').trim(),op=String(req.body?.operation_id||'');
 if(!item||!['keep','revise'].includes(decision)||decision==='revise'&&(!revision||revision===item.prompt||revision.length>2000)||!reason||reason.length>500||!/^[a-f0-9-]{36}$/i.test(op))throw fail('请完成提问回顾及理由；重新表达时需要实际修改提问。');
 const key=root(id)+'/rewrites/'+op+'.json',old=await read(key);if(old){if(old.record_id!==item.record_id||old.decision!==decision||old.revision!==(decision==='revise'?revision:'')||old.reason!==reason)throw fail('保存编号冲突',409);return old}
 return write(key,{participant_id:id,session_id:'W10',record_id:item.record_id,source_session_id:item.source_session_id,original_prompt:item.prompt,decision,revision:decision==='revise'?revision:'',reason,operation_id:op,saved_at:new Date().toISOString(),source:'student_prompt_revision',is_test:!ids.includes(id)});
 }));
 router.post('/design-review',handle(async req=>{
  const id=await student(req,true,true),marker=await readRetake(id),attempt=marker?.attempt_id||'';
  if(String(req.body?.attempt_id||'')!==attempt)throw fail('答卷批次已更新，请刷新页面后重新作答。',409);
  const b=await bank(id),record_id=String(req.body?.record_id||''),answers=req.body?.answers;
  const item=b.items.find(x=>x.record_id===record_id),overall=record_id===OVERALL_ID;
  if(!item&&!overall)throw fail('记录不属于当前学生，请刷新。');
  if(String(req.body?.schema_version)!==REVIEW_SCHEMA)throw fail('活动已更新，请重新打开回顾页面。',409);
  if(!validV2(answers,overall))throw fail('请完成当前记录的选项。');
  const currentAnswersCache=overall?currentAnswers(activeSurveyRows(await records(id),marker)):{};
  if(overall&&!b.items.every(x=>!!currentAnswersCache[x.record_id]))throw fail('请先完成历史对话回顾。',409);
  const op=String(req.body?.operation_id||'');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(op))throw fail('保存编号无效');
  const key=root(id)+'/answers/'+op+'.json',old=await read(key);
  if(old){if(String(old.attempt_id||'')!==attempt||String(old.schema_version)!==REVIEW_SCHEMA||old.record_id!==record_id||JSON.stringify(old.answers)!==JSON.stringify(answers))throw fail('保存编号冲突，请刷新。',409);return old;}
  return write(key,{participant_id:id,session_id:'W10',attempt_id:attempt,administered_session_id:(await research.getSettings()).active_session_id,record_id,source_session_id:item?.source_session_id||null,user_message_id:item?.user_message_id||null,assistant_message_id:item?.assistant_message_id||null,answers,operation_id:op,saved_at:new Date().toISOString(),schema_version:REVIEW_SCHEMA,skipped_fields:item&&answers.actions===undefined?['actions']:[],is_test:!ids.includes(id)});
 }));
 // Explicit teacher refresh appends newly recovered questions; never deletes existing banks or answer objects.
 router.post('/design-review-admin/refresh/:id',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.params.id);if(!ids.includes(id))throw fail('请指定正式学生编号（S01—S30）');
  const b=await bank(id,{refresh:true}),a=currentAnswers(await surveyRecords(id));return {participant_id:id,total:b.items.length,answered:b.items.filter(x=>a[x.record_id]).length,overall_complete:!!a[OVERALL_ID],reference_expected:b.reference_expected,reference_revision:b.reference_revision,pending_extra_count:b.pending_extra_items?.length||0,unresolved_answer_count:b.unresolved_answer_ids?.length||0,coverage:b.coverage};
 }));
 // Only S04/S05 may be reopened, by an authenticated teacher. Repeat clicks are idempotent.
 router.get('/design-review-admin/retake/:id',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.params.id);if(!retakeIds.has(id))throw fail('仅允许 S04、S05 重测',403);
  return retakeStatus(id);
 }));
 router.post('/design-review-admin/retake/:id',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.params.id);
  if(!retakeIds.has(id))throw fail('仅允许 S04、S05 重测',403);
  if(req.body?.confirm!=='REOPEN COMMON RECALL')throw fail('请确认原答卷保留归档并重新作答');
  if(await readRetake(id))return retakeStatus(id);
  const [b,ref,rows]=await Promise.all([readExistingBank(id),readReference(),readRows(root(id)+'/answers/')]);
  if(!b?.items?.length||b.bank_revision!=='20261212-v6'||(ref&&(b.reference_revision!==ref.revision||b.items.length!==ref.counts[id].eligible)))throw fail('原始题库尚未核对，请先核实题库',409);
  if(!rows.length)throw fail('未找到原始答卷，请核实存储环境',409);
  await write(retakePath(id),{participant_id:id,attempt_id:retakeId(id),opened_at:new Date().toISOString(),reason:'教师确认原答卷无效，整份重测',original_answer_count:rows.length,bank_revision:b.bank_revision,reference_revision:b.reference_revision||''});
  if(!(await readRetake(id)))throw Error('Retake marker not confirmed');
  return retakeStatus(id);
 }));
 // Independent read-only export of the common two-question survey, never the supported-only rewrites.
 router.get('/design-review-admin/common-survey/:id',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.params.id);
  if(!ids.includes(id))throw fail('请指定正式学生编号（S01—S30）');
  const [b,answerRows,raw,chat,orientation,person,reference,marker]=await Promise.all([readExistingBank(id),readRows(root(id)+'/answers/'),read('participants/'+id+'/sessions/W10/record.json'),read('participants/'+id+'/sessions/W10/chat/session.json'),read('participants/'+id+'/sessions/W10/orientation.json'),research.getParticipantReadOnly(id),readReference(),readRetake(id)]);
  const variant=['free','supported'].includes(raw?.ai_variant)?raw.ai_variant:chat?.started_at&&['free','supported'].includes(chat.ai_variant)?chat.ai_variant:'';
  return {participant_id:id,reference_revision:reference?.revision||'',reference_expected:reference?.counts?.[id]?.eligible??null,condition_at_time:raw?.condition_at_time||'',condition_source:raw?.condition_at_time?'W10任务记录':'W10历史组别缺少原始依据（不得以当前名单替代）',ai_variant:variant,variant_source:variant?(variant===raw?.ai_variant?'W10任务记录':'W10聊天会话'):'W10无可确认的实际AI使用模式',current_condition:['A','B'].includes(person?.condition)?person.condition:'',orientation_mode:orientation?.mode||'',bank:b,retake:marker,records:activeSurveyRows(answerRows,marker).filter(x=>!x.is_test&&String(x.schema_version)===REVIEW_SCHEMA&&validV2(x.answers,x.record_id===OVERALL_ID)),archived_records:marker?answerRows.filter(x=>x.attempt_id!==marker.attempt_id&&!x.is_test):[],raw_answer_count:answerRows.length};
 }));
 router.get('/design-review-admin/export',requireAdmin,handle(async req=>{
  const id=normalizeParticipantId(req.query?.participant_id);
  if(!ids.includes(id))throw fail('请指定正式学生编号（S01—S30）');
  return {participant_id:id,bank:await readExistingBank(id),records:await records(id),rewrites:await rewrites(id)};
 }));
}
