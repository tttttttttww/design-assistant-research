import {usageQuestion,actionQuestion,overallQuestion,OVERALL_ID,validV2} from './design-review-model.js';
const $=id=>document.getElementById(id);
const button=$('commonRecallDownload'),dayInput=$('commonRecallDate'),status=$('commonRecallStatus');
const shanghaiDay=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
dayInput.value=shanghaiDay(new Date());
const headers=['学生编号','W10历史组别','W10实际AI模式','施测课次','北京时间日期','记录类型','来源课次','记录ID','学生原始提问','AI原始回复','使用方式代码(从0开始)','使用方式','处理行为代码(从0开始)','处理行为','处理行为是否跳答','未求助原因代码(从0开始)','未求助原因','提交时间UTC','答卷操作ID','题库来源'];
const labels=(q,indices)=>Array.isArray(indices)?indices.map(i=>q.options[i]).join('；'):'';
const quote=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
async function get(id){let last;for(let i=0;i<2;i++){try{const r=await fetch('/express/api/design-review-admin/common-survey/'+id,{credentials:'same-origin',cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok||d.participant_id!==id||!Array.isArray(d.records))throw Error(d.error||'请求失败 '+r.status);return d}catch(e){last=e}}throw last}
function toRows(d,day){
 const latest=new Map(),items=new Map((d.bank?.items||[]).map(x=>[x.record_id,x]));
 for(const r of d.records){if(shanghaiDay(r.saved_at)!==day||!validV2(r.answers,r.record_id===OVERALL_ID))continue;
  const old=latest.get(r.record_id);if(!old||String(old.saved_at)<=String(r.saved_at))latest.set(r.record_id,r)}
 return [...latest.values()].map(r=>{
  const a=r.answers,item=items.get(r.record_id),overall=r.record_id===OVERALL_ID;
  return [d.participant_id,d.condition_at_time,d.ai_variant,r.administered_session_id||'',day,overall?'整体未求助原因':'逐条AI回复回忆',r.source_session_id||item?.source_session_id||'',r.record_id,item?.prompt||'',item?.reply||'',overall?'':a.usage,overall?'':usageQuestion.options[a.usage],overall?'':a.actions?.join(';')??'',overall?'':labels(actionQuestion,a.actions),overall?'':a.actions===undefined?'是':'否',overall?a.non_use.join(';'):'',overall?labels(overallQuestion,a.non_use):'',r.saved_at,r.operation_id,item?.source||''];
 });
}
button.onclick=async()=>{
 const day=dayInput.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(day)){status.textContent='请选择日期';return}
 button.disabled=true;dayInput.disabled=true;const rows=[],failed=[],students=new Set();let processed=0;
 try{
  for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在读取 '+id+'（'+processed+'/30）';try{const d=await get(id),r=toRows(d,day);if(r.length){rows.push(...r);students.add(id)}}catch(e){failed.push(id)}processed++;}
  if(!rows.length){status.textContent='所选日期没有读取到有效答卷。'+(failed.length?' 读取失败：'+failed.join('、')+'；不能视为没有答卷。':'');return}
  const csv='\uFEFF'+[headers,...rows].map(r=>r.map(quote).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='AI求助后行为回忆调查-'+day+(failed.length?'-部分读取':'')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  status.textContent='已生成CSV：'+students.size+'名学生，'+rows.length+'条作答记录（含整体原因）。'+(failed.length?' 以下学生读取失败，导出为部分数据：'+failed.join('、'):' 已核查全部30个正式编号。');
 }finally{button.disabled=false;dayInput.disabled=false}
};
