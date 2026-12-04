import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {requireAdmin} from '../middleware/auth.js';
import {storageService as storage} from '../services/storageService.js';
import {SESSIONS} from '../config/researchConfig.js';
import {classify,assignment,validAssignment,sidToActual,TYPE_LABELS} from '../services/historyArchive.js';
const router=express.Router(),root='historical-archive-v1';
router.use('/history-archive',requireAdmin,(req,res,next)=>{res.setHeader('Cache-Control','no-store');next()});
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,fieldSize:1024*1024,fields:8,files:1}});
const hash=x=>createHash('sha256').update(x).digest('hex');
const err=(message,status=400)=>Object.assign(new Error(message),{status});
const wrap=f=>async(req,res)=>{try{await f(req,res)}catch(e){console.error('history archive',e);res.status(e.status||503).json({error:e.status?e.message:'归档读取或保存失败，请重试；原始研究记录未修改。'})}};
const pathOK=p=>typeof p==='string'&&p.length<=500&&!p.startsWith('/')&&!p.includes('\\')&&!p.split('/').some(x=>!x||x==='.'||x==='..')&&!/[\x00-\x1f]/.test(p);
const ext=p=>p.split('.').at(-1).toLowerCase();
function checkWorkbook(b){
 let p=b.length-22;while(p>=Math.max(0,b.length-65557)&&b.readUInt32LE(p)!==0x06054b50)p--;if(p<0||p+22>b.length||b.readUInt32LE(p)!==0x06054b50)throw err('XLSX结构无效');
 const count=b.readUInt16LE(p+10);let off=b.readUInt32LE(p+16),total=0;if(count>2000||b.readUInt16LE(p+4)||b.readUInt16LE(p+6))throw err('XLSX目录超限');
 for(let i=0;i<count;i++){
 if(off+46>b.length||b.readUInt32LE(off)!==0x02014b50)throw err('XLSX目录无效');const flags=b.readUInt16LE(off+8),method=b.readUInt16LE(off+10),size=b.readUInt32LE(off+20),out=b.readUInt32LE(off+24),local=b.readUInt32LE(off+42);
 total+=out;if(total>50*1024*1024||out>16*1024*1024||flags&1||![0,8].includes(method)||local+30>b.length||b.readUInt32LE(local)!==0x04034b50)throw err('XLSX解压体积或结构超限');
 const start=local+30+b.readUInt16LE(local+26)+b.readUInt16LE(local+28);if(start+size>b.length)throw err('XLSX文件截断');
 const actual=method===0?size:inflateRawSync(b.subarray(start,start+size),{maxOutputLength:Math.max(1,out)}).length;if(actual!==out)throw err('XLSX解压大小不一致');
 off+=46+b.readUInt16LE(off+28)+b.readUInt16LE(off+30)+b.readUInt16LE(off+32);
 }
}
function parse(file,p,scheme){
 if(!file||!pathOK(p))throw err('文件路径无效');const e=ext(p),b=file.buffer;let rows=[],kind='file';
 if(['xlsx','csv'].includes(e)){
 if(e==='xlsx')checkWorkbook(b);
 const w=XLSX.read(b,{type:'buffer',sheetRows:2001,cellFormula:false,cellHTML:false,cellStyles:false});
 for(const sheet of w.SheetNames){const list=XLSX.utils.sheet_to_json(w.Sheets[sheet],{defval:'',raw:false});if(list.length>=2000||rows.length+list.length>2000)throw err('表格超过2000行，请拆分');for(const [i,row] of list.entries())rows.push({key:sheet+':'+(i+2),row})}kind='rows';
 }else if(e==='json'){
 let j;try{j=JSON.parse(b.toString('utf8'))}catch{throw err('JSON无法解析')};const a=Array.isArray(j)?j:Array.isArray(j.messages)?j.messages:Array.isArray(j.rows)?j.rows:null;
 if(a){if(a.length>2000)throw err('JSON超过2000条，请拆分');rows=a.map((r,i)=>({key:String(i+1),row:r&&typeof r==='object'&&!Array.isArray(r)?r:{value:r}}));kind='rows'}
 else if(j&&typeof j==='object'&&(j.participant_id||j.student_id||j.session_id)){rows=[{key:'1',row:j}];kind='rows'}else throw err('暂不支持该嵌套JSON结构，请转为明细表或数组');
 }else if(['png','jpg','jpeg','webp'].includes(e)){
 const ok=e==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):e==='webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':b[0]===255&&b[1]===216&&b[2]===255;if(!ok)throw err('图片格式无效');rows=[{key:'file',row:{}}];
 }else if(e==='txt')rows=[{key:'file',row:{text:b.toString('utf8')}}];else throw err('暂不支持此文件格式');
 if(!rows.length)throw err('文件没有可读取记录');
 return {kind,rows:rows.map(x=>({...x,suggestion:classify(p,x.row,scheme)}))};
}
const guard=(req,res,next)=>req.get('X-History-Archive')==='1'?next():res.status(403).json({error:'请求校验失败'});
router.get('/history-archive/catalog',wrap(async(req,res)=>res.json({sessions:SESSIONS.filter(s=>!s.hidden_from_platform&&sidToActual(s.id)).map(s=>({sid:s.id,lesson:sidToActual(s.id),title:s.title})).sort((a,b)=>a.lesson-b.lesson),types:TYPE_LABELS})));
router.post('/history-archive/preview',guard,upload.single('file'),wrap(async(req,res)=>{const x=parse(req.file,req.body.path,req.body.scheme);res.json({hash:hash(req.file.buffer),kind:x.kind,rows:x.rows.map(z=>({key:z.key,...z.suggestion,excerpt:JSON.stringify(z.row).slice(0,260)}))})}));
router.post('/history-archive/commit',guard,upload.single('file'),wrap(async(req,res)=>{
 if(req.body.confirm!=='CONFIRMED')throw err('尚未确认');
 const p=req.body.path,e=ext(p),sha=String(req.body.hash||'');if(!pathOK(p)||!['xlsx','csv','json','txt','png','jpg','jpeg','webp'].includes(e)||!/^[a-f0-9]{64}$/.test(sha))throw err('文件标识无效');
 const fileKey=root+'/files/'+sha+'.'+e;let file=req.file;
 if(!file){const b=await storage.getObjectBuffer(fileKey);if(!b)throw err('原文件尚未保存，请重新选择文件');file={buffer:b}}
 if(hash(file.buffer)!==sha)throw err('文件内容与预览不一致');
 const x=parse(file,p,req.body.scheme);
 let choices;try{choices=JSON.parse(req.body.choices)}catch{throw err('归档方案无效')};
 const offset=Number(req.body.start||0);if(!Number.isInteger(offset)||offset<0||offset>=x.rows.length||!Array.isArray(choices)||choices.length!==Math.min(25,x.rows.length-offset))throw err('归档批次无效');
 const subset=x.rows.slice(offset,offset+25),map=new Map(choices.map(a=>[a.key,assignment(a)]));if(map.size!==subset.length||subset.some(z=>!validAssignment(map.get(z.key)||{})))throw err('仍有待确认项');
 const batch=await Promise.all(subset.map(async z=>{const a=map.get(z.key),rid=hash(JSON.stringify([sha,z.key])),marker=root+'/assignments/'+sha+'/'+rid+'.json',old=await storage.getObject(marker);if(old){const v=JSON.parse(old);if(v.id!==a.id||v.sid!==a.sid||v.type!==a.type)throw err('相同原始记录已归入其他位置，请先核查冲突：'+z.key,409)}return {z,a,rid,marker}}));
 if(req.file&&!(await storage.getObjectBuffer(fileKey)))await storage.putObject(fileKey,file.buffer);
 let added=0,duplicates=0;for(let i=0;i<batch.length;i+=5)await Promise.all(batch.slice(i,i+5).map(async({z,a,rid,marker})=>{
 const key=root+'/index/'+a.sid+'/'+a.id+'/'+rid+'.json';if(await storage.getObject(key)){duplicates++}else{await storage.putObject(key,JSON.stringify({...a,key:z.key,sha,path:p,fileKey,kind:x.kind,record:z.row,source:'historical_import',scheme:req.body.scheme,imported_at:new Date().toISOString()}));added++}await storage.putObject(marker,JSON.stringify(a))
 }));
 res.json({added,duplicates,sha,next:offset+subset.length<x.rows.length?offset+subset.length:null})
}));
router.get('/history-archive/records/:sid',wrap(async(req,res)=>{
 const sid=req.params.sid,id=String(req.query.id||'');if(!sidToActual(sid)||id&&!validAssignment({id,sid,type:'other'}))throw err('课次或编号无效');const prefix=root+'/index/'+sid+'/'+(id?id+'/':'');const keys=await storage.listObjects(prefix,10000);
 const start=Number(req.query.start||0);if(!Number.isInteger(start)||start<0)throw err('分页无效');const page=keys.sort((a,b)=>a.key.localeCompare(b.key)).slice(start,start+60),rows=[];
 for(let i=0;i<page.length;i+=10){const part=await Promise.all(page.slice(i,i+10).map(async k=>{const r=await storage.getObject(k.key);if(!r)throw Error('index missing');return JSON.parse(r)}));rows.push(...part)}
 res.json({total:keys.length,next:start+60<keys.length?start+60:null,rows:rows.map(r=>({...r,url:'/express/api/admin/history-archive/file/'+r.sha+'/'+ext(r.path)}))})
}));
router.get('/history-archive/file/:sha/:ext',wrap(async(req,res)=>{const {sha,ext:e}=req.params;if(!/^[a-f0-9]{64}$/.test(sha)||!['png','jpg','jpeg','webp','xlsx','csv','json','txt'].includes(e))throw err('文件无效');const b=await storage.getObjectBuffer(root+'/files/'+sha+'.'+e);if(!b)return res.status(404).end();res.setHeader('X-Content-Type-Options','nosniff');if(!['png','jpg','jpeg','webp'].includes(e))res.attachment('historical-'+sha.slice(0,12)+'.'+e);res.type(e).send(b)}));
export default router;
