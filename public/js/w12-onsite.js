'use strict';
const $=id=>document.getElementById(id);
const base='/express/api/admin/w12-onsite';
const fields=[$('student'),$('q1'),$('q2'),$('q3')];
let request=null,active=null,busy=false;
const setStatus=text=>{$('status').textContent=text;};
async function api(path,body){
 const r=await fetch(base+path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 let d;try{d=await r.json();}catch{throw new Error('后台未返回有效数据，请刷新或检查部署。');}
 if(!r.ok)throw new Error(d.error||'操作失败');
 return d;
}
function el(tag,txt,cls){const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x;}
for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');$('student').append(new Option(id,id));}
function lock(value){fields.forEach(x=>x.disabled=value);$('submit').disabled=value;}
function reset(){
 request=null;active=null;busy=false;$('capture').reset();$('capture').hidden=false;$('result').hidden=true;$('answers').replaceChildren();$('retry').hidden=true;$('next').disabled=true;lock(false);setStatus('');$('teacher').open=false;
 $('student').focus();
}
async function loadRoster(){
 $('rosterStatus').textContent='正在读取……';
 try{
  const d=await api('/status');const completed=d.students.filter(s=>s.status==='已完成').length;
  $('rosterStatus').textContent='已完成 '+completed+' / 30 人；已提交但未完成 '+d.students.filter(s=>s.status==='已提交，回复未齐').length+' 人';
  $('roster').replaceChildren(...d.students.map(s=>el('span',s.student_id+' '+s.status,s.status==='已完成'?'done':s.attempts?'pending':'')));
  $('pending').replaceChildren(...d.pending.map(p=>{const row=el('p');const b=el('button','继续获取 '+p.student_id+' 未完成回复','btn secondary mini');b.type='button';b.onclick=()=>{if(busy||active||request||fields.some(x=>x.value)){setStatus('请先完成当前学生，再继续其他记录。');return;}active=p.batch_id;runAnswers();};row.append(el('span',p.student_id+' · '+p.submitted_at+' '),b);return row;}));
 }catch(e){$('rosterStatus').textContent=e.message;}
}
function render(d){
 $('answers').replaceChildren(...d.questions.map((q,i)=>{const a=d.answers[i];const box=el('div',undefined,'answer');box.append(el('strong','问题 '+q.order),el('p',q.text),el('strong','AI回复'),el('p',a?.reply||(a?.status==='failed'?'暂未获取回复，可重试。':'等待回复……')));return box;}));
}
async function runAnswers(){
 if(busy)return;busy=true;lock(true);$('capture').hidden=true;$('result').hidden=false;$('teacher').open=false;$('next').disabled=true;$('retry').hidden=true;
 setStatus('原始问题已保存，正在获取AI回复……');
 try{
  const d=await api('/batch/'+active);render(d);
  // All inputs were persisted before any answer request. Parallel requests avoid making students wait in sequence.
  await Promise.allSettled(d.questions.filter((q,i)=>d.answers[i]?.status!=='answered').map(q=>api('/answer/'+active+'/'+q.order,{})));
  const final=await api('/batch/'+active);render(final);
  setStatus(final.complete?'本次问题及AI回复已保存。':'原始问题已保存，部分回复未获取。可重试，或由教师稍后继续。');
  $('retry').hidden=final.complete;$('next').disabled=false;
 }catch(e){setStatus('原始提交可能已保存：'+e.message);$('retry').hidden=false;$('next').disabled=false;}
 finally{busy=false;if($('teacher').open)loadRoster();}
}
$('capture').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 if(!request){const questions=fields.slice(1).map(x=>x.value);if(!questions.some(q=>q.trim())){setStatus('请至少输入一个真实问题。');return;}
 request={student_id:$('student').value,questions,batch_id:crypto.randomUUID()};}
 busy=true;lock(true);setStatus('正在保存全部问题……');
 try{
  const d=await api('/submit',request);active=d.batch_id;request=null;
  // Clear the actual form immediately after confirmed persistence.
  $('capture').reset();busy=false;await runAnswers();
 }catch(e){busy=false;setStatus('提交未确认：'+e.message+'。请点击同一按钮重试，避免重复提交。');$('submit').disabled=false;}
});
$('retry').onclick=runAnswers;
$('next').onclick=()=>{reset();};
$('refresh').onclick=loadRoster;
$('teacher').addEventListener('toggle',()=>{if($('teacher').open)loadRoster();});
(async()=>{try{const d=await api('/task');$('brief').replaceChildren(...d.task.brief.map(p=>el('p',p)));$('requirements').replaceChildren(...d.task.requirements.map(p=>el('li',p)));reset();}catch(e){lock(true);$('brief').textContent='无法读取任务：'+e.message+'。请返回教师后台登录或检查部署。';setStatus('请勿开始采集。');}})();
