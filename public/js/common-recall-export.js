import {usageQuestion,actionQuestion,overallQuestion,OVERALL_ID,validV2} from './design-review-model.js';
const $=id=>document.getElementById(id);
const button=$('commonRecallDownload'),dayInput=$('commonRecallDate'),status=$('commonRecallStatus');
const shanghaiDay=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
dayInput.value=shanghaiDay(new Date());
const allDates=$('commonRecallAllDates'),refreshButton=$('commonRecallRefresh');
const selectedDay=()=>allDates?.checked?'ALL':dayInput.value;
const sameDay=(value,day)=>day==='ALL'||shanghaiDay(value)===day;
const validDay=day=>day==='ALL'||/^\d{4}-\d{2}-\d{2}$/.test(day);
if(allDates){const sync=()=>{dayInput.disabled=allDates.checked;};allDates.onchange=sync;sync();}
const headers=['学生编号','W10历史组别','历史组别来源','当前名单组别（非历史回填）','W10实际AI模式','AI模式来源','W10教学活动模式（非AI使用证据）','施测课次','北京时间日期','记录类型','来源课次','记录ID','学生原始提问','AI原始回复','使用方式代码(从0开始)','使用方式','处理行为代码(从0开始)','处理行为','处理行为是否跳答','未求助原因代码(从0开始)','未求助原因','提交时间UTC','答卷操作ID','题库来源','原始回复AI模式（按日志）'];
const labels=(q,indices)=>Array.isArray(indices)?indices.map(i=>q.options[i]).join('；'):'';
const quote=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
async function get(id){let last;for(let i=0;i<2;i++){try{const r=await fetch('/express/api/design-review-admin/common-survey/'+id,{credentials:'same-origin',cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.participant_id!==id||!Array.isArray(d.records))throw Error(d.error||'请求失败 '+r.status);return d}catch(e){last=e}}throw last}
function toRows(d,day){
 const latest=new Map(),items=new Map((d.bank?.items||[]).map(x=>[x.record_id,x]));
 for(const r of d.records){if(!sameDay(r.saved_at,day)||!validV2(r.answers,r.record_id===OVERALL_ID))continue;
  if(r.record_id!==OVERALL_ID&&!items.has(r.record_id))continue;
  const old=latest.get(r.record_id);if(!old||String(old.saved_at)<=String(r.saved_at))latest.set(r.record_id,r)}
 return [...latest.values()].map(r=>{
  const a=r.answers,item=items.get(r.record_id),overall=r.record_id===OVERALL_ID;
  return [d.participant_id,d.condition_at_time,d.condition_source,d.current_condition,d.ai_variant,d.variant_source,d.orientation_mode,r.administered_session_id||'',shanghaiDay(r.saved_at),overall?'整体未求助原因':'逐条AI回复回忆',r.source_session_id||item?.source_session_id||'',r.record_id,item?.prompt||'',item?.reply||'',overall?'':a.usage,overall?'':usageQuestion.options[a.usage],overall?'':a.actions?.join(';')??'',overall?'':labels(actionQuestion,a.actions),overall?'':a.actions===undefined?'是':'否',overall?a.non_use.join(';'):'',overall?labels(overallQuestion,a.non_use):'',r.saved_at,r.operation_id,item?.source||'',item?.source_ai_variant||''];
 });
}
const auditButton=$('commonRecallAudit');
const auditHeaders=['学生编号','当前名单组别（非历史回填）','W10历史组别','W10实际AI模式','W10教学活动模式','来源课次','冻结题库状态','题库生成时间','冻结题数','所选日期已答题数','全部日期已答题数','所选日期整体原因已答','全部日期整体原因已答','源记录消息数','线上候选配对数','补充资料行数','补充资料配对数','读取异常','原始答卷记录数','有效V2记录数','题库外作答数','本次排除的旧题数'];
function auditRows(d,day){
 const items=d.bank?.items||[],cov=d.bank?.coverage||[],valid=d.records,all=new Set(valid.map(x=>x.record_id)),dated=new Set(valid.filter(x=>sameDay(x.saved_at,day)).map(x=>x.record_id)),ids=new Set(items.map(x=>x.record_id));
 const state=!d.bank?'未生成题库':d.bank.bank_revision!=='20261212-v4'?'旧题库（请刷新）':items.length?'已更新非空题库':'已更新空题库';
 return ['W3','W4','W5','W6','W7','W8','W9','W10'].map(sid=>{
 const sub=items.filter(x=>x.source_session_id===sid),c=cov.find(x=>x.source_session_id===sid);
 return [d.participant_id,d.current_condition,d.condition_at_time,d.ai_variant,d.orientation_mode,sid,state,d.bank?.created_at||'',d.bank?sub.length:'',d.bank?sub.filter(x=>dated.has(x.record_id)).length:'',d.bank?sub.filter(x=>all.has(x.record_id)).length:'',dated.has(OVERALL_ID)?1:0,all.has(OVERALL_ID)?1:0,c?.message_count??'',c?.candidate_pairs??'',c?.import_rows??'',c?.import_pairs??'',(c?.errors||[]).join('；'),d.raw_answer_count,valid.length,[...all].filter(x=>x!==OVERALL_ID&&!ids.has(x)).length,d.bank?.excluded_legacy_count??''];
 });
}
if(refreshButton)refreshButton.onclick=async()=>{
 refreshButton.disabled=true;button.disabled=true;auditButton.disabled=true;if(allDates)allDates.disabled=true;dayInput.disabled=true;
 const failed=[],empty=[];let total=0,answered=0,overall=0;
 try{
 for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在更新 '+id+'（'+i+'/30）';
 try{const r=await fetch('/express/api/design-review-admin/refresh/'+id,{method:'POST',credentials:'same-origin',cache:'no-store'}),d=await r.json();if(!r.ok||d.participant_id!==id)throw Error(d.error||'读取失败');total+=d.total;answered+=d.answered;overall+=Number(!!d.overall_complete);if(!d.total)empty.push(id)}catch(e){failed.push(id)}}
 status.textContent='更新结束：'+(30-failed.length)+'/30人，题库共'+total+'条，已答'+answered+'条；总体原因已答'+overall+'人。'+(empty.length?'无可配对记录（需核对原始数据）：'+empty.join('、')+'。':'')+(failed.length?'读取失败（不是零记录）：'+failed.join('、')+'。':'')+' 建议下载题库覆盖核查。';
 }finally{refreshButton.disabled=false;button.disabled=false;auditButton.disabled=false;if(allDates)allDates.disabled=false;dayInput.disabled=!!allDates?.checked;}
};
auditButton.onclick=async()=>{
 const day=selectedDay();if(!validDay(day)){status.textContent='请选择日期';return}
 auditButton.disabled=true;button.disabled=true;dayInput.disabled=true;if(allDates)allDates.disabled=true;if(refreshButton)refreshButton.disabled=true;const rows=[],failed=[];
 try{
 for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在核查题库 '+id+'（'+i+'/30）';try{rows.push(...auditRows(await get(id),day))}catch(e){failed.push(id);rows.push([id,'','','','','','读取失败','','','','','','','','','','',e.message])}}
 const csv='\uFEFF'+[auditHeaders,...rows].map(r=>r.map(quote).join(',')).join('\r\n');
 const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='AI求助后行为回忆-题库覆盖核查-'+day+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);
 status.textContent='题库覆盖核查已导出；'+(failed.length?'读取失败：'+failed.join('、'):'已读取全部30个正式编号')+'。未生成题库与已冻结空题库分开标记。';
 }finally{auditButton.disabled=false;button.disabled=false;dayInput.disabled=!!allDates?.checked;if(allDates)allDates.disabled=false;if(refreshButton)refreshButton.disabled=false}
};
button.onclick=async()=>{
 const day=selectedDay();if(!validDay(day)){status.textContent='请选择日期';return}
 button.disabled=true;auditButton.disabled=true;dayInput.disabled=true;if(allDates)allDates.disabled=true;if(refreshButton)refreshButton.disabled=true;const rows=[],failed=[],students=new Set();let processed=0;
 try{
  for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在读取 '+id+'（'+processed+'/30）';try{const d=await get(id),r=toRows(d,day);if(r.length){rows.push(...r);students.add(id)}}catch(e){failed.push(id)}processed++;}
  if(!rows.length){status.textContent='所选日期没有读取到有效答卷。'+(failed.length?' 读取失败：'+failed.join('、')+'；不能视为没有答卷。':'');return}
  const csv='\uFEFF'+[headers,...rows].map(r=>r.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='AI求助后行为回忆调查-'+day+(failed.length?'-部分读取':'')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  status.textContent='已生成CSV：'+students.size+'名学生，'+rows.length+'条作答记录（含整体原因）。'+(failed.length?' 以下学生读取失败，导出为部分数据：'+failed.join('、'):' 已核查全部30个正式编号。');
 }finally{button.disabled=false;auditButton.disabled=false;dayInput.disabled=!!allDates?.checked;if(allDates)allDates.disabled=false;if(refreshButton)refreshButton.disabled=false}
};
