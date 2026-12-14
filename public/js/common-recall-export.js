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
const headers=['学生编号','W10历史组别','历史组别来源','当前名单组别（非历史回填）','W10实际AI模式','AI模式来源','W10教学活动模式（非AI使用证据）','施测课次','北京时间日期','记录类型','来源课次','记录ID','学生原始提问','AI原始回复','使用方式代码(从0开始)','使用方式','处理行为代码(从0开始)','处理行为','处理行为是否跳答','未求助原因代码(从0开始)','未求助原因','提交时间UTC','答卷操作ID','题库来源','原始回复AI模式（按日志）','作答批次','重测开启时间UTC'];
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
  return [d.participant_id,d.condition_at_time,d.condition_source,d.current_condition,d.ai_variant,d.variant_source,d.orientation_mode,r.administered_session_id||'',shanghaiDay(r.saved_at),overall?'整体未求助原因':'逐条AI回复回忆',r.source_session_id||item?.source_session_id||'',r.record_id,item?.prompt||'',item?.reply||'',overall?'':a.usage,overall?'':usageQuestion.options[a.usage],overall?'':a.actions?.join(';')??'',overall?'':labels(actionQuestion,a.actions),overall?'':a.actions===undefined?'是':'否',overall?a.non_use.join(';'):'',overall?labels(overallQuestion,a.non_use):'',r.saved_at,r.operation_id,item?.source||'',item?.source_ai_variant||'',r.attempt_id?'重测':'原始',d.retake?.opened_at||''];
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

// Read-only combined daily export: original chat messages and common survey answers.
const daily=document.createElement('section');
daily.className='card';daily.style.marginTop='22px';
daily.innerHTML='<h2>今日研究数据一键下载</h2><p class="small">按北京时间日期导出正式学生 S01–S30：W10及迁移任务（W11、W12）当天AI对话、两组共同的AI求助后行为回忆当天提交的有效答卷。两个独立CSV及核查说明打包为一个ZIP，不修改题库或学生记录。</p><div class="row" style="flex-wrap:wrap;align-items:end"><label>数据日期<input type="date" id="dailyResearchDate"></label><button class="btn" type="button" id="dailyResearchDownload">下载今日AI对话 + 求助后行为回忆 ZIP</button></div><p class="small" role="status" aria-live="polite" id="dailyResearchStatus"></p>';
$('wsExport').before(daily);
const dailyDate=$('dailyResearchDate'),dailyButton=$('dailyResearchDownload'),dailyStatus=$('dailyResearchStatus');
dailyDate.value=shanghaiDay(new Date());
function parseDailyCsv(raw){
 const s=raw.replace(/^\uFEFF/,''),rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
 else if(c==='"'&&!cell)quoted=true;else if(c===','){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('CSV引号未闭合');if(row.length||cell){row.push(cell);rows.push(row);}if(!rows.length)throw Error('CSV缺少表头');return rows;
}
const dailyCsv=(h,rows)=>'\uFEFF'+[h,...rows].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
// ZIP STORE format, UTF-8 filenames, CRC32; no external CDN or library.
function dailyZip(files){
 const enc=new TextEncoder(),parts=[],directory=[];let offset=0,centralSize=0;
 const table=Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
 const crc=b=>{let n=0xffffffff;for(const x of b)n=table[(n^x)&255]^(n>>>8);return (n^0xffffffff)>>>0;};
 for(const [name,content] of files){
  const nb=enc.encode(name),data=enc.encode(content),sum=crc(data),local=new Uint8Array(30+nb.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,0x21,true);l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,nb.length,true);local.set(nb,30);
  const central=new Uint8Array(46+nb.length),c=new DataView(central.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,0x21,true);c.setUint32(16,sum,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,offset,true);central.set(nb,46);
  parts.push(local,data);directory.push(central);offset+=local.length+data.length;centralSize+=central.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...directory,end],{type:'application/zip'});
}
dailyButton.onclick=async()=>{
 const day=dailyDate.value;if(!/^\d{4}-\d{2}-\d{2}$/.test(day)){dailyStatus.textContent='请选择日期。';return;}
 dailyButton.disabled=true;dailyDate.disabled=true;
 try{
  let header=null,namespace=null,unknown=0;const chats=[],recalls=[],coverage={};
  const sessions=['W10','W11','W12'];
  for(const sid of sessions){coverage[sid]=0;for(let start=0;start<30;start+=5){
   dailyStatus.textContent='正在读取 '+sid+' AI对话，第 '+(start/5+1)+'/6 批…';
   const q=new URLSearchParams({session_id:sid,batch_start:String(start),allow_empty:'1'});
   const resp=await fetch('/express/api/workshop-admin/chat.csv?'+q,{credentials:'same-origin',cache:'no-store'});
   if(!resp.ok)throw Error(sid+' 第'+(start/5+1)+'批读取失败 HTTP '+resp.status);
   const n=resp.headers.get('X-Record-Count'),ns=resp.headers.get('X-Storage-Namespace');
   if(n===null||!/^\d+$/.test(n)||!ns||!(resp.headers.get('Content-Type')||'').includes('text/csv'))throw Error('导出接口返回格式异常');
   if(namespace!==null&&namespace!==ns)throw Error('存储命名空间不一致');namespace=ns;
   const [h,...rows]=parseDailyCsv(await resp.text());
   if(rows.length!==Number(n)||rows.some(row=>row.length!==h.length))throw Error('CSV记录数量或字段不一致');
   if(header&&JSON.stringify(header)!==JSON.stringify(h))throw Error('CSV表头不一致');header=h;
   const dateIndex=h.indexOf('created_at'),idIndex=h.indexOf('participant_id');
   if(dateIndex<0||idIndex<0)throw Error('聊天CSV缺少原始时间或学生编号');
   for(const row of rows){if(!/^S(0[1-9]|[12][0-9]|30)$/.test(row[idIndex]))throw Error('读取到非正式学生编号');const d=shanghaiDay(row[dateIndex]);if(!d){unknown++;continue;}if(d===day){chats.push(row);coverage[sid]++;}}
  }}
  for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');dailyStatus.textContent='正在读取行为回忆 '+id+'（'+i+'/30）…';recalls.push(...toRows(await get(id),day));}
  const note=['数据日期（北京时间）：'+day,'读取范围：S01–S30；聊天课次 W10、W11、W12','聊天原始消息：'+chats.length+' 条（学生、AI等角色分别保留）','各课消息数：'+JSON.stringify(coverage),'无可解析时间的源消息（未纳入单日筛选）：'+unknown,'行为回忆有效答卷：'+recalls.length+' 条（含整体未求助原因；同题取该日最新有效答卷）','行为回忆只纳入当前有效题库及整体原因，不包含待核实归档或实验组专属历史求助回顾。','全部18个聊天批次及30名学生回忆接口读取成功；零记录不等于未参加。','此为只读导出，未更新题库、未修改原始数据。'].join('\r\n');
  const blob=dailyZip([['AI对话-'+day+'.csv',dailyCsv(header,chats)],['AI求助后行为回忆-'+day+'.csv','\uFEFF'+[headers,...recalls].map(row=>row.map(quote).join(',')).join('\r\n')],['导出核查说明.txt',note]]);
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='研究数据-'+day+'.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  dailyStatus.textContent='已向浏览器发出ZIP下载请求：AI消息 '+chats.length+' 条，行为回忆 '+recalls.length+' 条。'+(unknown?'另有 '+unknown+' 条原始消息时间无法识别，未计入当日，请核查。':'')+' 请打开ZIP核对。';
 }catch(e){dailyStatus.textContent='下载未完成：'+e.message+'。未生成可能不完整的ZIP，可通过原有分项下载入口重试。';}
 finally{dailyButton.disabled=false;dailyDate.disabled=false;}
};

// Teacher-only reopen controls: the two original invalid answer sets remain archived.
const retakePanel=document.createElement('section');retakePanel.className='notice';retakePanel.style.margin='12px 0';
retakePanel.innerHTML='<h3>AI求助后行为回忆 · S04 / S05 重测</h3><p class="small">仅这两名学生可重新完成原有题库及总体原因题。开启后旧答卷保留归档，不再进入正常统计导出；其他学生和历史AI对话不受影响。重复点击不会清空已完成的重测进度。</p><div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn secondary" id="recallRetake04">开启 S04 重测</button><button type="button" class="btn secondary" id="recallRetake05">开启 S05 重测</button><button type="button" class="btn ghost" id="recallRetakeStatus">刷新重测进度</button></div><p id="recallRetake04State" class="small">S04：尚未核查</p><p id="recallRetake05State" class="small">S05：尚未核查</p><div class="row" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn" id="recallRetakeDownload">下载重测后全班回忆 CSV（全部日期）</button><button type="button" class="btn ghost" id="recallRetakeArchive">下载两人原始答卷归档 CSV</button></div><p id="recallRetakeMessage" class="small" role="status" aria-live="polite">学生重新登录后进入AI求助后行为回忆；若未显示，登录学生账号后打开 <a href="/design-review.html" target="_blank" rel="noopener">回忆作答页面</a>。无需重新开放其他学习任务。</p>';
$('commonRecallExport').prepend(retakePanel);
const retakeMessage=$('recallRetakeMessage'),retakeState={};
const retakeStudents=['S04','S05'];
const retakeButton=id=>$('recallRetake'+id.slice(1));
async function retakeRequest(id,method='GET'){
 const response=await fetch('/express/api/design-review-admin/retake/'+id,{method,credentials:'same-origin',cache:'no-store',...(method==='POST'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'REOPEN COMMON RECALL'})}:{})});
 const data=await response.json().catch(()=>({}));if(!response.ok||data.participant_id!==id)throw Error(data.error||'读取失败 HTTP '+response.status);
 return data;
}
function showRetake(id,data){
 retakeState[id]=data;
 $('recallRetake'+id.slice(1)+'State').textContent=id+'：'+(data.retake?(data.complete?'重测完成':'重测已开启')+' · '+data.answered+'/'+data.total+' 条 · 总体原因'+(data.overall_complete?'已答':'未答')+' · 原记录归档 '+data.archived_count+' 条':'尚未开启重测（旧答卷尚在正常导出中）');
 retakeButton(id).textContent=data.retake?'已开启 '+id+' 重测':'开启 '+id+' 重测';retakeButton(id).disabled=!!data.retake;
}
async function readRetakeStates(){
 const errors=[];
 for(const id of retakeStudents){try{showRetake(id,await retakeRequest(id));}catch(e){delete retakeState[id];$('recallRetake'+id.slice(1)+'State').textContent=id+'：读取失败：'+e.message;errors.push(id);}}
 if(errors.length)throw Error('无法确认 '+errors.join('、')+' 的状态');
}
for(const id of retakeStudents)retakeButton(id).onclick=async()=>{
 const b=retakeButton(id);if(b.disabled||!confirm('确认 '+id+' 原回忆答卷无效，开启整份重测？旧记录会保留，但不再进入有效答卷导出。'))return;
 b.disabled=true;retakeMessage.textContent='正在开启 '+id+' 重测…';
 try{showRetake(id,await retakeRequest(id,'POST'));retakeMessage.textContent=id+' 重测已开启，请让该学生重新登录并进入回忆页面，按真实经历作答。';}
 catch(e){retakeMessage.textContent='未确认开启成功：'+e.message; b.disabled=false;}
};
$('recallRetakeStatus').onclick=async()=>{const b=$('recallRetakeStatus');b.disabled=true;try{await readRetakeStates();retakeMessage.textContent='两名学生的重测状态已更新。';}catch(e){retakeMessage.textContent=e.message;}finally{b.disabled=false;}};
$('recallRetakeDownload').onclick=async()=>{
 const b=$('recallRetakeDownload');if(button.disabled)return;b.disabled=true;
 try{await readRetakeStates();if(retakeStudents.some(id=>!retakeState[id]?.retake||!retakeState[id].complete))throw Error('请先确认 S04 和 S05 均已重测完成（含总体原因）');
 allDates.checked=true;dayInput.disabled=true;retakeMessage.textContent='两人重测均完成，正在导出全班全部日期有效答卷。旧答卷已排除，请核对下方导出状态。';await button.onclick();
 }catch(e){retakeMessage.textContent='未下载：'+e.message;}finally{b.disabled=false;}
};
$('recallRetakeArchive').onclick=async()=>{
 const b=$('recallRetakeArchive');b.disabled=true;
 try{const rows=[];for(const id of retakeStudents){const d=await get(id);if(!d.retake)throw Error(id+' 尚未开启重测，未确认归档');for(const r of d.archived_records||[])rows.push([id,r.source_session_id||'',r.record_id,r.operation_id,r.saved_at,r.administered_session_id||'',r.schema_version||'',JSON.stringify(r.answers||{}),'原答卷：教师确认无效，不纳入统计',d.retake.opened_at]);}
 const h=['学生编号','来源课次','记录ID','答卷操作ID','原提交时间UTC','施测课次','题目版本','原始作答JSON','有效性','重测开启时间UTC'];
 const url=URL.createObjectURL(new Blob(['\uFEFF'+[h,...rows].map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='S04-S05原始回忆答卷-无效归档.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);retakeMessage.textContent='已生成两人原始归档 '+rows.length+' 条，不纳入有效答卷。';
 }catch(e){retakeMessage.textContent='归档下载失败：'+e.message;}finally{b.disabled=false;}
};
readRetakeStates().catch(()=>{});
