// W9 classroom candidate. Append-only task data; legacy records remain read-only.
import {randomUUID,createHash} from 'node:crypto';
import {storageService as storage} from './storageService.js';
import {researchService as research} from './researchService.js';
import {isAllowedParticipant,isTestParticipant} from '../utils/validators.js';
import {assessmentComplete} from '../config/workshopAssessment.js';
export const SID='W9';
export const IDS=Array.from({length:30},(_,i)=>`S${String(i+1).padStart(2,'0')}`);
export const STEPS=['empathize','define','ideate','prototype','test'];
export const DECISIONS=['直接采纳','调整后采纳','不采纳','暂时无法决定'];
export const AI_CHOICES=['已采纳并尝试','调整后采纳','未采纳','准备尝试','还没有决定','仅解释或澄清，无需处理'];
export const MODULES=['portfolio','review','vote','improve','reflection','assessment','practice'];
export const err=(message,status=400)=>Object.assign(new Error(message),{status});
export const now=()=>new Date().toISOString();
export const clean=(v,n=600)=>String(v??'').trim().slice(0,n);
export const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export async function read(key){const raw=await storage.getObject(key);if(raw==null)return null;try{return JSON.parse(raw)}catch{throw err('保存记录无法解析，请老师检查存储。',503)}}
export async function write(key,value){await storage.putObject(key,JSON.stringify(value));return value;}
const controlKey='class-workshop/v1/W9/control.json';
const testRoot='teacher-workshop-tests/v1/W9';
export const base=(ctx)=>ctx.test?`${testRoot}/${ctx.token}`:`participants/${ctx.id}/sessions/W9/workshop-v1`;
export const scope=(ctx)=>ctx.test?`test:${ctx.token}`:'formal';
// Test controls are per token, never read or update the formal control object.
function testDefaults(ctx){const roster=IDS.filter(isAllowedParticipant);return {review_mode:'online',assessment_only:false,vote_state:'open',roster,vote_cards:roster.filter(id=>id!==ctx.id).slice(0,6).map(id=>({student_id:id,title:`${id} · 试用示例作品`}))};}
export async function control(ctx=null){if(ctx?.test){await testContext(ctx.token);const c=await read(`${base(ctx)}/control.json`);return {...testDefaults(ctx),...c};}const c=await read(controlKey);return {review_mode:'online',assessment_only:true,vote_state:'not_open',roster:IDS.filter(isAllowedParticipant),vote_cards:[],...c};}
export async function setTestControl(ctx,patch){if(!ctx?.test)throw err('仅教师试用可设置',403);const verified=await testContext(ctx.token);if(verified.id!==ctx.id)throw err('测试编号不匹配',403);const c=await control(verified);const next={...c};
 if(patch.review_mode!==undefined){if(!['online','onsite'].includes(patch.review_mode))throw err('互评模式无效');next.review_mode=patch.review_mode;}
 if(patch.assessment_only!==undefined){if(typeof patch.assessment_only!=='boolean')throw err('测评状态无效');next.assessment_only=patch.assessment_only;}
 if(patch.vote_state!==undefined){if(!['not_open','open','closed'].includes(patch.vote_state))throw err('投票状态无效');next.vote_state=patch.vote_state;}
 return write(`${base(verified)}/control.json`,{...next,updated_at:now()});
}
export async function setControl(patch){
 const c=await control();const next={...c};
 if(patch.review_mode!==undefined){if(!['online','onsite'].includes(patch.review_mode))throw err('互评模式无效');next.review_mode=patch.review_mode;}
 if(patch.assessment_only!==undefined)next.assessment_only=Boolean(patch.assessment_only);
 // Attendance list can be set once, before any assignment/ballot is made.
 if(patch.roster!==undefined){const roster=[...new Set(patch.roster)].sort();if(roster.length<4||roster.some(x=>!IDS.includes(x)||!isAllowedParticipant(x)))throw err('至少4个有效正式学生编号');if(c.assignment_frozen||c.vote_state!=='not_open')throw err('互评分配已固定，不可再修改名单');next.roster=roster;}
 if(patch.freeze_assignment===true)next.assignment_frozen=true;
 if(patch.vote_action==='open'){
  if(c.vote_state!=='not_open')throw err('投票已开放或结束，不能重新设定候选名单');
  const cards=(await Promise.all(next.roster.map(async id=>{const p=await latest({id},'portfolio');return p?.complete?p:null;}))).filter(Boolean);
  if(cards.length<2)throw err('至少两份已保存且完整的作品才能开放投票');
  next.vote_cards=cards.map(publicCard);next.vote_state='open';next.assignment_frozen=true;next.vote_opened_at=now();
 }else if(patch.vote_action==='close'){if(c.vote_state!=='open')throw err('投票尚未开放');next.vote_state='closed';next.vote_closed_at=now();}
 return write(controlKey,{...next,updated_at:now()});
}
export async function createTest(id){if(!IDS.includes(id)&&!isTestParticipant(id))throw err('编号无效');const token=randomUUID();await write(`${testRoot}/${token}/meta.json`,{id,created_at:now(),active:true});return {id,test:true,token};}
export async function testContext(token){if(!uuid(token))throw err('测试会话无效',403);const m=await read(`${testRoot}/${token}/meta.json`);if(!m?.active)throw err('测试会话已经结束，请重新创建',409);return {id:m.id,test:true,token};}
export async function resetTest(ctx){if(!ctx.test)throw err('禁止重置正式数据',403);const k=`${base(ctx)}/meta.json`;const meta=await read(k);await write(k,{...meta,active:false,reset_at:now()});return createTest(ctx.id);}
// Immutable operations keyed by request UUID. Local timeout/retry uses the same UUID.
async function objects(prefix){const items=await storage.listObjects(prefix,10000);if(items.length>=10000)throw err('记录数量达到读取上限，请分段导出',503);return items;}
export async function rows(ctx,module){const prefix=`${base(ctx)}/${module}/`;const items=await objects(prefix);const keys=items.filter(x=>x.key.endsWith('.json')),data=[];for(let i=0;i<keys.length;i+=8){const batch=await Promise.all(keys.slice(i,i+8).map(async x=>{const r=await read(x.key);if(!r)throw err('记录索引存在但无法读取，请重试',503);return r;}));data.push(...batch);}return data.sort((a,b)=>String(a.saved_at||'').localeCompare(String(b.saved_at||''))||String(a.operation_id||'').localeCompare(String(b.operation_id||'')));}
export async function latest(ctx,module){const data=await rows(ctx,module);return data.at(-1)||null;}
export async function save(ctx,module,operation,data){if(!uuid(operation))throw err('保存编号无效，请重试');const key=`${base(ctx)}/${module}/${operation}.json`;const prior=await read(key);if(prior)return prior;return write(key,{...data,participant_id:ctx.id,session_id:SID,is_test:!!ctx.test,operation_id:operation,saved_at:now()});}
export function assignments(id,roster){const i=roster.indexOf(id);if(i<0)return [];const n=roster.length;return [1,Math.floor(n/3)+1,Math.floor(2*n/3)+1].map(x=>roster[(i+x)%n]).filter((v,j,a)=>v!==id&&a.indexOf(v)===j);}
export function targets(ctx,c){if(ctx.test)return c.roster.filter(x=>x!==ctx.id).slice(0,3);if(isTestParticipant(ctx.id))return [];return assignments(ctx.id,c.roster);}
const oldKeys={W8:{design:['l08_design_versions','w8_design_version'],work:['l08_showcase_photo','w8_prototype_versions','w8_v2_photo']},W7:{design:['l07_design_version','w9_design_version'],work:['l07_prototype_overview','w9_prototype_overview','w9_prototype_versions']},W6:{design:['l06_design_version'],work:['l06_prototype_versions']}};
const safeImage=(id,sid,k,v)=>{if(!v?.file_name||!v?.file_path||!/^[-\w.]+\.(?:jpe?g|png|webp)$/i.test(v.file_name)||v.file_path!==`uploads/${id}/${sid}/${k}/${v.file_name}`)return null;return {ref:v.file_path,session_id:sid,artifact_key:k,file_name:v.file_name,version_no:v.version_no??null,uploaded_at:v.uploaded_at||'',url:`/express/api/image/${id}/${sid}/${k}/${encodeURIComponent(v.file_name)}`};};
export async function history(id){const candidates={design:[],work:[]};let oldSteps={};const warnings=[];
 const data=await Promise.all(['W8','W7','W6'].map(async sid=>{
  try{const [r,items]=await Promise.all([read(`participants/${id}/sessions/${sid}/record.json`),objects(`participants/${id}/sessions/${sid}/artifact-versions/`)]);const metadata={};const known=new Set([...oldKeys[sid].design,...oldKeys[sid].work]);
   const relevant=items.filter(x=>known.has(x.key.split('/').at(-2)));for(let i=0;i<relevant.length;i+=6){const batch=await Promise.all(relevant.slice(i,i+6).map(x=>read(x.key)));for(const v of batch)if(v?.artifact_key){(metadata[v.artifact_key]??=[]).push(v);}}
   return {sid,r,metadata};
  }catch(e){warnings.push(`${sid}历史记录读取异常：${e.message}`);return {sid,r:null,metadata:{}};}
 }));
 for(const {sid,r,metadata} of data){if(sid==='W8'&&r)for(const k of STEPS){const v=clean(r.text_fields?.[`l08_dt_${k}`]);if(v)oldSteps[k]=v;}
  for(const kind of ['design','work'])for(const k of oldKeys[sid][kind]){const a=[...(r?.artifact_versions?.[k]||[]),...(metadata[k]||[])];if(r?.artifacts?.[k])a.push(r.artifacts[k]);for(const v of a.filter(v=>v?.kind!=='progress')){const image=safeImage(id,sid,k,v);if(image&&!candidates[kind].some(x=>x.ref===image.ref))candidates[kind].push(image);}}
 }
 for(const k of ['design','work'])candidates[k].sort((a,b)=>String(b.uploaded_at).localeCompare(String(a.uploaded_at))||Number(b.session_id.slice(1))-Number(a.session_id.slice(1))||Number(b.version_no||0)-Number(a.version_no||0));return {candidates,oldSteps,warnings};
}
export async function images(ctx,kind){return (await rows(ctx,`images/${kind}`)).map((x,i)=>({...x,display_version:i+1}));}
export async function availableImages(ctx,kind,hist=null){return [...(await images(ctx,kind)).reverse(),...(hist||await history(ctx.id)).candidates[kind]];}
export async function findImage(ctx,kind,ref,hist=null){return (await availableImages(ctx,kind,hist)).find(x=>x.ref===ref)||null;}
export function publicCard(p){return {student_id:p.participant_id,title:p.title,steps:p.steps,design:p.design,work:p.work,portfolio_id:p.operation_id,saved_at:p.saved_at};}
export async function savePortfolio(ctx,op,body){const h=await history(ctx.id);const steps=Object.fromEntries(STEPS.map(k=>[k,clean(body.steps?.[k],300)]));const title=clean(body.title,100);const design=await findImage(ctx,'design',body.design_ref,h);const work=await findImage(ctx,'work',body.work_ref,h);const complete=!!(title&&design&&work&&STEPS.every(k=>steps[k]));return save(ctx,'portfolio',op,{title,steps,design,work,complete});}
export async function reviewList(ctx){const data=await rows(ctx,'review');return Object.values(Object.fromEntries(data.map(x=>[x.to,x])));}
export async function reviewReceived(ctx,c){if(ctx.test||isTestParticipant(ctx.id))return [];const authors=c.roster.filter(id=>assignments(id,c.roster).includes(ctx.id));const groups=await Promise.all(authors.map(id=>reviewList({id})));return groups.flat().filter(r=>r.to===ctx.id);}
// Same candidate-excerpt segmentation as v12.5.4. This is NOT a formal behavioral code.
export function adviceParts(content){const raw=String(content||'').trim();if(!raw)return [];const listed=raw.split(/\n(?=\s*(?:[-*•]|(?:\d{1,2}[.、)]))\s+)/).map(t=>t.trim()).filter(Boolean);if(listed.length>=2)return listed.slice(0,12).map(t=>t.slice(0,450));const sentences=(raw.match(/[^。！？；;\n]+[。！？；;\n]?/g)||[]).map(t=>t.trim()).filter(t=>t.length>=6);if(sentences.length>=2)return sentences.slice(0,12).map(t=>t.slice(0,450));return [raw.slice(0,450)];}
export function adviceBank(messages){return messages.filter(m=>m.role==='assistant'&&m.message_id&&String(m.content||'').trim()).flatMap(m=>adviceParts(m.content).map((excerpt,part_index)=>({message_id:m.message_id,part_index,excerpt})));}
export const WORKSHOP_AI_CONTEXT='本节是辅助绘画装置设计思维工作坊：整理真实五步设计记录、观察并评价同伴作品、依据真实意见进行自主改进和检验。学生自己观察、判断、评价和决定是否修改。AI仅提供正常知识、方法、比较、判断依据和必要学习帮助；不替学生填写作品档案、同伴评价、测评答案、投票决定或编造测试结果。';
export async function snapshot(ctx){const prefix=base(ctx)+'/';const items=await objects(prefix);const wanted=new Set(['portfolio','review','vote','improve','reflection','assessment','final','practice']);const grouped={};const relevant=items.filter(x=>{const rel=x.key.slice(prefix.length).split('/');return rel.length===2&&wanted.has(rel[0])&&rel[1].endsWith('.json');});for(let i=0;i<relevant.length;i+=8){const batch=await Promise.all(relevant.slice(i,i+8).map(async x=>{const row=await read(x.key);if(!row)throw err('任务记录索引存在但内容无法读取',503);return [x.key.slice(prefix.length).split('/')[0],row];}));for(const [k,row] of batch)(grouped[k]??=[]).push(row);}for(const a of Object.values(grouped))a.sort((x,y)=>String(x.saved_at||'').localeCompare(String(y.saved_at||''))||String(x.operation_id||'').localeCompare(String(y.operation_id||'')));return grouped;}
export async function check(ctx,c,{verifyReflection=false,data=null}={}){const d=data||await snapshot(ctx);const p=d.portfolio?.at(-1),reviews=Object.values(Object.fromEntries((d.review||[]).map(x=>[x.to,x]))),vote=d.vote?.at(-1),improve=d.improve?.at(-1),reflection=d.reflection?.at(-1),assessment=d.assessment?.at(-1);let reflectionComplete=!!reflection?.complete;if(verifyReflection&&reflectionComplete){const messages=ctx.test?await rows(ctx,'chat'):await research.getMessages(ctx.id,SID);const bank=adviceBank(messages);reflectionComplete=bank.length?bank.every(item=>reflection.answers?.some(x=>x.message_id===item.message_id&&x.part_index===item.part_index&&x.reason)):!!reflection.no_history_reason;}const practice=ctx.test?!!d.practice?.at(-1):!!(await research.getOrientation(ctx.id,SID))?.completed_at;const expected=targets(ctx,c);return {practice:!!practice,portfolio:!!p?.complete,review:expected.length===3&&expected.every(id=>reviews.some(r=>r.to===id&&r.suggestion)),vote:!!vote?.submitted,improve:!!improve?.complete,reflection:reflectionComplete,assessment:assessmentComplete(d.assessment)};}
export function orderCards(cards,id){return [...cards].sort((a,b)=>createHash('sha256').update(`${id}|${a.student_id}`).digest('hex').localeCompare(createHash('sha256').update(`${id}|${b.student_id}`).digest('hex')));}
export async function officialVoteResults(c){const votes=await Promise.all(c.roster.map(id=>latest({id},'vote')));const counts=Object.fromEntries(c.vote_cards.map(x=>[x.student_id,0]));for(const vote of votes.filter(x=>x?.submitted))for(const id of vote.choices||[])if(id in counts)counts[id]++;return {voters:votes.filter(x=>x?.submitted).length,counts};}
