const $=id=>document.getElementById(id),text=(id,x)=>$(id).textContent=x??'',show=(id,b)=>$(id).hidden=!b,base='/express/api/admin/learning-studio';
const el=(t,c,v)=>{const n=document.createElement(t);if(c)n.className=c;if(v!==undefined)n.textContent=v;return n};
let catalog={sessions:[],ids:Array.from({length:30},(_,i)=>'S'+String(i+1).padStart(2,'0'))},rows=[],profile=[],selected=[],run=0,mode='class',isDemo=false,strategy='',image=null,imageURL='',answer='',sending=false;
const status=s=>text('status',s);function tab(t){mode=t;for(const k of ['class','profile','ai'])show(k,k===t);document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===t))}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
async function api(p,opts={}){const r=await fetch(base+p,{credentials:'same-origin',cache:'no-store',...opts});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'请求失败 '+r.status);return d}
function select(id,options){$(id).replaceChildren(...options.map(([v,l])=>{const n=el('option','',l);n.value=v;return n}))}
function metrics(id,values){$(id).replaceChildren(...values.map(([l,n])=>{const d=el('div','metric');d.append(el('span','',l),el('strong','',n));return d}))}
const sum=(a,k)=>a.reduce((s,r)=>s+(Number.isFinite(r[k])?r[k]:0),0);
const statusLabel=r=>!r?'尚未读取':({observed:'已读取消息',no_chat_objects:'无消息对象',no_objects:'无记录对象',partial:'计数不一致',read_error:'读取失败'}[r.status]||r.status);
function bars(id,items){const n=$(id);n.replaceChildren();const max=Math.max(1,...items.flatMap(x=>[x.user,x.assistant]));for(const a of items){const d=el('div','barrow'),head=el('div','barlabel');head.append(el('span','',a.label),el('span','',a.user+' / '+a.assistant));d.append(head);for(const [key,c] of [['user',''],['assistant','replybar']]){const track=el('div','track'),fill=el('div','fill '+c);fill.style.width=(a[key]/max*100)+'%';track.append(fill);d.append(track)}n.append(d)}if(!items.length)n.append(el('p','','暂无可统计的已读取消息'))}
function aggregate(r){const map=new Map();for(const x of r)for(const p of x.phases||[]){const k=courseLabel(x.sid)+' · '+p.phase;const a=map.get(k)||{label:k,user:0,assistant:0};a.user+=p.user;a.assistant+=p.assistant;map.set(k,a)}return [...map.values()]}
function stageChart(good){const map=new Map();let unknownGroup=0;for(const r of good){for(const p of r.phases||[]){const s=catalog.sessions.find(x=>x.id===r.sid),stage=(s?.stages||[]).find(x=>x.key===p.phase),key=courseLabel(r.sid)+' · '+(stage?.label||p.phase);const row=map.get(key)||{label:key,sid:r.sid,A:0,B:0};if(['A','B'].includes(r.condition))row[r.condition]+=p.user;else unknownGroup+=p.user;map.set(key,row)}}const list=[...map.values()].filter(x=>x.A||x.B),root=$('stageCompare');root.replaceChildren();if(!list.length){root.append(el('p','','暂无可按历史组别比较的已读取消息。'));return}const max=Math.max(1,...list.flatMap(x=>[x.A,x.B]));for(const x of list){const col=el('div','phase-col'),bars=el('div','phase-pair');for(const [key,cls] of [['A','a'],['B','b']]){const slot=el('div','phase-slot'),bar=el('div','phase-bar '+cls);const available=good.some(r=>r.sid===x.sid&&r.condition===key);bar.style.height=(available?x[key]/max*100:0)+'%';bar.title=x.label+' · '+key+'组：'+(available?x[key]+'条已读取学生消息':'无可用组别记录');slot.append(el('span','phase-value',available?x[key]:'—'),bar);bars.append(slot)}col.append(bars,el('span','phase-label',x.label));root.append(col)}if(unknownGroup)root.append(el('p','phase-note','历史组别未记录：'+unknownGroup+'条学生消息，未纳入分组柱形图。'))}

function renderClass(){show('classDemo',isDemo);const good=rows.filter(r=>r.status==='observed');const complete=rows.filter(r=>Number.isFinite(r.artifacts)&&!r.artifact_read_error);const participants=new Set(rows.filter(r=>r.started||r.submitted||r.status==='observed'||(r.artifacts||0)>0).map(r=>r.id));metrics('classMetrics',[['有记录学生（已读取）',rows.length?participants.size:'—'],['学生消息（可用）',good.length?sum(good,'user'):'—'],['AI回复（可用）',good.length?sum(good,'assistant'):'—'],['作品版本（可用）',complete.length?sum(complete,'artifacts'):'—']]);stageChart(good);
bars('courseBars',selected.filter(s=>good.some(r=>r.sid===s)).map(s=>({label:courseLabel(s)+' · '+good.filter(r=>r.sid===s).length+'人',user:sum(good.filter(r=>r.sid===s),'user'),assistant:sum(good.filter(r=>r.sid===s),'assistant')})));bars('stageBars',aggregate(good));bars('groups',['A','B','未记录'].map(g=>{const a=good.filter(r=>g==='未记录'?!['A','B'].includes(r.condition):r.condition===g);return {label:g+' · '+a.length+'个可用学生课次',user:sum(a,'user'),assistant:sum(a,'assistant')}}).filter(a=>!a.label.includes(' · 0个可用学生课次')));
const t=el('table'),h=el('tr');h.append(el('th','','编号'));for(const s of selected)h.append(el('th','',courseLabel(s)));t.append(h);for(const id of catalog.ids){const tr=el('tr');tr.append(el('th','',id));for(const sid of selected){const r=rows.find(x=>x.id===id&&x.sid===sid),td=el('td'),b=el('button','',!r?'…':['partial','read_error'].includes(r.status)?'!':r.user===null?'—':r.user);b.title=statusLabel(r);b.style.background=!r?'#eeeae0':['partial','read_error'].includes(r.status)?'#f4d7b8':r.user===null?'#e6e5df':['#e6efe3','#c4dec7','#8fb99a','#4c8968','#174f49'][Math.min(4,Math.floor((r.user||0)/3))];if(r?.user>=12)b.style.color='#fff';b.onclick=()=>{if(isDemo){$('student').value=id;tab('profile');demoProfile(id)}else location.href='/history-center.html?student='+encodeURIComponent(id)+'&session='+encodeURIComponent(sid)};td.append(b);tr.append(td)}t.append(tr)}$('heat').replaceChildren(t)}
function courseLabel(sid){const s=catalog.sessions.find(x=>x.id===sid);return s&&TeacherLessonNames.number(s)!=null?'第'+TeacherLessonNames.number(s)+'节':sid}
function chosen(){const scope=$('scope').value,ss=catalog.sessions.filter(s=>!s.archived);if(scope==='custom')return [...$('sessions').selectedOptions].map(x=>x.value);return ss.filter(s=>scope==='all'||scope==='main'&&s.actual_lesson>=3&&s.actual_lesson<=10||scope==='transfer'&&s.actual_lesson>=11&&s.actual_lesson<=12).map(s=>s.id)}
$('scope').onchange=()=>{show('customSessions',$('scope').value==='custom')};$('stopClass').onclick=()=>{++run;$('loadClass').disabled=false;show('stopClass',false);status('已停止，保留已读取数据')};
const failedRow=(id,sid)=>({id,sid,status:'read_error',user:null,assistant:null,artifacts:null,phases:[]});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function retryRead(path,n){for(let attempt=0;attempt<2;attempt++){if(n!==run)throw Error('读取已取消');try{return await api(path)}catch(e){if(attempt||n!==run)throw e;await wait(500)}}}
async function recoverStudent(sid,id,n){
 const prefix='/class/'+sid+'/parts/'+id+'?part=';
 const r=failedRow(id,sid),parts=new Map();let meta=null,works=null,complete=false,count=0,user=0,assistant=0;
 try{meta=await retryRead(prefix+'meta',n);Object.assign(r,{condition:meta.condition,variant:meta.variant,started:meta.started,submitted:meta.submitted})}catch(e){}
 try{works=await retryRead(prefix+'works',n);r.artifacts=works.artifacts}catch(e){r.artifact_read_error=true}
 try{
  let start=0,fingerprint='';
  while(start!==null){
   if(n!==run)throw Error('读取已取消');
   const d=await retryRead(prefix+'messages&start='+start+'&fingerprint='+encodeURIComponent(fingerprint),n);
   if(!Number.isInteger(d.total)||!Number.isInteger(d.user)||!Number.isInteger(d.assistant)||!(d.next===null||Number.isInteger(d.next)&&d.next>start))throw Error('消息分批响应无效');
   fingerprint=d.fingerprint;count=d.total;user+=d.user;assistant+=d.assistant;
   for(const p of d.phases||[]){const x=parts.get(p.phase)||{phase:p.phase,user:0,assistant:0};x.user+=p.user;x.assistant+=p.assistant;parts.set(p.phase,x)}
   start=d.next;
  }
  complete=true;
 }catch(e){}
 if(complete&&meta){
  r.status=meta.expectedUser>user||meta.expectedAssistant>assistant?'partial':count?'observed':meta.hasRecord||(works?.artifacts||0)>0?'no_chat_objects':works?'no_objects':'read_error';
  if(count||r.status==='partial'){r.user=user;r.assistant=assistant;r.phases=[...parts.values()]}
 }
 return r;
}
$('loadClass').onclick=async()=>{
 const s=chosen();if(!s.length){status('请至少选择一个课次');return}
 const n=++run;isDemo=false;rows=[];selected=s;renderClass();$('loadClass').disabled=true;show('stopClass',true);
 const total=s.length*catalog.ids.length;
 const progress=()=>{renderClass();status('已处理 '+rows.length+' / '+total+' 个学生课次 · 读取失败 '+rows.filter(r=>r.status==='read_error').length+' · 计数不一致 '+rows.filter(r=>r.status==='partial').length)};
 try{
  for(const sid of s){
   for(let start=0;start<catalog.ids.length;start+=3){
    if(n!==run)return;
    const batchIds=catalog.ids.slice(start,start+3);
    let batch=[];
    try{const d=await api('/class/'+sid+'?start='+start+'&limit='+batchIds.length);batch=Array.isArray(d.rows)?d.rows:[]}catch(e){}
    if(n!==run)return;
    for(const id of batchIds){
     if(n!==run)return;
     let r=batch.find(x=>x.id===id&&x.sid===sid);
     if(!r||r.status==='read_error'||r.artifact_read_error){
      status('正在低负载补读 '+id+' · '+courseLabel(sid)+'（'+rows.length+'/'+total+'）');
      const recovered=await recoverStudent(sid,id,n);
      if(n!==run)return;
      if(r&&r.status!=='read_error'&&recovered.status==='read_error'){
       if(Number.isFinite(recovered.artifacts)){r.artifacts=recovered.artifacts;r.artifact_read_error=false}
      }else r=recovered;
     }
     rows.push(r||failedRow(id,sid));progress();
    }
   }
  }
  status('读取结束 '+rows.length+'/'+total+' · 读取失败 '+rows.filter(r=>r.status==='read_error').length+' · 计数不一致 '+rows.filter(r=>r.status==='partial').length+' · 作品读取异常 '+rows.filter(r=>r.artifact_read_error).length+' · 无消息对象 '+rows.filter(r=>['no_chat_objects','no_objects'].includes(r.status)).length+'；失败和缺失未计入总数');
 }finally{if(n===run){$('loadClass').disabled=false;show('stopClass',false)}}
};
$('csv').onclick=()=>{if(!rows.length)return;const a=[['数据来源','编号','课次','读取状态','历史组别','学生消息','AI回复','作品记录'],...rows.map(r=>[isDemo?'DEMO':'observed_read',r.id,r.sid,r.status,r.condition||'',r.user??'',r.assistant??'',r.artifacts??''])];const q=v=>'"'+String(v).replaceAll('"','""')+'"';const u=URL.createObjectURL(new Blob(['\uFEFF'+a.map(x=>x.map(q).join(',')).join('\r\n')],{type:'text/csv'}));const l=el('a');l.href=u;l.download=isDemo?'DEMO-learning-summary.csv':'learning-summary.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
function renderProfile(){show('profileDemo',profile.some(r=>r.demo));const valid=profile.filter(r=>r.status==='observed');metrics('profileMetrics',[['已读取课次',profile.length],['有提交时间',profile.filter(r=>r.submitted).length],['学生消息（可用）',valid.length?sum(valid,'user'):'—'],['作品记录',profile.some(r=>Number.isFinite(r.artifacts))?sum(profile,'artifacts'):'—']]);$('portfolio').replaceChildren();for(const r of profile){const c=el('article','lesson');c.append(el('span','eyebrow',courseLabel(r.sid)+' · '+statusLabel(r)),el('h3','',r.title||r.sid),el('p','',(r.variant||'AI模式未记录')+' ｜ 学生消息 '+(r.user??'—')+' ｜ 作品 '+(r.artifacts??'—')));for(const [title,entries] of [['任务记录',(r.fields||[]).map(x=>x.label+'：'+x.value)],['作品迭代',(r.works||[]).map(x=>x.label+' · '+(x.unknown?'顺序未知':x.version==null?'版本号未记录':'V'+x.version)+'\n'+(x.note||'未记录修改说明'))],['最近4条AI对话',(r.recent||[]).map(x=>(x.role==='user'?'学生：':'AI：')+x.content)]]){const d=el('details'),s=el('summary','',title+'（'+entries.length+'）');d.append(s);for(const x of entries)d.append(el('div','record',x));c.append(d)}if(!r.demo){const l=el('a','','查看原始证据 ↗');l.href='/evidence-studio.html?student='+encodeURIComponent(r.id)+'&session='+encodeURIComponent(r.sid);c.append(l);const h=el('a','','历史补充资料 ↗');h.href='/history-center.html?student='+encodeURIComponent(r.id)+'&session='+encodeURIComponent(r.sid);h.style.display='block';c.append(h)}$('portfolio').append(c)}}
async function loadProfile(sids=catalog.sessions.filter(x=>!x.archived).map(x=>x.id)){const id=$('student').value,n=++run;profile=[];renderProfile();$('loadProfile').disabled=true;try{for(const sid of sids){if(n!==run)return;try{const r=await api('/profile/'+id+'/'+sid);if(n!==run)return;profile.push(r)}catch(e){if(n!==run)return;profile.push({id,sid,status:'read_error'})}renderProfile();status('个人档案 '+profile.length+'/'+sids.length)}status('个人档案读取结束；失败记录单列')}finally{$('loadProfile').disabled=false}}
$('loadProfile').onclick=()=>loadProfile();
const demoRow=(id,sid,i,j)=>({id,sid,title:['设计任务','图纸设计','原型制作','测试评价'][j%4],status:(i+j)%11===0?'no_chat_objects':'observed',condition:i%2?'B':'A',variant:i%2?'supported':'free',user:(i+j)%11===0?null:(i*3+j*2)%12+1,assistant:(i+j)%11===0?null:(i*3+j*2)%12+1,artifacts:(i+j)%3,submitted:i%3?'2026-12-04':'',phases:(i+j)%11===0?[]:[{phase:['设计构思','原型制作','测试评价'][j%3],user:(i*3+j*2)%12+1,assistant:(i*3+j*2)%12+1}],demo:true});
$('demoClass').onclick=()=>{++run;isDemo=true;selected=['W3','W4','W6','W7','W8','W9'];rows=catalog.ids.flatMap((id,i)=>selected.map((sid,j)=>demoRow(id,sid,i,j)));renderClass();status('演示数据 · 全部为虚构示例，不是实验结果')};
function demoProfile(id=$('student').value){++run;profile=['W3','W4','W6','W7','W8','W9'].map((sid,j)=>({...demoRow(id,sid,3,j),id:'DEMO-'+id,fields:[{label:'示例任务',value:'检查固定结构并记录现象'}],works:[{label:'示例图纸',version:j+1,note:'示例：调整固定位置'}],recent:[{role:'user',content:'示例：画笔为什么会晃动？'},{role:'assistant',content:'示例：先观察连接处。'}]}));renderProfile();status('演示档案 · 全部为虚构示例')}$('demoProfile').onclick=()=>demoProfile();
const strategies=[['D','困难识别','描述具体困难、已尝试做法和证据。'],['H','请求帮助','围绕卡点请求解释、提示或局部建议。'],['E','帮助评价','结合限制条件和实际证据判断建议。'],['M','帮助加工','说明准备怎样修改和验证。']];for(const [k,l,h] of strategies){const b=el('button','',k+' · '+l);b.type='button';b.onclick=()=>{strategy=strategy===k?'':k;document.querySelectorAll('#strategies button').forEach(x=>x.classList.toggle('active',x===b&&!!strategy));show('strategyHint',!!strategy);text('strategyHint',strategy?h:'');updateContext()};$('strategies').append(b)}
const keys=['task','stage','version','goal','difficulty','attempt','evidence'];function updateContext(){text('contextPreview',JSON.stringify({...Object.fromEntries(keys.map(k=>[k,$(k).value])),strategy:strategy||'未选择',image:!!image},null,2))}keys.forEach(k=>$(k).oninput=updateContext);
$('variant').onchange=()=>{strategy='';document.querySelectorAll('#strategies button').forEach(x=>x.classList.remove('active'));show('strategies',$('variant').value==='supported');show('strategyHint',false);updateContext()};
function clearImage(){if(imageURL)URL.revokeObjectURL(imageURL);imageURL='';image=null;$('image').value='';show('preview',false);show('remove',false);updateContext()}
$('image').onchange=()=>{const f=$('image').files[0];if(imageURL)URL.revokeObjectURL(imageURL);if(!f||f.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(f.type)){clearImage();status('请选择5MB以内的JPG/PNG/WebP');return}image=f;imageURL=URL.createObjectURL(f);$('preview').src=imageURL;show('preview',true);show('remove',true);updateContext()};$('remove').onclick=clearImage;
$('send').onclick=async()=>{if(sending)return;if(!$('consent').checked||!$('question').value.trim()){status('请确认测试材料并填写问题');return}sending=true;$('send').disabled=true;answer='';text('reply','正在调用试用AI…');const fd=new FormData();keys.forEach(k=>fd.append(k,$(k).value));fd.append('variant',$('variant').value);fd.append('strategy',strategy);fd.append('question',$('question').value);fd.append('confirm','TEST_ONLY');if(image){fd.append('hasImage','1');fd.append('image',image)}try{const d=await api('/ai',{method:'POST',headers:{'X-Learning-Studio':'1'},body:fd});answer=d.answer||'';text('reply',(d.mock?'模拟后端回复：\n':'')+answer);status(d.imageSent?'已发送图文请求；不能据此确认模型正确理解图片':'已发送试用请求')}catch(e){text('reply',e.message)}finally{sending=false;$('send').disabled=false}};
$('readAloud').onclick=()=>{if(!answer||!('speechSynthesis'in window)){status('没有可朗读回复或浏览器不支持朗读');return}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(answer);u.lang='zh-CN';speechSynthesis.speak(u)};$('stopAloud').onclick=()=>{if('speechSynthesis'in window)speechSynthesis.cancel()};updateContext();
(async()=>{select('student',catalog.ids.map(x=>[x,x]));try{catalog=await api('/catalog');select('sessions',catalog.sessions.filter(s=>!s.archived&&s.id!=='W13').map(s=>[s.id,TeacherLessonNames.label(s)]));if($('sessions').options.length)$('sessions').options[0].selected=true;status('')}catch(e){status(e.message)}const q=new URLSearchParams(location.search);if(q.get('demo')==='1')$('demoClass').click();else if(q.get('tab')==='ai'){tab('ai')}else if(q.get('student')&&catalog.ids.includes(q.get('student'))){$('student').value=q.get('student');tab('profile');loadProfile(catalog.sessions.filter(s=>!s.archived).map(s=>s.id))}else if(q.get('session')){$('scope').value='custom';show('customSessions',true);for(const o of $('sessions').options)o.selected=o.value===q.get('session');if(chosen().length)$('loadClass').click()}else if(catalog.sessions.length)$('loadClass').click()})();
