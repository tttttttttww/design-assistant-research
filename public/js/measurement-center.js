import {downloadCSV,shanghaiDay,shanghaiTime,filterRetestDay} from './measurement-export.js?v=20261207-date-retest';
const $=id=>document.getElementById(id),base='/express/api/admin/supervised';let selected='',seq=0;
async function api(path,body){const r=await fetch(base+path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-Supervised-Review':'1'},body:JSON.stringify(body)})}),d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'读取失败');return d}
async function select(id){selected=id;const n=++seq;$('selected').textContent=id;document.querySelectorAll('#students button').forEach(b=>{b.classList.toggle('active',b.dataset.student===id);b.setAttribute('aria-pressed',String(b.dataset.student===id))});const q=encodeURIComponent(id);void refreshPersonal(id);$('recallLink').href='/retrospective.html?mode=recall&student='+q;$('retestLink').href='/retrospective.html?mode=retest&student='+q;$('entryLink').href='/pretest-entry.html?student='+q;$('surveyLink').href='/assessment-view.html?id='+q+'&form=survey';$('knowledgeLink').href='/assessment-view.html?id='+q+'&form=knowledge';$('recallStatus').textContent=$('retestStatus').textContent='读取中…';const [a,b]=await Promise.allSettled([api('/bundle/recall/'+q),api('/bundle/retest/'+q)]);if(n!==seq)return;for(const [result,kind,link] of [[a,'recall','recallLink'],[b,'retest','retestLink']]){const d=result.status==='fulfilled'?result.value:null;$(kind+'Status').textContent=d?(d.complete?'已完成 47 / 47 题'+(d.saved_at?' · '+shanghaiTime(d.saved_at):''):d.legacy?'已有旧分卷记录，完整47题尚未提交':'待测评 · 0 / 47 题'):'读取失败，请进入页面重试';$(link).textContent=d?.complete?'查看已提交答卷 →':'开始47题测评 →';if(d?.complete)$(link).href='/assessment-view.html?id='+q+'&form=survey&source=combined_'+kind;}}
async function exportFile(button,path,name){button.disabled=true;$('centerStatus').textContent='正在读取全班数据…';try{downloadCSV(await api(path),name);$('centerStatus').textContent='导出已生成。'}catch(e){$('centerStatus').textContent=e.message}finally{button.disabled=false}}
$('recallExport').onclick=()=>exportFile($('recallExport'),'/bundle-export/recall','学生本人回顾性测评47题-非真实前测.csv');$('retestExport').onclick=()=>exportFile($('retestExport'),'/bundle-export/retest','学生本人课堂补测47题.csv');
let personalSeq=0,personalBusy=false,personalKnown=false,personalPending=null,personalOps=new Map();
const personalURL=id=>'/retest-attempts/'+encodeURIComponent(id);
function personalButton(label,action){const b=document.createElement('button');b.type='button';b.className='sub';b.textContent=label;b.onclick=action;return b}
function openAttempt(id,attempt){location.href='/retrospective.html?mode=retest&student='+encodeURIComponent(id)+'&attempt='+encodeURIComponent(attempt)}
async function downloadPersonal(id,attempt){
 const path='/retest-attempt-export/'+encodeURIComponent(id)+(attempt?'?attempt='+encodeURIComponent(attempt):'');
 try{const data=await api(path);downloadCSV(data,id+'-47题重测-'+(attempt||'全部')+'.csv');if(selected===id)$('personalStatus').textContent='已生成 '+id+' 的重测 CSV。'}catch(e){if(selected===id)$('personalStatus').textContent=e.message}
}
async function refreshPersonal(id){
 const n=++personalSeq;personalKnown=false;personalPending=null;$('personalId').textContent=id;$('personalAttempts').replaceChildren();$('personalStatus').textContent='读取中…';$('personalOpen').disabled=$('personalDownload').disabled=true;$('personalRefresh').disabled=false;
 try{
  const d=await api(personalURL(id));if(n!==personalSeq||id!==selected)return;
  const completed=d.attempts.filter(a=>a.complete);personalPending=d.attempts.find(a=>!a.complete)||null;personalKnown=true;
  $('personalStatus').textContent=completed.length+' 份已提交'+(personalPending?' · 有待重测答卷':'');$('personalOpen').textContent=personalPending?'继续 '+id+' 重测':'开启 '+id+' 新重测';$('personalOpen').disabled=personalBusy;$('personalDownload').disabled=!completed.length;
  for(const a of d.attempts){
   const line=document.createElement('p');line.textContent=(a.attempt_id==='initial'?'原47题补测':'追加重测')+' · '+(a.complete?'已提交 '+shanghaiTime(a.saved_at):'待作答 '+shanghaiTime(a.opened_at))+' ';
   if(a.complete){line.append(personalButton('下载本次 CSV',()=>downloadPersonal(id,a.attempt_id)));const link=document.createElement('a');link.className='sub';link.textContent='查看答卷';link.href='/assessment-view.html?id='+encodeURIComponent(id)+'&form=survey&source='+encodeURIComponent(a.attempt_id==='initial'?'combined_retest':'additional_retest_'+a.attempt_id);line.append(link);}
   else line.append(personalButton('继续作答',()=>openAttempt(id,a.attempt_id)));
   $('personalAttempts').append(line);
  }
 }catch(e){if(n===personalSeq)$('personalStatus').textContent='读取失败：'+e.message;}
}
$('personalOpen').onclick=async()=>{
 const id=selected;if(personalBusy||!personalKnown)return;if(personalPending){openAttempt(id,personalPending.attempt_id);return}
 if(!confirm('为 '+id+' 开启新的47题重测？原答卷不会被覆盖。'))return;
 personalBusy=true;$('personalOpen').disabled=true;
 try{let op=personalOps.get(id);if(!op){op=crypto.randomUUID();personalOps.set(id,op)}const permit=await api(personalURL(id),{operation_id:op});personalOps.delete(id);if(selected===id)openAttempt(id,permit.attempt_id);}
 catch(e){if(selected===id)$('personalStatus').textContent=e.message;}
 finally{personalBusy=false;if(selected===id&&personalKnown)$('personalOpen').disabled=false;else if(selected)void refreshPersonal(selected);}
};
$('personalDownload').onclick=()=>downloadPersonal(selected);
$('personalRefresh').onclick=()=>refreshPersonal(selected);
(async()=>{try{const c=await api('/catalog');for(const id of c.ids){const b=document.createElement('button');b.textContent=id;b.dataset.student=id;b.type='button';b.onclick=()=>select(id);$('students').append(b)}$('centerContent').hidden=false;const id=new URLSearchParams(location.search).get('student');select(c.ids.includes(id)?id:c.ids[0]);await refreshDate()}catch(e){$('centerStatus').textContent=e.message+'。请先登录教师后台。'}})();
let dateBusy=false;
$('retestDate').value=shanghaiDay();
function clearDateReport(){
 $('dateCount').textContent='尚未读取';$('dateStudents').replaceChildren();$('dateExport').disabled=true;
 for(const b of document.querySelectorAll('#students button')){b.classList.remove('date-complete');b.textContent=b.dataset.student;b.title='';}
}
function showDateReport(report){
 const matches=new Map(report.students.map(s=>[s.participant_id,s]));
 $('dateCount').textContent=matches.size+' 人已补测';
 $('dateResult').textContent=(matches.size?'点击下方编号可查看答卷。':'所选日期没有符合条件的完整47题补测。')+(report.unknown.length?' 有 '+report.unknown.length+' 份完整记录来源或时间需核查，未纳入：'+report.unknown.join('、')+'。':'');
 $('dateStudents').replaceChildren();
 for(const s of report.students){
  const b=document.createElement('button');b.type='button';b.className='date-student';b.textContent=s.participant_id+' · '+shanghaiTime(s.forms.knowledge.saved_at).slice(11,16);b.onclick=()=>select(s.participant_id);$('dateStudents').append(b);
 }
 for(const b of document.querySelectorAll('#students button')){
  const row=matches.get(b.dataset.student);b.classList.toggle('date-complete',!!row);b.textContent=b.dataset.student+(row?' ✓':'');b.title=row?'提交时间：'+shanghaiTime(row.forms.knowledge.saved_at):'';
 }
}
async function refreshDate(exportNow=false){
 if(dateBusy)return;
 const day=$('retestDate').value;if(!day){clearDateReport();$('dateResult').textContent='请选择日期。';return;}
 dateBusy=true;clearDateReport();
 for(const key of ['retestDate','dateToday','dateRefresh','dateExport'])$(key).disabled=true;
 $('dateCount').textContent='读取中…';$('dateResult').textContent='正在读取实际提交记录…';
 let report=null;
 try{
  report=filterRetestDay(await api('/bundle-export/retest'),day);showDateReport(report);
  if(exportNow&&report.students.length){downloadCSV(report,'学生本人补测47题-'+day+'.csv');$('dateResult').textContent+=' 已生成当日CSV。';}
 }catch(e){clearDateReport();$('dateCount').textContent='读取失败';$('dateResult').textContent='读取失败：'+e.message+'，请刷新重试。';report=null;}
 finally{dateBusy=false;for(const key of ['retestDate','dateToday','dateRefresh'])$(key).disabled=false;$('dateExport').disabled=!report?.students.length;}
}
$('retestDate').onchange=()=>refreshDate();
$('dateToday').onclick=()=>{$('retestDate').value=shanghaiDay();refreshDate()};
$('dateRefresh').onclick=()=>refreshDate();
$('dateExport').onclick=()=>refreshDate(true);
