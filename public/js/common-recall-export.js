import {usageQuestion,actionQuestion,overallQuestion,OVERALL_ID,validV2} from './design-review-model.js';
const $=id=>document.getElementById(id);
const button=$('commonRecallDownload'),dayInput=$('commonRecallDate'),status=$('commonRecallStatus');
const shanghaiDay=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
dayInput.value=shanghaiDay(new Date());
const allDates=$('commonRecallAllDates'),refreshButton=$('commonRecallRefresh');
const referencePanel=document.createElement('section');
referencePanel.className='notice';
referencePanel.style.margin='12px 0';
referencePanel.innerHTML='<strong>历史对话Excel核对基准</strong><p class="small">导入原始实验AI对话xlsx（实验组B、对照组A两个工作表）。文件只存入当前研究的私有云存储，不写入公开仓库。学生必答范围以已上传Excel有效问答为准，已答保留；云端未匹配记录及作答单独存档，待核实。已导入的文件无需再次上传。</p><div class="row" style="flex-wrap:wrap;gap:8px"><input type="file" id="recallReferenceFile" accept=".xlsx" aria-label="原始AI对话Excel"><button class="btn secondary" type="button" id="recallReferenceUpload">导入Excel并更新全班题库</button></div><p id="recallReferenceStatus" role="status" aria-live="polite" class="small">正在检查Excel基准…</p>';
status.before(referencePanel);
const referenceStatus=$('recallReferenceStatus'),referenceUpload=$('recallReferenceUpload'),referenceFile=$('recallReferenceFile');
async function referenceRequest(options={}){const r=await fetch('/express/api/design-review-admin/reference-workbook',{credentials:'same-origin',cache:'no-store',...options});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'请求失败 '+r.status);return d;}
let baselineTotal=null;
const showReference=d=>{baselineTotal=d.configured===false?null:Number(d.eligible);referenceStatus.textContent=d.configured===false?'尚未导入Excel基准。当前云端题库不能证明与原始Excel逐条一致。':'已导入Excel：原始记录 '+d.raw+' 条；W3—W10有效问答 '+d.eligible+' 条；非本阶段 '+d.outside+' 条；排除 '+d.excluded+' 条。覆盖30个编号。请检查题库覆盖核查表。';};
referenceRequest().then(showReference).catch(e=>{referenceStatus.textContent='Excel基准读取失败：'+e.message;});
referenceUpload.onclick=async()=>{
 const file=referenceFile.files?.[0];if(!file){referenceStatus.textContent='请先选择原始AI对话Excel。';return;}
 if(!confirm('确认以这份Excel作为历史对话核查基准？旧答卷不会删除；未匹配的云端记录暂不进入学生必答题库，原文与已有作答保留。'))return;
 referenceUpload.disabled=true;refreshButton.disabled=true;button.disabled=true;auditButton.disabled=true;
 try{const form=new FormData();form.append('workbook',file);referenceStatus.textContent='正在导入并核对Excel…';const d=await referenceRequest({method:'POST',body:form});showReference(d);referenceFile.value='';refreshButton.disabled=false;refreshButton.click();}
 catch(e){referenceStatus.textContent='导入失败：'+e.message;refreshButton.disabled=false;button.disabled=false;auditButton.disabled=false;}
 finally{referenceUpload.disabled=false;}
};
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
const pendingButton=document.createElement('button');pendingButton.type='button';pendingButton.className='btn secondary';pendingButton.textContent='下载待核实云端对话及历史作答 CSV';auditButton.after(pendingButton);
pendingButton.onclick=async()=>{
 pendingButton.disabled=true;const rows=[],failed=[];
 try{
 for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在读取待核实记录 '+id+'（'+i+'/30）';try{
 const d=await get(id),bank=d.bank;if(!bank||bank.bank_revision!=='20261212-v6'||bank.reference_revision!==d.reference_revision)throw Error('请先更新题库');
 const pending=bank.pending_extra_items||[],latest=new Map();
 for(const a of d.records){const old=latest.get(a.record_id);if(!old||String(old.saved_at)<=String(a.saved_at))latest.set(a.record_id,a);}
 for(const x of pending){const a=latest.get(x.record_id);rows.push([id,x.source_session_id,x.record_id,x.created_at,x.prompt,x.reply,x.source,x.source_ai_variant,x.review_status,a?.saved_at||'',a?JSON.stringify(a.answers):'']);}
 for(const rid of bank.unresolved_answer_ids||[]){const a=latest.get(rid);if(a)rows.push([id,a.source_session_id||'',rid,'','','','','','原题暂未关联，保留原作答',a.saved_at||'',JSON.stringify(a.answers)]);}
 }catch(e){failed.push(id);}}
 const h=['学生编号','来源课次','记录ID','原始时间','学生提问原文','AI回复原文','题库来源','原始回复AI模式','核实状态','已有作答提交时间','已有作答原始选项'];
 const csv='\uFEFF'+[h,...rows].map(r=>r.map(quote).join(',')).join('\r\n'),u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=u;a.download='AI求助后行为回忆-待核实云端记录'+(failed.length?'-部分读取':'')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1500);
 status.textContent='待核实记录已导出 '+rows.length+' 条。'+(failed.length?'读取失败或未更新：'+failed.join('、'):'全部30人读取成功。');
 }finally{pendingButton.disabled=false;}
};
const auditHeaders=['学生编号','当前名单组别（非历史回填）','W10历史组别','W10实际AI模式','W10教学活动模式','来源课次','冻结题库状态','题库生成时间','冻结题数','所选日期已答题数','全部日期已答题数','所选日期整体原因已答','全部日期整体原因已答','源记录消息数','线上候选配对数','补充资料行数','补充资料配对数','读取异常','原始答卷记录数','有效V2记录数','题库外作答数','本次排除的旧题数','Excel基准状态','Excel应有题数（本课次）','匹配已有题数','本次补入题数','未覆盖Excel题数','Excel之外的云端题数（待核实，不计必答）','待核实记录中已答数','原题暂未关联的答卷数','云端历史扫描状态','W10历史组别来源','W10实际AI模式来源'];
function auditRows(d,day){
 const items=d.bank?.items||[],cov=d.bank?.coverage||[],valid=d.records,all=new Set(valid.map(x=>x.record_id)),dated=new Set(valid.filter(x=>sameDay(x.saved_at,day)).map(x=>x.record_id)),ids=new Set(items.map(x=>x.record_id));
 const state=!d.bank?'未生成题库':d.bank.bank_revision!=='20261212-v6'?'旧题库（请刷新）':items.length?'已更新非空题库':'已更新空题库';
 const referenceState=!d.reference_revision?'未导入Excel':d.bank?.reference_revision!==d.reference_revision||d.bank?.bank_revision!=='20261212-v6'?'基准已导入、题库待更新':'已按Excel核对';
 return ['W3','W4','W5','W6','W7','W8','W9','W10'].map(sid=>{
 const sub=items.filter(x=>x.source_session_id===sid),c=cov.find(x=>x.source_session_id===sid);
 return [d.participant_id,d.current_condition,d.condition_at_time,d.ai_variant,d.orientation_mode,sid,state,d.bank?.created_at||'',d.bank?sub.length:'',d.bank?sub.filter(x=>dated.has(x.record_id)).length:'',d.bank?sub.filter(x=>all.has(x.record_id)).length:'',dated.has(OVERALL_ID)?1:0,all.has(OVERALL_ID)?1:0,c?.message_count??'',c?.candidate_pairs??'',c?.import_rows??'',c?.import_pairs??'',(c?.errors||[]).join('；'),d.raw_answer_count,valid.length,[...all].filter(x=>x!==OVERALL_ID&&!ids.has(x)).length,d.bank?.excluded_legacy_count??'',referenceState,c?.reference_count??'',c?.reference_matched??'',c?.reference_added??'',c?.reference_uncovered??'',c?.cloud_extra??'',(d.bank?.pending_extra_items||[]).filter(x=>x.source_session_id===sid&&all.has(x.record_id)).length,d.bank?.unresolved_answer_ids?.length??0,c?.cloud_scan_status||'',d.condition_source,d.variant_source];
 });
}
if(refreshButton)refreshButton.onclick=async()=>{
 refreshButton.disabled=true;button.disabled=true;auditButton.disabled=true;referenceUpload.disabled=true;if(allDates)allDates.disabled=true;dayInput.disabled=true;
 const failed=[],empty=[],mismatch=[];let total=0,answered=0,overall=0,expected=0,covered=0,extra=0,referenceStudents=0,unresolved=0;
 try{const ref=await referenceRequest();showReference(ref);}catch(e){referenceStatus.textContent='Excel基准读取失败：'+e.message;}
 async function refreshOne(id){let last;for(let attempt=0;attempt<3;attempt++){try{const r=await fetch('/express/api/design-review-admin/refresh/'+id,{method:'POST',credentials:'same-origin',cache:'no-store'}),d=await r.json();if(!r.ok||d.participant_id!==id)throw Error(d.error||'读取失败');return d;}catch(e){last=e;}}throw last;}
 try{
 for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');status.textContent='正在更新 '+id+'（'+i+'/30）';
 try{const d=await refreshOne(id);total+=d.total;unresolved+=Number(d.unresolved_answer_count||0);answered+=d.answered;overall+=Number(!!d.overall_complete);if(d.reference_revision){referenceStudents++;expected+=Number(d.reference_expected||0);const c=d.coverage||[],count=c.reduce((n,x)=>n+Number(x.reference_count||0),0),ok=c.reduce((n,x)=>n+Number(x.reference_matched||0)+Number(x.reference_added||0),0);covered+=ok;extra+=c.reduce((n,x)=>n+Number(x.cloud_extra||0),0);if(count!==d.reference_expected||ok!==d.reference_expected||d.total!==d.reference_expected)mismatch.push(id)}if(!d.total)empty.push(id)}catch(e){failed.push(id)}}
 status.textContent='更新结束：'+(30-failed.length)+'/30人，题库共'+total+'条，已答'+answered+'条；总体原因已答'+overall+'人。'+(empty.length?'无可配对记录（需核对原始数据）：'+empty.join('、')+'。':'')+(failed.length?'读取失败（不是零记录）：'+failed.join('、')+'。':'')+(referenceStudents?' Excel覆盖 '+covered+'/'+(baselineTotal??expected)+' 条；待核实云端记录 '+extra+' 条（不计入必答）；原题暂未关联的历史答卷 '+unresolved+' 条。'+(mismatch.length?'覆盖不一致：'+mismatch.join('、')+'。':''):' 未导入Excel或未完成基准核对。')+(referenceStudents===30&&failed.length===0&&mismatch.length===0&&baselineTotal!==null&&covered===baselineTotal&&total===baselineTotal?' 必答题库覆盖校验通过。':' 必答题库尚未通过全班覆盖校验。')+' 建议下载题库覆盖核查。';
 }finally{refreshButton.disabled=false;button.disabled=false;auditButton.disabled=false;referenceUpload.disabled=false;if(allDates)allDates.disabled=false;dayInput.disabled=!!allDates?.checked;}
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
