
const $=id=>document.getElementById(id),el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
const status=s=>$('viewStatus').textContent=s||'',base='/express/api/admin/supervised';
let data=null,seq=0;
async function api(p){const r=await fetch(base+p,{credentials:'same-origin',cache:'no-store'}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'读取失败');return d}
function option(value,label){const o=el('option',label);o.value=value;return o}
function render(){
 const item=data?.entries[Number($('viewRecord').value)];$('viewMeta').replaceChildren();$('viewQuestions').replaceChildren();if(!item)return;
 const r=item.record,ans=r.responses||{},form=data.form;
 const matched=item.version_matches,answered=matched?form.items.filter(q=>Object.hasOwn(ans,q.id)).length:Object.keys(ans).length;
 const details=[item.label,'学生：'+data.id,'题库版本：'+(r.instrument_version||'未知'),'保存时间：'+(r.saved_at||'未记录'),'状态：'+(r.complete?'已提交 / 完整':'草稿 / 部分录入'),'已录答案：'+answered+(matched?' / '+form.items.length:'')+' 题'];
 if(item.current)details.push('当前原测评记录');
 if(r.administered_date)details.push('实际施测日期：'+r.administered_date);
 if(r.source_note)details.push('录入来源：'+r.source_note);
 if(r.scores&&Number.isFinite(r.scores.total))details.push('已保存得分：'+r.scores.total+' / '+(r.scores.max??form.items.length));
 $('viewMeta').append(el('div',details.join('\n'),'answer-meta'));
 if(!matched){$('viewQuestions').append(el('p','历史题库版本不一致，无法可靠对应现有题干。以下保留原始答案编码，不强行映射。','answer-note'),el('pre',JSON.stringify(ans,null,2),'answer-raw'));return;}
 form.items.forEach((q,i)=>{
  const box=el('article',null,'answer-item'),v=ans[q.id],has=Object.hasOwn(ans,q.id),choice=has?q.options.find(o=>o.value===v):null;
  box.append(el('h3',(i+1)+'. '+q.text));
  for(const o of q.options){const selected=has&&v===o.value,line=el('div',null,'answer-option'+(selected?' chosen':''));line.append(el('span',selected?'✓':'○','answer-mark'),el('span',String(o.value)+' · '+o.label+(selected?'（学生所选）':'')));box.append(line);}
  const result=!has?(r.unknown_item_ids?.includes(q.id)?'记不清':'未作答'):choice?'所选答案：'+String(v)+' · '+choice.label:'原始答案编码：'+JSON.stringify(v)+'（未匹配当前选项）';
  box.append(el('p',result,'answer-note'));$('viewQuestions').append(box);
 });
 const unknown=Object.fromEntries(Object.entries(ans).filter(([k])=>!form.items.some(q=>q.id===k)));if(Object.keys(unknown).length)$('viewQuestions').append(el('p','未匹配题号的原始答案','answer-note'),el('pre',JSON.stringify(unknown,null,2),'answer-raw'));
}
async function load(){const n=++seq,id=$('viewStudent').value,form=$('viewForm').value;data=null;$('viewRecordWrap').hidden=true;$('viewMeta').replaceChildren();$('viewQuestions').replaceChildren();$('viewRecord').replaceChildren();status('正在读取 '+id+' 的答卷…');try{const d=await api('/answer-view/'+encodeURIComponent(id)+'/'+encodeURIComponent(form));if(n!==seq)return;data=d;if(!d.entries.length){status('暂未找到此测评的作答记录。');return}d.entries.forEach((x,i)=>$('viewRecord').append(option(String(i),x.label+' · '+(x.record.saved_at||'时间未知')+(x.current?' · 当前记录':''))));$('viewRecordWrap').hidden=false;const requested=new URLSearchParams(location.search).get('source');const exact=d.entries.findIndex(x=>x.source===requested);const preferred=exact>=0?exact:d.entries.findIndex(x=>x.source==='original'&&x.record.complete&&x.current),fallback=d.entries.findIndex(x=>x.source==='original'&&x.record.complete);$('viewRecord').value=String(preferred>=0?preferred:fallback>=0?fallback:0);status('共找到 '+d.entries.length+' 份可查看记录'+(d.original_reopen_count?'；原测评曾重新开放 '+d.original_reopen_count+' 次':'')+'。');render()}catch(e){if(n===seq)status(e.message)}}
$('viewLoad').onclick=load;$('viewStudent').onchange=load;$('viewForm').onchange=load;$('viewRecord').onchange=render;
(async()=>{try{const c=await api('/catalog'),query=new URLSearchParams(location.search);for(const id of c.ids)$('viewStudent').append(option(id,id));for(const f of c.forms)$('viewForm').append(option(f.id,f.title));if(c.ids.includes(query.get('id')))$('viewStudent').value=query.get('id');if(c.forms.some(f=>f.id===query.get('form')))$('viewForm').value=query.get('form');await load()}catch(e){status(e.message+'。请先登录教师后台。')}})();
