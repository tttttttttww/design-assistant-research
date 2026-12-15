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
const expired=r=>Number.isFinite(r.deadlineAt)&&Date.now()>=r.deadlineAt;
const active=r=>r.open&&!expired(r);
const publicQuestions=questions.map(({key,explanation,teaching,...q})=>q);
router.use('/network-lesson',(req,res,next)=>{res.setHeader('Cache-Control','no-store');if(req.method==='POST'&&(!req.is('application/json')||req.get('X-Network-Lesson')!=='1'))return res.status(403).json({error:'请求校验失败'});next()});
router.get('/network-lesson/admin',requireAdmin,wrap(async(req,res)=>{const rooms=(await Promise.all(classes.map(c=>read(roomKey(c))))).filter(Boolean);res.json({rooms:rooms.map(r=>({...r,open:active(r),expired:expired(r)})),questions,serverNow:Date.now()})}));
router.post('/network-lesson/open',requireAdmin,wrap(async(req,res)=>{const c=String(req.body.classId||''),minutes=Number(req.body.minutes??25);if(!classes.includes(c)||!Number.isInteger(minutes)||minutes<5||minutes>45)throw err('请设置5—45分钟的课堂时长');let r=await read(roomKey(c));if(r&&active(r)&&r.phase==='quiz'&&r.deadlineAt)return res.json(r);if(!r)r={classId:c,id:token(),createdAt:Date.now()};r.open=true;r.phase='quiz';r.durationMinutes=minutes;r.deadlineAt=Date.now()+minutes*60000;await write(roomKey(c),r);res.json(r)}));
router.post('/network-lesson/close',requireAdmin,wrap(async(req,res)=>{const r=await room(String(req.body.classId));r.open=false;await write(roomKey(r.classId),r);res.json(r)}));
router.post('/network-lesson/join',wrap(async(req,res)=>{if(!classes.includes(String(req.body.classId)))throw err('班级无效');const c=String(req.body.classId);const name=String(req.body.name||'').trim();if(!name||name.length>24||/[\x00-\x1f]/.test(name))throw err('请输入姓名（不超过24字）');const r=await serial(roomKey(c),async()=>{let roomData=await read(roomKey(c));if(!roomData)roomData={classId:c,id:hash(root+':'+c).slice(0,48),createdAt:Date.now()};if(!roomData.open||roomData.phase!=='quiz'||roomData.deadlineAt!=null){roomData={...roomData,open:true,phase:'quiz',deadlineAt:null,durationMinutes:null};await write(roomKey(c),roomData)}return roomData});const t=token(), id=hash(t);await write(root+'/members/'+r.id+'/'+id+'.json',{name,joinedAt:Date.now(),labVersion:3});res.json({token:t,classId:r.classId,roomId:r.id,phase:'quiz',questions:[],deadlineAt:r.deadlineAt,serverNow:Date.now()})}));
router.post('/network-lesson/teacher-trial',requireAdmin,wrap(async(req,res)=>{let r=await read(roomKey('T'));if(!r){r={classId:'T',id:token(),open:true,createdAt:Date.now()};await write(roomKey('T'),r)}const t=token(),id=hash(t);await write(root+'/members/'+r.id+'/'+id+'.json',{name:'教师试做',joinedAt:Date.now(),labVersion:3});res.json({token:t,classId:'T',roomId:r.id,questions:publicQuestions})}));
// Per-participant queue serializes overlapping requests in this runtime; normal clients submit sequentially.
const queues=new Map();
async function serial(k,fn){const old=queues.get(k)||Promise.resolve();const next=old.catch(()=>{}).then(fn);queues.set(k,next);try{return await next}finally{if(queues.get(k)===next)queues.delete(k)}}
async function identity(b){const r=await room(String(b.classId));if(!validId(b.token))throw err('请先加入课堂',401);const id=hash(b.token),m=await read(root+'/members/'+r.id+'/'+id+'.json');if(!m)throw err('课堂身份无效',401);return {r,id,m,k:root+'/submissions/'+r.id+'/'+id+'.json'}}
const result=row=>({next:row?.answers?.length||0,total:questions.length,finished:row?.answers?.length===questions.length});
router.post('/network-lesson/progress',wrap(async(req,res)=>{const {r,k}=await identity(req.body),row=await read(k);const taskDone=!!row?.taskDone||!!row?.answers?.length,phase=r.classId==='T'?'quiz':r.phase||'review';res.json({...result(row),phase,open:active(r),expired:expired(r),deadlineAt:r.deadlineAt||null,serverNow:Date.now(),taskDone,diagnosisSubmitted:Number.isInteger(row?.diagnosisChoice),labNext:row?.lab?.length||0,...(active(r)&&phase==='quiz'&&taskDone?{questions:publicQuestions}:{})})}));
const labNames=["网络侦探入门测试","诊断连通性问题","诊断网络配置问题","解释数据流动的过程","抓取数据包","分析数据包","总结分析"],labFields=[["测试与服务器的连通情况","查看本机的IP地址","跟踪显示访问目标时所经过的路径","查看本机的网络连接情况"],["连通性判断","实际ping观察","实际tracert观察"],["配置判断","实际ipconfig观察","实际netstat观察"],["步骤1","步骤2","步骤3","步骤4"],["抓包方式"],["TCP头部","TCP数据体","IP头部","IP数据体"],["HTTP整体是何种包的数据体","TCP整体是何种包的数据体","规定源地址与目的地址的头部","体现的思想"]];
const caseFields={1:['连通性判断','回复内容判断','下一步命令'],2:['配置判断','异常参数判断','处理措施']};
const caseKeys={1:['目标不可达','无法访问目标主机的提示','ipconfig'],2:['未配置默认网关','IP地址、子网掩码和默认网关','请管理员检查网络配置，恢复正确参数后再测试']};
const caseOptions={1:[['目标正常连通','目标不可达','仅凭统计无法判断且无需看回复内容'],['网站服务器的正常回复','无法访问目标主机的提示','网页内容已经成功返回'],['netstat','ipconfig','tracert']],2:[['默认网关已正确配置','未配置默认网关','默认网关就是本机IP地址','服务器的网页字体有误','未获得适用的IPv4配置','配置已经与要求一致'],['只有IP地址','只有默认网关','IP地址、子网掩码和默认网关'],['请管理员检查网络配置，恢复正确参数后再测试','直接重装浏览器','不检查配置，直接认定网站服务器损坏']]};
const labKeys=[['ping','ipconfig','tracert','netstat'],['目标不可达'],['未获得适用的IPv4配置'],['浏览器发出请求','服务器形成HTTP响应','TCP处理并添加头部、IP添加头部并转发','接收端逐层处理并显示网页'],null,['20','1460','20','1480'],['TCP','IP','IP','分层']];
const labOptions=[['ping','ipconfig','tracert','netstat'],['目标不可达','目标正常连通','仅凭统计无法判断且无需看回复内容'],['未获得适用的IPv4配置','配置已经与要求一致','服务器的网页字体有误'],['浏览器发出请求','服务器形成HTTP响应','TCP处理并添加头部、IP添加头部并转发','接收端逐层处理并显示网页'],['课件记录模拟'],null,['HTTP','TCP','IP','分层','加密','索引']];
router.post('/network-lesson/lab-task',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};const lab=row.lab||[],i=b.index;if(!Number.isInteger(i)||i<0||i>=labNames.length)throw err('任务无效');if(i<lab.length)return res.json({next:lab.length,taskDone:!!row.taskDone});if(i!==lab.length||row.taskDone)throw err('请按顺序完成实验',409);const latest=await room(r.classId);if(!active(latest)||r.classId!=='T'&&latest.phase!=='quiz')throw err('课堂未开放或时间已到',409);if(!Array.isArray(b.values)||b.values.length!==labFields[i].length||b.values.some(v=>typeof v!=='string'||!v.trim()||v.length>200))throw err('请填写本任务的全部内容');const values=b.values.map(v=>v.trim());const isCase=!!caseKeys[i]&&(m.labVersion>=3||b.caseVersion===3);const count=i===1||i===2?1:values.length;if(isCase?values.some((v,k)=>!caseOptions[i][k].includes(v)):labOptions[i]&&values.slice(0,count).some(v=>!labOptions[i].includes(v)))throw err('请使用有效选项');if(i===5&&values.some(v=>!/^\d{1,7}$/.test(v)))throw err('请输入非负整数');const keys=isCase?caseKeys[i]:labKeys[i];const marks=keys?keys.map((v,k)=>i===5?Number(values[k])===Number(v):values[k]===v||(isCase&&i===2&&k===0&&values[k]==='未获得适用的IPv4配置')):null;lab.push({index:i,values,marks,...(isCase?{caseVersion:3}:{}),submittedAt:Date.now()});row.lab=lab;if(i===1&&!isCase){row.practice=row.practice||[];row.practice[1]=values[1];row.practice[2]=values[2]}if(i===2&&!isCase){row.practice=row.practice||[];row.practice[0]=values[1];row.practice[3]=values[2]}if(lab.length===labNames.length){row.taskDone=true;row.taskCompletedAt=Date.now()}await write(k,row);res.json({next:lab.length,taskDone:!!row.taskDone})})}));
router.post('/network-lesson/diagnosis',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};if(Number.isInteger(row.diagnosisChoice))return res.json({submitted:true});const latest=await room(r.classId);if(!active(latest)||r.classId!=='T'&&latest.phase!=='quiz')throw err('课堂未开放或时间已到',409);if(!Number.isInteger(b.choice)||b.choice<0||b.choice>2)throw err('请选择一个判断');row.diagnosisChoice=b.choice;row.diagnosisCorrect=b.choice===0;row.diagnosisSubmittedAt=Date.now();await write(k,row);res.json({submitted:true})})}));
router.post('/network-lesson/task-complete',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const latest=await room(r.classId);if(!active(latest)||r.classId!=='T'&&latest.phase!=='quiz')throw err('课堂未开放或时间已到',409);const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};if(!row.taskDone){if(m.labVersion>=2||row.lab?.length)throw err('请依次完成七项实验',409);if(!Array.isArray(b.practice)||b.practice.length!==4||b.practice.some(x=>!String(x??'').trim()))throw err('请填写四项实验结果，无法操作可填未操作');row.practice=b.practice.map(x=>String(x).trim().slice(0,100));row.taskDone=true;row.taskCompletedAt=Date.now();await write(k,row)}res.json({taskDone:true,phase:r.classId==='T'?'quiz':latest.phase})})}));
router.post('/network-lesson/answer',wrap(async(req,res)=>{const b=req.body,{r,id,m,k}=await identity(b);await serial(k,async()=>{const row=await read(k)||{id,name:m.name,answers:[],correct:[],practice:[],score:0,startedAt:Date.now()};const i=b.index,v=b.choice;
if(!Number.isInteger(i)||i<0||i>=questions.length||!Number.isInteger(v)||v<0||v>=questions[i].options.length)throw err('题目或选项无效');
if(i<row.answers.length){return res.json({...result(row),locked:true})}
if(i!==row.answers.length)throw err('请按照题目顺序提交',409);
const latest=await room(r.classId);if(!active(latest))throw err('本班已封卷或时间已到',409);
if((r.classId!=='T'&&latest.phase!=='quiz')||((r.classId!=='T'||m.labVersion>=2)&&!row.taskDone&&!row.answers.length))throw err('请先完成实验',409);
if(i===0&&!row.taskDone)row.practice=Array.isArray(b.practice)?b.practice.slice(0,4).map(x=>String(x||'').slice(0,100)):[];
row.answers.push(v);row.correct.push(v===questions[i].key);row.score=row.correct.filter(Boolean).length;row.updatedAt=Date.now();if(row.answers.length===questions.length)row.submittedAt=row.updatedAt;
await write(k,row);res.json(result(row))})}));
router.post('/network-lesson/submit',wrap(async(req,res)=>{throw err('测评已改为逐题提交，请刷新课堂页面',409)}));
async function getRawResults(r){const prefix=root+'/submissions/'+r.id+'/';const keys=await storage.listObjects(prefix,500),rows=(await Promise.all(keys.map(k=>read(k.key)))).filter(Boolean).sort((a,b)=>(a.startedAt||a.submittedAt||0)-(b.startedAt||b.submittedAt||0));const members=await storage.listObjects(root+'/members/'+r.id+'/',500);const known=new Set(rows.map(x=>x.id));for(const m of members){const id=m.key.split('/').at(-1).replace(/\.json$/,'');if(!known.has(id)){const v=await read(m.key);if(v)rows.push({id,name:v.name,answers:[],correct:[],practice:[],score:0,joinedAt:v.joinedAt})}}return {room:{...r,open:active(r),expired:expired(r)},serverNow:Date.now(),joined:members.length,rows,questions}}
// Historical reporting correction: on 2026-12-14, class 2 used class 1's entry.
// The 87-record teacher export shows two non-overlapping batches (43 + 44).
// Scope this read-only reassignment to the original room and that afternoon only.
// Do not move, delete or rewrite stored answers or change student authentication.
function classOneAfternoonCorrection(r,row){
  const t=row.joinedAt||row.startedAt||row.lab?.[0]?.submittedAt||0;
  return r.classId==='1'&&r.createdAt===1797213667481&&
    t>=1797220800000&&t<1797228000000; // 12:00–14:00 China time
}
async function getResults(c){
  if(c!=='1'&&c!=='2')return getRawResults(await room(c));
  const r1=await read(roomKey('1'));
  if(c==='1'){
    if(!r1)throw err('老师尚未开放本班',404);
    const d=await getRawResults(r1);
    const rows=d.rows.filter(row=>!classOneAfternoonCorrection(r1,row));
    return {...d,rows,joined:d.joined-(d.rows.length-rows.length)};
  }
  const r2=await read(roomKey('2'));
  const d2=r2?await getRawResults(r2):null;
  const source=r1&&r1.createdAt===1797213667481?await getRawResults(r1):null;
  const moved=source?source.rows.filter(row=>classOneAfternoonCorrection(r1,row)):[];
  if(!d2&&!moved.length)throw err('老师尚未开放本班',404);
  // A reporting-only room allows the existing teacher board and CSV to display
  // the corrected class even when no physical class-2 room was created.
  const base=d2||{room:{...source.room,classId:'2',open:false},serverNow:Date.now(),joined:0,rows:[],questions};
  const ids=new Set(base.rows.map(row=>row.id));
  const extra=moved.filter(row=>!ids.has(row.id));
  return {...base,joined:base.joined+extra.length,rows:[...base.rows,...extra].sort((a,b)=>(a.joinedAt||a.startedAt||0)-(b.joinedAt||b.startedAt||0))};
}
router.get('/network-lesson/results/:classId',requireAdmin,wrap(async(req,res)=>res.json(await getResults(req.params.classId))));
router.get('/network-lesson/download/:classId',requireAdmin,wrap(async(req,res)=>{const d=await getResults(req.params.classId),q=d.questions;const quote=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';const rows=[['姓名','正确题数','已答题数','完成状态',...q.map(x=>'第'+x.lesson+'课 Q'+x.id+' '+x.q),'ipconfig','ping','tracert','netstat','故障判断答案','故障判断正误',...labNames.flatMap((n,i)=>[...labFields[i].map(k=>'任务'+(i+1)+' '+k),'任务'+(i+1)+' 自动判定',...(caseFields[i]?[...caseFields[i].map(k=>'任务'+(i+1)+' 案例 '+k),'任务'+(i+1)+' 案例自动判定']:[])])],...d.rows.map(r=>[r.name,r.score,r.answers.length,r.answers.length===q.length?'完成':d.room.expired?'超时未完成':'未完成',...q.map((x,i)=>r.correct[i]===undefined?'未答':(r.correct[i]?'正确：':'错误：')+x.options[r.answers[i]]),...Array.from({length:4},(_,i)=>r.practice?.[i]||''),Number.isInteger(r.diagnosisChoice)?['DNS域名解析','本机未联网','显示器故障'][r.diagnosisChoice]:'未答',r.diagnosisCorrect===true?'正确':r.diagnosisCorrect===false?'错误':'未答',...labNames.flatMap((_,i)=>{const a=r.lab?.[i];const isCase=a?.caseVersion===3,mark=a?(a.marks?a.marks.filter(Boolean).length+'/'+a.marks.length:'已提交模拟操作'):'未答';return [...labFields[i].map((__,k)=>isCase?'':a?.values[k]||''),isCase?'':mark,...(caseFields[i]?[...caseFields[i].map((__,k)=>isCase?a.values[k]||'':''),isCase?mark:'']:[])]})])];res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="network-class-'+d.room.classId+'.csv"');res.send('\uFEFF'+rows.map(a=>a.map(quote).join(',')).join('\r\n'))}));
export default router;
