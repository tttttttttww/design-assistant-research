import express from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { storageService as storage } from '../services/storageService.js';
import { requireAdmin } from '../middleware/auth.js';
import { questions } from '../config/networkLessonQuestions.js';
const router=express.Router(), root='network-lesson-20261214-v2';
const hash=s=>createHash('sha256').update(String(s)).digest('hex');
const token=()=>randomBytes(24).toString('hex');
const validId=s=>/^[a-f0-9]{48}$/.test(String(s));
const read=async k=>{const x=await storage.getObject(k);return x?JSON.parse(x):null};
const write=(k,v)=>storage.putObject(k,JSON.stringify(v));
const err=(m,status=400)=>Object.assign(new Error(m),{status});
const wrap=f=>async(req,res)=>{try{await f(req,res)}catch(e){if(!e.status)console.error('network-lesson',e);res.status(e.status||503).json({error:e.status?e.message:'课堂存储暂不可用，请重试。'})}};
const classes=['1','2','3','4'];
const roomKey=c=>root+'/rooms/'+c+'.json';
const room=async c=>{if(![...classes,'T'].includes(c))throw err('班级无效');const r=await read(roomKey(c));if(!r)throw err('老师尚未开放本班',404);return r};
const publicQuestions=questions.map(({key,explanation,teaching,...q})=>q);
router.use('/network-lesson',(req,res,next)=>{res.setHeader('Cache-Control','no-store');if(req.method==='POST'&&(!req.is('application/json')||req.get('X-Network-Lesson')!=='1'))return res.status(403).json({error:'请求校验失败'});next()});
router.get('/network-lesson/admin',requireAdmin,wrap(async(req,res)=>{const rooms=(await Promise.all(classes.map(c=>read(roomKey(c))))).filter(Boolean);res.json({rooms,questions})}));
router.post('/network-lesson/open',requireAdmin,wrap(async(req,res)=>{const c=String(req.body.classId||'');if(!classes.includes(c))throw err('班级无效');let r=await read(roomKey(c));if(!r)r={classId:c,id:token(),open:true,phase:'review',createdAt:Date.now()};else {r.open=true;r.phase=r.phase||'review'}await write(roomKey(c),r);res.json(r)}));
router.post('/network-lesson/phase',requireAdmin,wrap(async(req,res)=>{const c=String(req.body.classId),p=String(req.body.phase);if(!classes.includes(c)||!['review','tasks','quiz'].includes(p))throw err('课堂阶段无效');const r=await room(c);if(!r.open)throw err('请先开放本班',409);const stages=['review','tasks','quiz'],old=r.phase||'review';if(stages.indexOf(p)<stages.indexOf(old)||stages.indexOf(p)>stages.indexOf(old)+1)throw err('请按课堂顺序开放',409);r.phase=p;await write(roomKey(c),r);res.json(r)}));
router.post('/network-lesson/close',requireAdmin,wrap(async(req,res)=>{const r=await room(String(req.body.classId));r.open=false;await write(roomKey(r.classId),r);res.json(r)}));
router.post('/network-lesson/join',wrap(async(req,res)=>{if(!classes.includes(String(req.body.classId)))throw err('班级无效');const r=await room(String(req.body.classId));if(!r.open)throw err('本班尚未开放或已经结束',403);const name=String(req.body.name||'').trim();if(!name||name.length>24||/[\x00-\x1f]/.test(name))throw err('请输入姓名（不超过24字）');const t=token(), id=hash(t);await write(root+'/members/'+r.id+'/'+id+'.json',{name,joinedAt:Date.now()});res.json({token:t,classId:r.classId,roomId:r.id,phase:r.phase||'review',questions:[]})}));
router.post('/network-lesson/teacher-trial',requireAdmin,wrap(async(req,res)=>{let r=await read(roomKey('T'));if(!r){r={classId:'T',id:token(),open:true,createdAt:Date.now()};await write(roomKey('T'),r)}const t=token(),id=hash(t);await write(root+'/members/'+r.id+'/'+id+'.json',{name:'教师试做',joinedAt:Date.now()});res.json({token:t,classId:'T',roomId:r.id,questions:publicQuestions})}));
// Per-participant queue serializes overlapping requests in this runtime; normal clients submit sequentially.
const queues=new Map();
async function serial(k,fn){const old=queues.get(k)||Promise.resolve();const next=old.catch(()=>{}).then(fn);queues.set(k,next);try{return await next}finally{if(queues.get(k)===next)queues.delete(k)}}
async function identity(b){const r=await room(String(b.classId));if(!validId(b.token))throw err('请先加入课堂',401);const id=hash(b.token),m=await read(root+'/members/'+r.id+'/'+id+'.json');if(!m)throw err('课堂身份无效',401);return {r,id,m,k:root+'/submissions/'+r.id+'/'+id+'.json'}}
const result=row=>({next:row?.answers?.length||0,total:questions.length,finished:row?.answers?.length===questions.length});
router.post('/network-lesson/progress',wrap(async(req,res)=>{const {r,k}=await identity(req.body),row=await read(k);const taskDone=!!row?.taskDone||!!row?.answers?.length,phase=r.classId==='T'?'quiz':r.phase||'review';res.json({...result(row),phase,open:r.open,taskDone,...(r.open&&phase==='quiz'&&(taskDone||r.classId==='T')?{questions:publicQuestions}:{})})}));
router.post('/network-lesson/task-complete',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const latest=await room(r.classId);if(!latest.open||r.classId!=='T'&&!['tasks','quiz'].includes(latest.phase))throw err('实验尚未开放',409);const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};if(!row.taskDone){if(!Array.isArray(b.practice)||b.practice.length!==4||b.practice.some(x=>!String(x??'').trim()))throw err('请填写四项实验结果，无法操作可填未操作');row.practice=b.practice.map(x=>String(x).trim().slice(0,100));row.taskDone=true;row.taskCompletedAt=Date.now();await write(k,row)}res.json({taskDone:true,phase:r.classId==='T'?'quiz':latest.phase})})}));
router.post('/network-lesson/answer',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};const i=b.index,v=b.choice;
if(!Number.isInteger(i)||i<0||i>=questions.length||!Number.isInteger(v)||v<0||v>=questions[i].options.length)throw err('题目或选项无效');
if(i<row.answers.length){return res.json({...result(row),locked:true})}
if(i!==row.answers.length)throw err('请按照题目顺序提交',409);
const latest=await room(r.classId);if(!latest.open)throw err('本班已封卷',409);
if(r.classId!=='T'&&(latest.phase!=='quiz'||(!row.taskDone&&!row.answers.length)))throw err('请先完成实验并等待测试开放',409);
if(i===0&&!row.taskDone)row.practice=Array.isArray(b.practice)?b.practice.slice(0,4).map(x=>String(x||'').slice(0,100)):[];
row.answers.push(v);row.correct.push(v===questions[i].key);row.score=row.correct.filter(Boolean).length;row.updatedAt=Date.now();if(row.answers.length===questions.length)row.submittedAt=row.updatedAt;
await write(k,row);res.json(result(row))})}));
router.post('/network-lesson/submit',wrap(async(req,res)=>{throw err('测评已改为逐题提交，请刷新课堂页面',409)}));
async function getResults(c){const r=await room(c),prefix=root+'/submissions/'+r.id+'/';const keys=await storage.listObjects(prefix,500),rows=(await Promise.all(keys.map(k=>read(k.key)))).filter(Boolean).sort((a,b)=>(a.startedAt||a.submittedAt||0)-(b.startedAt||b.submittedAt||0));const members=await storage.listObjects(root+'/members/'+r.id+'/',500);return {room:r,joined:members.length,rows,questions}}
router.get('/network-lesson/results/:classId',requireAdmin,wrap(async(req,res)=>res.json(await getResults(req.params.classId))));
router.get('/network-lesson/download/:classId',requireAdmin,wrap(async(req,res)=>{const d=await getResults(req.params.classId),q=d.questions;const quote=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';const rows=[['姓名','正确题数','已答题数','完成状态',...q.map(x=>'第'+x.lesson+'课 Q'+x.id+' '+x.q),'ipconfig','ping','tracert','netstat'],...d.rows.map(r=>[r.name,r.score,r.answers.length,r.answers.length===q.length?'完成':'未完成',...q.map((x,i)=>r.correct[i]===undefined?'未答':(r.correct[i]?'正确：':'错误：')+x.options[r.answers[i]]),...Array.from({length:4},(_,i)=>r.practice?.[i]||'')])];res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="network-class-'+d.room.classId+'.csv"');res.send('\uFEFF'+rows.map(a=>a.map(quote).join(',')).join('\r\n'))}));
export default router;
