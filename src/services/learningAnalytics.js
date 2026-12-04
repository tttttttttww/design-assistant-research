// Exact observed counts only; absence is not evidence of no help-seeking.
export function summarize(record,messages,session,hasRecord,versions){
 const known=hasRecord||messages.length>0||versions.length>0;
 const users=messages.filter(m=>m.role==='user'),assistants=messages.filter(m=>m.role==='assistant');
 const phases=new Map();
 for(const m of messages){if(!['user','assistant'].includes(m.role))continue;const p=String(m.task_context?.task_phase||m.task_field_stage||'').trim()||'未记录阶段';const key=p;const a=phases.get(key)||{phase:p,user:0,assistant:0};a[m.role]++;phases.set(key,a)}
 const mismatch=Number(record?.user_turn_count||0)>users.length;
 const status=!known?'no_objects':messages.length?'observed':'no_chat_objects';
 return {status,condition:record?.condition_at_time||'',variant:record?.ai_variant||'',started:record?.started_at||'',submitted:record?.submitted_at||'',user:status==='observed'?users.length:null,assistant:status==='observed'?assistants.length:null,images:status==='observed'?messages.filter(m=>m.message_has_image).length:null,artifacts:versions.length,phases:[...phases.values()],mismatch,phase:session.phase||''}
}
