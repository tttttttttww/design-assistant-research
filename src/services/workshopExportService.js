// Read-only export of original stored AI messages; never invent empty records on read failure.
import {storageService as storage} from './storageService.js';
import {getSessionConfig} from '../config/researchConfig.js';
import {IDS,read,err} from './workshopService.js';
export function exportIds(participant='',batchStart=null){
 if(participant&&!IDS.includes(participant))throw err('仅允许正式学生编号');
 if(batchStart!==null&&batchStart!==undefined){if(participant||!['string','number'].includes(typeof batchStart)||!/^\d+$/.test(String(batchStart))||Number(batchStart)%5!==0||Number(batchStart)>=IDS.length)throw err('导出批次无效');return IDS.slice(Number(batchStart),Number(batchStart)+5);}
 return participant?[participant]:IDS;
}
export async function messageInventory(sid,participant='',batchStart=null){
 if(!getSessionConfig(sid))throw err('课次无效');
 const ids=exportIds(participant,batchStart);const inventory=[];
 for(let i=0;i<ids.length;i+=5){const batch=await Promise.all(ids.slice(i,i+5).map(async id=>{
  try{const items=await storage.listObjects(`participants/${id}/sessions/${sid}/chat/messages/`,10000);if(items.length>=10000)throw err('达到读取上限');return {id,items:items.filter(x=>x.key.endsWith('.json')),status:'ok'};}catch(e){return {id,items:[],status:'error',error:e.message};}
 }));inventory.push(...batch);}
 return inventory;
}
export async function readChatExport(sid,participant='',batchStart=null){
 const inventory=await messageInventory(sid,participant,batchStart);const errors=inventory.filter(x=>x.status==='error').map(x=>({id:x.id,error:x.error}));const messages=[];
 for(const row of inventory){for(let i=0;i<row.items.length;i+=8){const batch=await Promise.all(row.items.slice(i,i+8).map(async item=>{try{const m=await read(item.key);if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.role!=='string'||!m.role.trim()||typeof m.content!=='string')throw err('对象为空或缺少消息角色/文本字段');return {...m,source_object_key:item.key};}catch(e){errors.push({id:row.id,key:item.key,error:e.message});return null;}}));messages.push(...batch.filter(Boolean));}}
 messages.sort((a,b)=>String(a.participant_id||'').localeCompare(String(b.participant_id||''))||Number(a.message_index||0)-Number(b.message_index||0)||String(a.source_object_key).localeCompare(String(b.source_object_key)));
 return {session_id:sid,storage_namespace:storage.describe().root_prefix,participant_filter:participant||(batchStart==null?'ALL':exportIds('',batchStart).join(',')),messages,errors,indexed_objects:inventory.reduce((n,r)=>n+r.items.length,0),students:inventory.map(r=>({id:r.id,indexed_objects:r.status==='ok'?r.items.length:null,status:r.status,error:r.error||''}))};
}
export function chatCsv(rows){const headers=['participant_id','course_session_id','message_index','message_id','role','content','created_at','interaction_id','conversation_id','chat_id','bot_id','model','ai_variant','prompt_version','task_context','agent_route','scaffold_triggered','scaffold_type','route_parse_status','attachments','source_object_key'];const c=v=>{let s=v==null?'':typeof v==='object'?JSON.stringify(v):String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};return '\uFEFF'+[headers.join(','),...rows.map(r=>headers.map(h=>c(r[h])).join(','))].join('\r\n');}
