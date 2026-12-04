import {question,nextKey,emptyReasons} from './design-review-model.js';
const id=App.requireParticipant(),esc=App.escapeHtml,$=x=>document.getElementById(x);
const localKey='design-review:W10:'+id+':'+App.cohortRevision();
let bank=[],saved={},rewriteAllowed=false,rewrites={},index=0,key='read',draft={},stack=[],busy=false,toastTimer,completedSincePraise=0;
const praise=['又完成一份记录！','进度不错，继续按自己的节奏来。','新的记录已保存。','离完成又近了一步！','设计档案正在逐渐完整。'];
let praiseAt=2+Math.floor(Math.random()*3);
const notice=s=>{$('notice').textContent=s||''};
function showToast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},2400);}
const persist=()=>{try{localStorage.setItem(localKey,JSON.stringify({index,key,draft,stack,record:bank[index]?.record_id||'no_history'}));}catch{notice('本机存档不可用，请保存当前记录再离开。');}};
function restore(){try{const a=JSON.parse(localStorage.getItem(localKey)||'null');if(!a)return;const i=bank.findIndex(x=>x.record_id===a.record);if(i>=0&&!saved[a.record]){index=i;key=a.key;draft=a.draft||{};stack=a.stack||[];}}catch{}}
const count=()=>bank.filter(x=>saved[x.record_id]).length;
function progress(){const n=count(),p=bank.length?Math.floor(n/bank.length*100):saved.no_history?100:0,stage=Math.min(4,Math.floor(p/20));$('progress').innerHTML='<div class="dr-steps">'+['开启回顾','收集记录','持续探索','整理档案','回顾完成'].map((s,i)=>'<div class="dr-step '+(p>=(i+1)*20?'done':i===stage?'current':'')+'"><span class="dr-node">'+(p>=(i+1)*20?'✓':String(i+1))+'</span>'+s+'</div>').join('')+'</div><div class="dr-meter"><span>已完成 '+n+' / '+bank.length+' 条</span><div class="dr-track"><div class="dr-fill" style="width:'+p+'%"></div></div><span>'+p+'%</span></div>';}
function render(){
 progress();const host=$('review');
 if(index>=bank.length&&bank.length&&rewriteAllowed){renderRewrite(host);return;}
 if(index>=bank.length&&bank.length||!bank.length&&saved.no_history){host.innerHTML='<section class="dr-card dr-complete"><strong>✓ 回顾完成</strong><p>所有记录已获服务器确认。</p><a class="dr-btn primary" href="/task.html">返回课堂任务</a></section>';return;}
 const item=bank[index],empty=!item,q=empty?{key:'reason',title:'当前没有可以回顾的历史对话，你记得是什么情况吗？',options:emptyReasons}:question(key,draft);
 const value=draft[q.key],selected=q.multi?(Array.isArray(value)?value:[]):Number.isInteger(value)?[value]:[];
 host.innerHTML='<section class="dr-card"><div class="dr-cardhead"><h2>'+(empty?'历史记录':'第 '+(index+1)+' 条对话')+'</h2><span class="dr-meta">'+(item?'第'+esc(item.source_session_id.replace('W',''))+'节':'暂无可配对记录')+'</span></div><div class="dr-chat">'+(item?'<b>我的提问</b><div class="dr-bubble">'+esc(item.prompt)+'</div><b>AI 的回复</b><div class="dr-bubble ai">'+esc(item.reply)+'</div>':'<p>当前平台没有找到可配对的历史回复。你可以如实选择，不需要补编对话。</p>')+'</div></section><section class="dr-card dr-question"><h2>'+esc(q.title)+'</h2><p>'+(q.multi?'可多选':'单选')+' · 没有标准答案，请按照当时的真实情况选择。</p><div class="dr-options">'+q.options.map((s,i)=>'<label class="dr-option"><input name="choice" type="'+(q.multi?'checkbox':'radio')+'" value="'+i+'" '+(selected.includes(i)?'checked':'')+'><span>'+esc(s)+'</span></label>').join('')+'</div><div class="dr-actions"><button class="dr-btn" id="back" '+(!stack.length?'disabled':'')+'>上一步</button><button class="dr-btn primary" id="forward" '+(!selected.length||busy?'disabled':'')+'>保存并继续　→</button></div><p class="dr-small" id="status">每条记录完成后同步到服务器。</p></section>';
 const controls=[...host.querySelectorAll('input')];
 for(const input of controls)input.onchange=()=>{let v=controls.filter(x=>x.checked).map(x=>Number(x.value));const i=Number(input.value);if(q.multi&&input.checked){if(q.exclusive?.includes(i))v=[i];else v=v.filter(j=>!q.exclusive?.includes(j));}draft[q.key]=q.multi?v:v[0];for(const x of controls)x.checked=v.includes(Number(x.value));$('forward').disabled=!v.length;persist();};
 $('back').onclick=()=>{if(!stack.length||busy)return;key=stack.pop();persist();render();};
 $('forward').onclick=async()=>{
  if(busy)return;const n=empty?null:nextKey(key,draft);
  if(n){stack.push(key);key=n;persist();render();return;}
  const record_id=item?.record_id||'no_history',answers={};if(empty)answers.reason=draft.reason;else{let k='read';while(k){answers[k]=draft[k];k=nextKey(k,draft);}}
  busy=true;$('forward').disabled=true;$('back').disabled=true;controls.forEach(x=>x.disabled=true);$('status').textContent='正在同步…';notice('');
  const opKey=localKey+':op:'+record_id;let op;
  try{const prev=JSON.parse(localStorage.getItem(opKey)||'null');if(prev&&JSON.stringify(prev.answers)===JSON.stringify(answers))op=prev.op;}catch{}
  op=op||crypto.randomUUID();try{localStorage.setItem(opKey,JSON.stringify({op,answers}));}catch{}
  try{
   const prevCount=count(),row=await App.api('/design-review',{method:'POST',body:JSON.stringify({participantId:id,record_id,answers,operation_id:op})});
   if(row.operation_id!==op)throw new Error('服务器未确认保存，请重试。');
   saved[record_id]=row;try{localStorage.removeItem(opKey);localStorage.removeItem(localKey);}catch{}
   const after=count();completedSincePraise++;
   if(bank.length&&Math.floor(after/bank.length*5)>Math.floor(prevCount/bank.length*5)){showToast(after===bank.length?'全部记录已保存！':'新阶段已解锁！');completedSincePraise=0;}
   else if(completedSincePraise>=praiseAt){showToast(praise[Math.floor(Math.random()*praise.length)]);completedSincePraise=0;praiseAt=2+Math.floor(Math.random()*3);}
   index=bank.findIndex(x=>!saved[x.record_id]);if(index<0)index=bank.length;key='read';draft={};stack=[];
  }catch(e){notice(e.message||'同步失败，请重试。当前选项已保留。');persist();}
  finally{busy=false;render();}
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

async function load(){try{const r=await App.api('/design-review?participantId='+encodeURIComponent(id));bank=r.items||[];saved=r.answers||{};rewriteAllowed=!!r.rewrite_allowed;rewrites=r.rewrites||{};index=bank.findIndex(x=>!saved[x.record_id]);if(index<0)index=bank.length;restore();render();}catch(e){$('review').innerHTML='<section class="dr-card dr-error"><h2>暂时无法读取</h2><p>'+esc(e.message)+'</p><button class="dr-btn primary" id="retry">重新读取</button></section>';$('retry').onclick=load;}}
load();
