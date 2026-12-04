import express from 'express';
import * as workshop from '../services/workshopService.js';
import {FORMS,canonicalAssessment,publicForm} from '../config/workshopAssessment.js';
import {inspectPresence} from '../services/archivePresence.js';
import { requireAdmin } from '../middleware/auth.js';
import { researchService as research } from '../services/researchService.js';
import { storageService as storage } from '../services/storageService.js';
import { SESSIONS,getSessionConfig } from '../config/researchConfig.js';
import { validateParticipantId,normalizeParticipantId } from '../utils/validators.js';
const router=express.Router();
router.use('/evidence-studio',requireAdmin,(req,res,next)=>{res.setHeader('Cache-Control','no-store');next()});
const wrap=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){console.error('evidence-studio',e);res.status(e.status||503).json({error:'读取失败，不能据此判断没有记录。'})}};
function context(req,res){const id=normalizeParticipantId(req.params.id),sid=String(req.params.sid||'').toUpperCase(),config=getSessionConfig(sid);if(!validateParticipantId(id)||!config){res.status(400).json({error:'编号或课次无效'});return null}return {id,sid,config}}
function validImage(p,id,sid){if(typeof p!=='string'||p.split('/').some(x=>!x||x==='.'||x==='..')||!/\.(png|jpg|jpeg|webp)$/i.test(p))return false;return p.startsWith('uploads/'+id+'/'+sid+'/')||p.startsWith('participants/'+id+'/sessions/'+sid+'/workshop-v1/files/')}
const imageUrl=(id,sid,p)=>'/express/api/admin/evidence-studio/'+id+'/'+sid+'/image?key='+encodeURIComponent(p);

// Read the existing protected snapshot without restoring or writing any object.
async function snapshotRoot(sid){
 if(!['W1','W2','W3'].includes(sid))return null;
 const meta=await research.protectedPreW4SnapshotInfo();
 if(!meta)return null;
 if(!/^protected-snapshots\/pre-w4-[0-9TZ-]+$/.test(String(meta.prefix||'')))throw Error('Invalid protected snapshot prefix');
 return meta.prefix+'/raw/';
}
async function snapshotObjects(root,id,sid){
 if(!root)return {data:[],images:[]};
 const [data,images]=await Promise.all([storage.listObjects(root+'participants/'+id+'/sessions/'+sid+'/'),storage.listObjects(root+'uploads/'+id+'/'+sid+'/')]);
 return {data:data.map(x=>x.key.slice(root.length)),images:images.map(x=>x.key.slice(root.length)).filter(k=>validImage(k,id,sid))};
}
async function readSnapshot(root,id,sid,config){
 const {data,images}=await snapshotObjects(root,id,sid);
 const base='participants/'+id+'/sessions/'+sid+'/',errors=[];
 const read=async key=>{try{const raw=await storage.getObject(root+key);if(raw==null)throw Error('Missing snapshot object');return JSON.parse(raw)}catch{errors.push(key);return null}};
 const records=data.includes(base+'record.json')?await read(base+'record.json'):null;
 const readList=async prefix=>{const keys=data.filter(k=>k.startsWith(base+prefix)&&k.endsWith('.json')).sort(),out=[];for(let i=0;i<keys.length;i+=5)out.push(...(await Promise.all(keys.slice(i,i+5).map(read))).filter(Boolean));return out};
 const [messages,revisions,events]=await Promise.all([readList('chat/messages/'),readList('revisions/'),readList('events/')]);
 const labels=Object.fromEntries((config.artifacts||[]).map(a=>[a.key,a.label])),fields=Object.fromEntries((config.fields||[]).map(a=>[a.key,a.label]));
 const url=p=>imageUrl(id,sid,p)+'&source=snapshot';
 const groups={};for(const p of images){const parts=p.split('/');if(parts.length!==5||parts[3]==='chat')continue;const key=parts[3];(groups[key]??={key,label:labels[key]||key,versions:[]}).versions.push({unknown:true,image:url(p),id:parts[4]})}
 const linked=new Set();
 const chat=messages.map(m=>({id:m.message_id,role:m.role,content:m.content,at:m.created_at,images:(Array.isArray(m.attachments)?m.attachments:[]).filter(a=>images.includes(a.file_path)).map(a=>{linked.add(a.file_path);return url(a.file_path)})}));
 const unlinked=images.filter(p=>p.split('/')[3]==='chat'&&!linked.has(p));if(unlinked.length)groups.snapshot_chat={key:'snapshot_chat',label:'未关联对话的聊天原图',versions:unlinked.map(p=>({unknown:true,image:url(p),id:p.split('/').at(-1)}))};
 return {id,sid,source:'snapshot',available:!!(data.length||images.length),readErrors:errors.length?['安全快照部分对象']:[],groups:Object.values(groups),messages:chat,taskFields:Object.entries(records?.text_fields||{}).filter(([,v])=>v!=null&&String(v).trim()).map(([key,value])=>({label:fields[key]||key,value})),revisions:revisions.map(r=>({field:fields[r.field_key]||r.field_key,text:r.text??r.new_text??'',at:r.created_at||r.at||''})),events:events.map(r=>({type:r.type,at:r.at}))};
}

router.get('/evidence-studio/catalog',wrap(async(req,res)=>res.json({sessions:SESSIONS.filter(s=>!s.hidden_from_platform).map(s=>({id:s.id,title:s.title,actual_lesson:s.actual_lesson??s.order,archived:!!s.archived}))})));
async function readExistingWorks(id,sid,record=null){
 const errors=[];let versions={};try{versions=await research.getArtifactVersions(id,sid,record)}catch{errors.push('作品版本索引')}
 const known=new Set(Object.values(versions).flatMap(v=>v.map(x=>x.file_path)));
 try{const uploads=await storage.listObjects('uploads/'+id+'/'+sid+'/');
 for(const row of uploads){const p=row.key,parts=p.split('/');if(parts.length!==5||parts[3]==='chat'||known.has(p)||!validImage(p,id,sid))continue;const key=parts[3];(versions[key]??=[]).push({file_path:p,file_name:parts[4],version_no:null,original_order_unknown:true,kind:'unindexed_legacy_image'});known.add(p)}
 }catch{errors.push('上传原图')}
 return {versions,errors};
}

// Read a small batch of the class gallery. Do not fetch chat logs or modify records.
router.get('/evidence-studio/class-works/:sid',wrap(async(req,res)=>{
const sid=String(req.params.sid||'').toUpperCase(),config=getSessionConfig(sid),start=Number(req.query.start||0);
if(!config||config.archived||!Number.isInteger(start)||start<0||start>=30)return res.status(400).json({error:'课次或读取位置无效'});
const ids=Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0')).slice(start,start+3);
const labels=Object.fromEntries((config.artifacts||[]).map(a=>[a.key,a.label]));
const rows=await Promise.all(ids.map(async id=>{try{
const {versions,errors}=await readExistingWorks(id,sid);
return {id,status:errors.length?'partial':'read',readErrors:errors,groups:Object.entries(versions||{}).map(([key,list])=>({key,label:labels[key]||({workshop_design:'作品图纸',workshop_work:'实物作品'}[key])||key,versions:list.map(v=>({version:v.original_order_unknown?null:v.version_no??null,unknown:!!v.original_order_unknown,note:v.change_note||'',at:v.uploaded_at||v.saved_at||'',image:validImage(v.file_path,id,sid)?imageUrl(id,sid,v.file_path):''}))}))};
}catch{return {id,status:'read_error',groups:[]}}}));
res.json({rows,next:start+ids.length<30?start+ids.length:null});
}));
router.get('/evidence-studio/class-index/:sid',wrap(async(req,res)=>{
 const sid=String(req.params.sid||'').toUpperCase(),config=getSessionConfig(sid),start=Number(req.query.start||0);
 if(!config||!Number.isInteger(start)||start<0||start>=30)return res.status(400).json({error:'课次或读取位置无效'});
 const ids=Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0')).slice(start,start+3);
 let root=null,snapshotError=false;try{root=await snapshotRoot(sid)}catch{snapshotError=true}
 const rows=await Promise.all(ids.map(async id=>{
  const prefix='participants/'+id+'/sessions/'+sid+'/',upload='uploads/'+id+'/'+sid+'/',archive='historical-archive-v1/index/'+sid+'/'+id+'/';
  const results=await Promise.allSettled([storage.getObject(prefix+'record.json'),storage.listObjects(prefix),storage.listObjects(upload),storage.listObjects(archive)]);
  let record=null,invalid=false;try{if(results[0].status==='fulfilled'&&results[0].value)record=JSON.parse(results[0].value)}catch{invalid=true}
  const list=i=>results[i].status==='fulfilled'?results[i].value.map(x=>x.key):[];
  const found=inspectPresence({record,keys:list(1).map(k=>k.slice(prefix.length)),uploads:list(2),imports:list(3)});
  let snapshot=false,backupError=snapshotError;try{if(root){const b=await snapshotObjects(root,id,sid);snapshot=b.data.some(k=>/\/(record\.json|chat\/messages\/|revisions\/|events\/|artifact-versions\/)/.test(k))||b.images.length>0}}catch{backupError=true}
  return {id,...found,snapshot,status:invalid||backupError||results.some(x=>x.status==='rejected')?'partial':'read'};
 }));
 res.json({rows,next:start+ids.length<30?start+ids.length:null});
}));
router.get('/evidence-studio/:id/:sid',wrap(async(req,res)=>{const c=context(req,res);if(!c)return;const {id,sid,config}=c;
const readErrors=[];const sources=await Promise.allSettled([research.getSessionRecord(id,sid),research.getMessages(id,sid),research.getEvents(id,sid),research.getRevisions(id,sid),readExistingWorks(id,sid)]);const names=['任务文字','AI对话','行为记录','修改记录','作品'];const fallback=[{},[],[],[],{versions:{},errors:[]}];const [record,messages,events,revisions,works]=sources.map((r,i)=>{if(r.status==='fulfilled')return r.value;readErrors.push(names[i]);return fallback[i]});
const versions=works.versions;readErrors.push(...works.errors);
const modules={},moduleErrors=[];if(sid==='W9'){const names=['portfolio','review','vote','improve','reflection','assessment','final'];const out=await Promise.allSettled(names.map(name=>workshop.rows({id},name)));out.forEach((r,i)=>{if(r.status==='fulfilled')modules[names[i]]=r.value;else moduleErrors.push(names[i])});}
const assessmentViews=Array.isArray(modules.assessment)?FORMS.map(f=>{const result=canonicalAssessment(modules.assessment,f);return {form:publicForm(f),record:result.record,attempt_id:result.attempt_id,reopen_count:result.reopen_count}}):null;
const labels=Object.fromEntries((config.artifacts||[]).map(a=>[a.key,a.label])),fields=Object.fromEntries((config.fields||[]).map(f=>[f.key,f.label]));
const groups=Object.entries(versions).map(([key,list])=>({key,label:labels[key]||({workshop_design:'作品图纸',workshop_work:'实物作品'}[key])||key,versions:list.map(v=>({id:v.version_id||v.operation_id||v.file_name,version:v.original_order_unknown?null:v.version_no??null,kind:v.kind||'',unknown:!!v.original_order_unknown,at:v.uploaded_at||v.saved_at||'',note:v.change_note||'',source:v.change_source||'',refs:[...new Set([...(Array.isArray(v.ai_message_ids)?v.ai_message_ids:[]),v.ai_message_id].filter(Boolean))],image:validImage(v.file_path,id,sid)?imageUrl(id,sid,v.file_path):''}))}));
res.json({id,sid,title:config.title,started:record.started_at||'',submitted:record.submitted_at||'',variant:record.ai_variant||'',readErrors,modules,moduleErrors,assessmentViews,taskFields:Object.entries(record.text_fields||{}).filter(([,v])=>v!==null&&v!==undefined&&String(v).trim()!=='').map(([key,value])=>({label:fields[key]||key,value})),groups,messages:messages.map(m=>({id:m.message_id,at:m.created_at,role:m.role,content:m.content,images:(m.attachments||[]).filter(a=>validImage(a.file_path,id,sid)).map(a=>imageUrl(id,sid,a.file_path)),route:m.agent_route||'',scaffold:m.scaffold_type||'',triggered:m.scaffold_triggered,parse:m.route_parse_status||''})),events:events.map(e=>({at:e.at,type:e.type})),revisions:revisions.map(r=>({at:r.created_at||r.at||'',field:fields[r.field_key]||r.field_key||'',text:r.text??r.new_text??'',prior:r.previous_text??'',ref:r.last_ai_message_id||''}))})}));
router.get('/evidence-studio/:id/:sid/snapshot',wrap(async(req,res)=>{const c=context(req,res);if(!c)return;const root=await snapshotRoot(c.sid);if(!root)return res.json({available:false});res.json(await readSnapshot(root,c.id,c.sid,c.config));}));
router.get('/evidence-studio/:id/:sid/image',wrap(async(req,res)=>{const c=context(req,res);if(!c)return;const key=req.query.key;if(!validImage(key,c.id,c.sid))return res.status(400).end();const root=req.query.source==='snapshot'?await snapshotRoot(c.sid):'';if(req.query.source==='snapshot'&&!root)return res.status(404).end();const data=await storage.getObjectBuffer((root||'')+key);if(!data)return res.status(404).end();res.type(key.split('.').at(-1)).send(data)}));
export default router;
