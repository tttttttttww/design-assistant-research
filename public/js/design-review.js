import {usageQuestion,actionQuestion,overallQuestion,OVERALL_ID,REVIEW_SCHEMA,skipActions,validV2} from './design-review-model.js?v=20261205-v2';
const id=App.requireParticipant(),esc=App.escapeHtml,$=x=>document.getElementById(x);
const baseLocalKey='design-review:W10:v2:'+id+':'+App.cohortRevision();
let attemptId='',localKey=baseLocalKey;
let bank=[],saved={},rewriteAllowed=false,rewrites={},index=0,draft={},busy=false,toastTimer;
const praise=['又完成一条回顾！','进度不错，按自己的节奏继续。','新的回顾已保存。','离完成又近了一步！'];
const notice=s=>{$('notice').textContent=s||''};
function showToast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},2100);}
const count=()=>bank.filter(x=>saved[x.record_id]).length;
const currentId=()=>bank[index]?.record_id||OVERALL_ID;
const persist=()=>{try{localStorage.setItem(localKey,JSON.stringify({record:currentId(),draft}));}catch{notice('请先保存当前回顾，再离开页面。');}};
function restore(){try{const x=JSON.parse(localStorage.getItem(localKey)||'null');if(x?.record===currentId()&&!saved[x.record])draft=x.draft||{};}catch{}}
function progress(){const n=count(),p=Math.floor((n+Number(!!saved[OVERALL_ID]))/(bank.length+1)*100),stage=Math.min(4,Math.floor(p/20));$('progress').innerHTML='<div class="dr-steps">'+['开启回顾','收集记录','持续探索','整理档案','回顾完成'].map((s,i)=>'<div class="dr-step '+(p>=(i+1)*20?'done':i===stage?'current':'')+'"><span class="dr-node">'+(p>=(i+1)*20?'✓':String(i+1))+'</span>'+s+'</div>').join('')+'</div><div class="dr-meter"><span>已回顾 '+n+' / '+bank.length+' 条'+(saved[OVERALL_ID]?' · 总体回顾完成':'')+'</span><div class="dr-track"><div class="dr-fill" style="width:'+p+'%"></div></div><span>'+p+'%</span></div>';}
function questionHtml(q,number){const value=draft[q.key],selected=q.multi?(Array.isArray(value)?value:[]):Number.isInteger(value)?[value]:[];return '<fieldset class="dr-qblock" data-question="'+q.key+'"><legend>'+(number?number+'. ':'')+esc(q.title)+'</legend><p>'+(q.multi?'可多选':'单选')+' · 按照当时的真实情况选择。</p><div class="dr-options">'+q.options.map((s,i)=>'<label class="dr-option"><input name="'+q.key+'" type="'+(q.multi?'checkbox':'radio')+'" value="'+i+'" '+(selected.includes(i)?'checked':'')+'><span>'+esc(s)+'</span></label>').join('')+'</div></fieldset>';}
function bindQuestion(q){const field=$('review').querySelector('[data-question="'+q.key+'"]');if(!field)return;const controls=[...field.querySelectorAll('input')];for(const input of controls)input.onchange=()=>{let v=controls.filter(x=>x.checked).map(x=>Number(x.value)),i=Number(input.value);if(q.multi&&input.checked){if(q.exclusive?.includes(i))v=[i];else v=v.filter(j=>!q.exclusive?.includes(j));}draft[q.key]=q.multi?v:v[0];for(const x of controls)x.checked=v.includes(Number(x.value));if(q.key==='usage'){if(skipActions(draft.usage))delete draft.actions;const block=$('actionBlock');block.hidden=skipActions(draft.usage);block.innerHTML=block.hidden?'':questionHtml(actionQuestion,2);if(!block.hidden)bindQuestion(actionQuestion);}persist();$('forward').disabled=!validV2(draft,index>=bank.length);};}
function render(){
 progress();const host=$('review');
 if(index>=bank.length&&saved[OVERALL_ID]){if(bank.length&&rewriteAllowed){renderRewrite(host);return;}host.innerHTML='<section class="dr-card dr-complete"><strong>✓ 回顾完成</strong><p>你已完成本次回顾。</p><a class="dr-btn primary" href="/task.html">返回课堂任务</a></section>';return;}
 const item=bank[index],overall=!item;
 host.innerHTML=(item?'<section class="dr-card"><div class="dr-cardhead"><h2>第 '+(index+1)+' / '+bank.length+' 条对话</h2><span class="dr-meta">历史记录</span></div><div class="dr-chat"><b>我的提问</b><div class="dr-bubble">'+esc(item.prompt)+'</div><b>人工智能的回复</b><div class="dr-bubble ai">'+esc(item.reply)+'</div></div></section>':'')+'<section class="dr-card dr-question '+(overall?'dr-overall':'')+'">'+(overall?'<h2>总体回顾</h2>'+(bank.length?'':'<p>暂未找到可以回顾的历史对话，请根据实际经历回答。</p>')+questionHtml(overallQuestion):questionHtml(usageQuestion,1)+'<div id="actionBlock" '+(!Number.isInteger(draft.usage)||skipActions(draft.usage)?'hidden':'')+'>'+(!Number.isInteger(draft.usage)||skipActions(draft.usage)?'':questionHtml(actionQuestion,2))+'</div>')+'<div class="dr-actions"><button class="dr-btn primary" id="forward" '+(!validV2(draft,overall)||busy?'disabled':'')+'>'+(overall?'完成总体回顾':'保存并继续　→')+'</button></div><p class="dr-small" id="status" role="status"></p></section>';
 if(overall)bindQuestion(overallQuestion);else{bindQuestion(usageQuestion);bindQuestion(actionQuestion);}
 $('forward').onclick=async()=>{
  if(busy||!validV2(draft,overall))return;
  const record_id=currentId(),answers=JSON.parse(JSON.stringify(draft));busy=true;$('forward').disabled=true;host.querySelectorAll('input').forEach(x=>x.disabled=true);$('status').textContent='正在保存…';notice('');
  const opKey=localKey+':op:'+record_id;let op;try{const prev=JSON.parse(localStorage.getItem(opKey)||'null');if(prev&&JSON.stringify(prev.answers)===JSON.stringify(answers))op=prev.op;}catch{}
  op=op||crypto.randomUUID();try{localStorage.setItem(opKey,JSON.stringify({op,answers}));}catch{}
  let succeeded=false;
  try{const row=await App.api('/design-review',{method:'POST',body:JSON.stringify({participantId:id,record_id,answers,operation_id:op,schema_version:REVIEW_SCHEMA,attempt_id:attemptId})});
   if(row.operation_id!==op||String(row.schema_version)!==REVIEW_SCHEMA||String(row.attempt_id||'')!==attemptId)throw Error('保存尚未确认，请重试。');
   saved[record_id]=row;try{localStorage.removeItem(opKey);localStorage.removeItem(localKey);}catch{}
   index=bank.findIndex(x=>!saved[x.record_id]);if(index<0)index=bank.length;draft={};succeeded=true;showToast(overall?'总体回顾已完成！':praise[Math.floor(Math.random()*praise.length)]);
  }catch(e){notice(e.message||'保存失败，请重试。当前选项已保留。');persist();}
  finally{busy=false;render();if(succeeded)window.scrollTo({top:0,behavior:'instant'});}
 };
}
function renderRewrite(host){
 host.innerHTML='<section class="dr-card"><h2>历史提问回顾</h2><p>至少选择一条自己的提问，判断是否需要重新表达，并说明理由。</p><label>选择历史提问<select id="rewritePick"></select></label><div id="rewritePrompt" class="dr-bubble"></div><label class="dr-option"><input name="rewriteDecision" value="keep" type="radio">原提问已经合适</label><label class="dr-option"><input name="rewriteDecision" value="revise" type="radio">重新表达提问</label><textarea id="rewriteText" rows="4" placeholder="写出你会怎样提问" hidden></textarea><label>理由<input id="rewriteReason" maxlength="500" placeholder="为什么这样判断？"></label><div class="dr-actions"><button class="dr-btn primary" id="saveRewrite">保存本条</button><a class="dr-btn" id="finishRewrite" href="/task.html" hidden>返回课堂任务</a></div><p id="rewriteStatus"></p></section>';
 const pick=$('rewritePick');for(const item of bank){const o=document.createElement('option');o.value=item.record_id;o.textContent=(rewrites[item.record_id]?'✓ ':'')+item.prompt.slice(0,100);pick.append(o)}
 const controls=[...host.querySelectorAll('[name="rewriteDecision"]')];
 function loadItem(){const item=bank.find(x=>x.record_id===pick.value),old=rewrites[pick.value];$('rewritePrompt').textContent=item.prompt;controls.forEach(x=>x.checked=x.value===old?.decision);$('rewriteText').value=old?.revision||'';$('rewriteReason').value=old?.reason||'';$('rewriteText').hidden=old?.decision!=='revise';$('rewriteStatus').textContent=old?'已保存':'请选择并说明理由';$('finishRewrite').hidden=!Object.keys(rewrites).length}
 pick.onchange=loadItem;controls.forEach(x=>x.onchange=()=>{$('rewriteText').hidden=x.value!=='revise'});
 $('saveRewrite').onclick=async()=>{const decision=controls.find(x=>x.checked)?.value,revision=$('rewriteText').value.trim(),reason=$('rewriteReason').value.trim();if(!decision||!reason||decision==='revise'&&!revision){$('rewriteStatus').textContent='请先完成选择、理由和提问';return}const b=$('saveRewrite'),record_id=pick.value;b.disabled=true;pick.disabled=true;try{const row=await App.api('/design-review/rewrite',{method:'POST',body:JSON.stringify({participantId:id,record_id,decision,revision,reason,operation_id:crypto.randomUUID()})});rewrites[row.record_id]=row;$('rewriteStatus').textContent='已保存，可继续回顾其他提问';$('finishRewrite').hidden=false;const option=[...pick.options].find(o=>o.value===row.record_id);if(option&&!option.textContent.startsWith('✓'))option.textContent='✓ '+option.textContent;}catch(e){$('rewriteStatus').textContent=e.message}finally{b.disabled=false;pick.disabled=false}};
 loadItem();
}


async function load(){try{const r=await App.api('/design-review?participantId='+encodeURIComponent(id));if(String(r.review_schema)!==REVIEW_SCHEMA)throw Error('活动正在更新，请重新打开页面。');attemptId=String(r.attempt_id||'');localKey=baseLocalKey+(attemptId?':'+attemptId:'');if(attemptId){const heading=document.querySelector('.dr-hero h1'),intro=document.querySelector('.dr-hero p');if(heading)heading.textContent='AI求助后行为回忆 · 重新作答';if(intro)intro.textContent='老师已为你开启重测。请逐条回顾真实经历，原答案不会带入本次作答。没有使用、没有阅读或记不清楚时请如实选择。本调查没有标准答案。';}bank=r.items||[];saved=r.answers||{};rewriteAllowed=!!r.rewrite_allowed;rewrites=r.rewrites||{};index=bank.findIndex(x=>!saved[x.record_id]);if(index<0)index=bank.length;draft={};restore();render();}catch(e){$('review').innerHTML='<section class="dr-card dr-error"><h2>暂时无法读取</h2><p>'+esc(e.message)+'</p><button class="dr-btn primary" id="retry">重新读取</button></section>';$('retry').onclick=load;}}
load();
