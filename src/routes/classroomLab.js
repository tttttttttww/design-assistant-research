import express from 'express';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { storageService as storage } from '../services/storageService.js';
import { requireAdmin } from '../middleware/auth.js';
import { cozeService } from '../services/cozeService.js';

const router=express.Router(), root='classroom-lab-v1', now=()=>Date.now();
const secret=()=>randomBytes(24).toString('hex'), digest=s=>createHash('sha256').update(String(s)).digest('hex');
const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===64&&b.length===64&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const clean=(x,n=160)=>String(x??'').trim().slice(0,n);
const idOK=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const roomKey=id=>root+'/'+id+'/room.json';
const memberKey=(id,mid)=>root+'/'+id+'/members/'+mid+'.json';
const read=async k=>{const s=await storage.getObject(k);return s?JSON.parse(s):null};
const write=(k,v)=>storage.putObject(k,JSON.stringify(v));
const wrap=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){if(!e.status)console.error('classroom-lab',e);res.status(e.status||503).json({error:e.status?e.message:'课堂存储暂不可用，请重试。'})}};
router.use('/classroom-lab',(req,res,next)=>{res.setHeader('Cache-Control','no-store');if(req.method==='POST'&&(req.get('X-Classroom-Lab')!=='1'||!req.is('application/json')))return res.status(403).json({error:'请求校验失败'});next()});
async function room(id){if(!idOK(id))throw fail('课堂编号无效');const r=await read(roomKey(id));if(!r)throw fail('课堂不存在',404);if(r.expiresAt<now())throw fail('课堂已过期',410);return r}
async function member(req,r){const token=String(req.get('X-Lab-Token')||'');if(!/^[a-f0-9]{48}$/.test(token))throw fail('请先加入课堂',401);const mid=digest(token).slice(0,32);const m=await read(memberKey(r.id,mid));if(!m||!equal(m.tokenHash,digest(token)))throw fail('课堂身份无效',401);return m}
const studentRoom=r=>({id:r.id,title:r.title,tasks:r.tasks,stage:r.stage,paused:r.paused,notice:r.notice,timerEnd:r.timerEnd,vote:r.vote?{id:r.vote.id,question:r.vote.question,options:r.vote.options,open:r.vote.open}:null,rev:r.rev,expiresAt:r.expiresAt});
const own=(m,r)=>({label:m.label,status:m.stage===r.stage?m.status:'working',vote:m.vote?.id===r.vote?.id?m.vote?.choice:null});
async function snapshot(r){const keys=await storage.listObjects(root+'/'+r.id+'/members/',200);const rows=(await Promise.all(keys.map(k=>read(k.key)))).filter(Boolean).map(m=>({id:m.id,label:m.label,lastSeen:m.lastSeen,online:now()-m.lastSeen<35000,stage:m.stage,status:m.stage===r.stage?m.status:'working',vote:m.vote?.id===r.vote?.id?m.vote?.choice:null}));rows.sort((a,b)=>a.label.localeCompare(b.label));const counts=r.vote?r.vote.options.map((label,i)=>({label,count:rows.filter(m=>m.vote===i).length})):[];return {room:studentRoom(r),rows,summary:{joined:rows.length,online:rows.filter(x=>x.online).length,done:rows.filter(x=>x.status==='done').length,help:rows.filter(x=>x.status==='help').length,voted:counts.reduce((s,x)=>s+x.count,0)},counts,serverTime:now()}}
router.post('/classroom-lab/rooms',requireAdmin,wrap(async(req,res)=>{const title=clean(req.body.title,80),tasks=Array.isArray(req.body.tasks)?req.body.tasks.map(x=>clean(x,100)).filter(Boolean).slice(0,12):[];if(!title||!tasks.length)throw fail('请填写课堂名称和至少一项任务');const code=secret(),id=randomUUID().replace(/-/g,'');const r={id,title,tasks,stage:0,paused:false,notice:'',timerEnd:null,vote:null,rev:1,joinHash:digest(code),expiresAt:now()+8*3600000};await write(roomKey(id),r);res.json({id,code,room:studentRoom(r)})}));
router.get('/classroom-lab/rooms/:id/admin',requireAdmin,wrap(async(req,res)=>res.json(await snapshot(await room(req.params.id)))));
router.post('/classroom-lab/rooms/:id/control',requireAdmin,wrap(async(req,res)=>{const r=await room(req.params.id),b=req.body||{};if(b.rev!==r.rev)throw fail('课堂指令已更新，请刷新再操作',409);
switch(b.action){
case 'stage':if(!Number.isInteger(b.stage)||b.stage<0||b.stage>=r.tasks.length)throw fail('任务无效');r.stage=b.stage;break;
case 'pause':if(typeof b.paused!=='boolean')throw fail('状态无效');r.paused=b.paused;break;
case 'notice':r.notice=clean(b.notice,300);break;
case 'timer':if(!Number.isInteger(b.seconds)||b.seconds<0||b.seconds>3600)throw fail('计时范围为0–3600秒');r.timerEnd=b.seconds?now()+b.seconds*1000:null;break;
case 'vote':{if(r.vote?.open)throw fail('请先结束当前投票',409);const q=clean(b.question,200),options=Array.isArray(b.options)?b.options.map(x=>clean(x,80)).filter(Boolean):[];if(!q||options.length<2||options.length>6||new Set(options).size!==options.length)throw fail('请填写题目及2–6个不同选项');r.vote={id:randomUUID(),question:q,options,open:true};break}
case 'closeVote':if(!r.vote?.open)throw fail('没有正在进行的投票');r.vote.open=false;break;
default:throw fail('未知指令');
}r.rev++;await write(roomKey(r.id),r);res.json(await snapshot(r))}));
router.post('/classroom-lab/rooms/:id/join',wrap(async(req,res)=>{const r=await room(req.params.id);if(!equal(r.joinHash,digest(req.body.code)))throw fail('邀请链接无效',403);const label=clean(req.body.label,12);if(!/^T(?:0[1-9]|[1-9][0-9])$/.test(label))throw fail('请输入测试编号 T01–T99（不要使用真实姓名）');const keys=await storage.listObjects(root+'/'+r.id+'/members/',200);if(keys.length>=99)throw fail('课堂人数已达上限',409);const token=secret(),mid=digest(token).slice(0,32);const m={id:mid,label,tokenHash:digest(token),lastSeen:now(),stage:r.stage,status:'working',vote:null};await write(memberKey(r.id,mid),m);res.json({token,room:studentRoom(r),me:own(m,r),serverTime:now()})}));
router.get('/classroom-lab/rooms/:id/student',wrap(async(req,res)=>{const r=await room(req.params.id),m=await member(req,r);res.json({room:studentRoom(r),me:own(m,r),serverTime:now()})}));
router.post('/classroom-lab/rooms/:id/student',wrap(async(req,res)=>{const r=await room(req.params.id),m=await member(req,r),b=req.body||{};m.lastSeen=now();
if(b.action==='status'){if(r.paused||b.stage!==r.stage)throw fail('课堂已暂停或任务已切换',409);if(!['working','done','help'].includes(b.status))throw fail('状态无效');m.stage=r.stage;m.status=b.status}
else if(b.action==='vote'){if(r.paused||!r.vote?.open||b.voteId!==r.vote.id)throw fail('投票尚未开放、已结束或课堂暂停',409);if(!Number.isInteger(b.choice)||b.choice<0||b.choice>=r.vote.options.length)throw fail('选项无效');if(m.vote?.id===r.vote.id)throw fail('本轮已投票',409);m.vote={id:r.vote.id,choice:b.choice}}
else if(b.action!=='heartbeat')throw fail('未知操作');
await write(memberKey(r.id,m.id),m);res.json({room:studentRoom(r),me:own(m,r),serverTime:now()})}));
router.post('/classroom-lab/rooms/:id/ai-summary',requireAdmin,wrap(async(req,res)=>{if(process.env.CLASSROOM_LAB_AI!=='1')throw fail('AI分析尚未启用。请先确认测试环境的Coze配置，再设置 CLASSROOM_LAB_AI=1。',409);const r=await room(req.params.id),s=await snapshot(r);
// Explicit server-side read-only tool. Only aggregate counts go to Coze, never names, labels, votes by person, or research records.
const data={joined:s.summary.joined,online:s.summary.online,done:s.summary.done,help:s.summary.help,voted:s.summary.voted,task_number:r.stage+1,vote_counts:s.counts.map(x=>x.count)};
const result=await cozeService.sendMessage({participantId:'classroom-lab-'+r.id,sessionId:randomUUID(),courseSessionId:'CLASSROOM_LAB',message:'你是教师课堂助手。以下为独立测试课堂的实时汇总数据。只根据数据给出简短教学建议，不能推断学习能力、真实成绩或个体表现：'+JSON.stringify(data),variant:'free'});res.json({answer:result.assistant_message,source:data})}));
export default router;
