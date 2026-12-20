const query=new URLSearchParams(location.search),attempt=query.get('attempt'),attemptQuery=attempt?'attempt='+encodeURIComponent(attempt):'',mode=query.get('mode')==='retest'?'retest':'recall',isRecall=mode==='recall',endpoint='/bundle/'+mode+'/', $=id=>document.getElementById(id),student=query.get('student')||'',base='/express/api/admin/supervised',status=s=>$('status').textContent=s||'';
let form=null,page=0,answers={},busy=false,op='',dirty=false,started=0;const UNKNOWN='recall_unknown';
async function api(path,body){const r=await fetch(base+path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Supervised-Review':'1'},body:JSON.stringify(body)})}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'读取或保存失败');return d}
function el(tag,text){const x=document.createElement(tag);if(text!=null)x.textContent=text;return x}
function update(){
 const p=form.pages[page],count=Object.keys(answers).length,remaining=p.ids.filter(k=>!Object.hasOwn(answers,k)).length;
 $('progress').textContent=count+' / '+form.items.length+' 题';
 $('progressFill').style.width=(100*count/form.items.length)+'%';
 $('progressTrack').setAttribute('aria-valuenow',String(count));
 $('pageHint').textContent=remaining?'本页还剩 '+remaining+' 题':'本页已作答';
 $('next').disabled=busy||remaining>0;
}
function render(){
 const p=form.pages[page];$('title').textContent=p.title;$('examPage').textContent='第 '+(page+1)+' / '+form.pages.length+' 页 · 本页 '+p.ids.length+' 题';$('examStudent').textContent=student;
 $('instruction').textContent=p.instruction;$('questions').replaceChildren();
 for(const id of p.ids){
  const item=form.items.find(i=>i.id===id),number=form.items.indexOf(item)+1,fs=el('fieldset'),legend=el('legend');
  fs.className='exam-question';const qn=el('span',String(number).padStart(2,'0'),'exam-qno');
  // el() supports text only; assign decorative class explicitly.
  qn.className='exam-qno';const qt=el('span',item.text);qt.className='exam-qtext';legend.append(qn,qt);fs.append(legend);
  const opts=el('div');const all=isRecall?[...item.options,{value:UNKNOWN,label:'记不清'}]:item.options;
  // Long statements need full width; short response scales remain compact.
  opts.className='recall-choice '+(number<=12||item.options.some(o=>String(o.label).length>18)?'long-options':'short-options');
  for(const o of all){
   const l=el('label'),input=el('input');l.className='option';if(o.value===UNKNOWN)l.classList.add('unknown-option');
   input.type='radio';input.name=id;input.checked=answers[id]===o.value;input.disabled=busy;
   input.onchange=()=>{answers[id]=o.value;dirty=true;update()};
   l.append(input,el('span',o.label));opts.append(l);
  }fs.append(opts);$('questions').append(fs);
 }
 $('prev').disabled=busy||page===0;$('cancel').disabled=busy;$('next').textContent=page===form.pages.length-1?'确认提交':'下一页 →';update();
}
function done(){dirty=false;$('start').hidden=true;$('exam').hidden=true;$('done').hidden=false;document.body.classList.remove('exam-mode');status('')}
$('begin').onclick=()=>{if(!form)return;op=crypto.randomUUID();started=Date.now();$('start').hidden=true;$('exam').hidden=false;document.body.classList.add('exam-mode');render()};
$('prev').onclick=()=>{if(!busy&&page>0){page--;render();window.scrollTo(0,0)}};
$('next').onclick=async()=>{if(busy||!form.pages[page].ids.every(k=>Object.hasOwn(answers,k)))return;if(page<form.pages.length-1){page++;render();window.scrollTo(0,0);return}if(Object.keys(answers).length!==form.items.length||!confirm('确认提交全部47题？提交后不能覆盖。'))return;busy=true;render();status('正在保存…');try{const responses=Object.fromEntries(Object.entries(answers).filter(([,v])=>v!==UNKNOWN)),unknown_item_ids=Object.keys(answers).filter(k=>answers[k]===UNKNOWN),r=await api(endpoint+encodeURIComponent(student)+(attemptQuery?'?'+attemptQuery:''),{responses,unknown_item_ids,operation_id:op,presentation_version:form.presentation_version,elapsed_seconds:(Date.now()-started)/1000});if(!r.complete)throw Error('服务器未确认提交');done()}catch(e){status(e.message);busy=false;render()}finally{busy=false}};
$('cancel').onclick=()=>{if(!busy&&confirm('退出将不保存未提交的答卷，是否继续？')){dirty=false;location.href=$('returnLink').href}};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
(async()=>{if(!/^S(?:0[1-9]|[12][0-9]|30)$/.test(student)){status('请返回测评管理并选择正式学生编号。');return}$('studentLabel').textContent='学生编号：'+student;$('returnLink').href=$('backDone').href='/measurement-center.html?student='+encodeURIComponent(student);try{$('pageTitle').textContent=isRecall?'学习情况回顾':'学生本人补测';$('startNote').textContent=isRecall?'请回想课程初期、系统学习人工智能求助方法之前的真实情况。前12题是当时可能选择的做法，后35题是学习情况回顾。记不清可以如实选择，不要猜测。':'请独立完成47题：先完成12题情境判断，再完成35题学习情况调查。请按现在的真实水平和实际经历作答。';$('doneTitle').textContent='47题已提交';const r=await api(endpoint+encodeURIComponent(student)+'?display=compact-47-v1-20261207'+(attemptQuery?'&'+attemptQuery:''));if(r.complete){done();return}form=r.form;if(form.items.length!==47)throw Error('题库读取异常');$('start').hidden=false}catch(e){status(e.message+'。请先登录教师后台。')}})();