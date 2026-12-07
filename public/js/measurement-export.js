export const kindLabel=k=>({historical_pretest:'历史前测原答卷补录（待核验）',historical_previous_assessment:'上次测评原答卷补录（非前测）',late_measurement:'其他时点教师手动录入（非前测）',supervised_retest:'学生本人课堂复测',retrospective_pretest:'回顾性测评（学生本人回忆，非真实前测）'})[k]||'未知来源';
function csvCell(v){if(v==null)return '';let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function makeCSV(data){const fields=['学生编号','测评来源','录入方式'];for(const f of data.forms){fields.push(f.id+'_施测日期',f.id+'_来源',f.id+'_版本',f.id+'_显示版本',f.id+'_状态',f.id+'_已录题数',f.id+'_录入时间',f.id+'_测量阶段',f.id+'_答卷编号',...f.items.map(i=>i.id));if(f.id==='knowledge')fields.push('知识测验总分');else fields.push('求助益处感知均分','工具性求助意图均分','执行性求助意图均分','回避性求助意图均分','工具性求助频次均分','执行性求助频次均分','回避性求助频次均分');}const dimensions=['benefit','instrumental','executive','avoidance','instrumental_frequency','executive_frequency','avoidance_frequency'];const out=[fields];for(const s of data.students){const row=[s.participant_id,kindLabel(data.kind),['supervised_retest','retrospective_pretest'].includes(data.kind)?'学生本人作答（教师监督）':'教师手动录入'];for(const f of data.forms){const r=s.forms[f.id];row.push(r?.administered_date||'',r?.source_note||(r&&data.kind==='supervised_retest'?'课堂监督复测':''),r?.instrument_version||'',r?.presentation_version||'',r?(r.complete?'完整':'部分录入'):'未录入',r?Object.keys(r.responses).length:0,r?.saved_at||'',r?.measurement_stage||'',r?.bundle_id||'',...f.items.map(i=>r?.unknown_item_ids?.includes(i.id)?'记不清':(r?.responses?.[i.id]??'')));if(f.id==='knowledge')row.push(r?.scores?.total??'');else for(const d of dimensions)row.push(r?.scores?.dimensions?.[d]??'');}out.push(row)}return '\uFEFF'+out.map(r=>r.map(csvCell).join(',')).join('\r\n')}

export function downloadCSV(data,name){const blob=new Blob([makeCSV(data)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

export function shanghaiDay(value=new Date()){
 const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))return '';
 const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
 return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');
}
export function shanghaiTime(value){
 const d=new Date(value);if(!value||!Number.isFinite(d.getTime()))return '';
 return shanghaiDay(d)+' '+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(d);
}
export function filterRetestDay(data,day){
 if(data?.kind!=='supervised_retest'||!Array.isArray(data.students)||!Array.isArray(data.forms)||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('补测数据或日期格式异常');
 const students=[],unknown=[];
 for(const s of data.students){
  const k=s.forms?.knowledge,q=s.forms?.survey;
  if(!k?.complete||!q?.complete)continue;
  if(k.entry_mode!=='student_self_response_supervised'||q.entry_mode!=='student_self_response_supervised'||!k.bundle_id||k.bundle_id!==q.bundle_id||!k.saved_at||k.saved_at!==q.saved_at||Object.keys(k.responses||{}).length!==12||Object.keys(q.responses||{}).length!==35){unknown.push(s.participant_id);continue;}
  const date=shanghaiDay(k.saved_at);
  if(!date){unknown.push(s.participant_id);continue;}
  if(date===day)students.push(s);
 }
 students.sort((a,b)=>a.forms.knowledge.saved_at.localeCompare(b.forms.knowledge.saved_at)||a.participant_id.localeCompare(b.participant_id));
 return {...data,students,unknown,submission_day:day};
}
