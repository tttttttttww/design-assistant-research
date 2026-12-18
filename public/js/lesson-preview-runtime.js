// This file runs ONLY inside the isolated teacher preview iframe. All data is in memory.
(()=>{
 'use strict';
 if(!window.PreviewConfig||window.parent===window)return;
 const {state,group,view,page,forms}=window.PreviewConfig, id='预览学生', sid=state.session.id;
 const clone=o=>structuredClone(o), stamp=()=>new Date().toISOString();
 // Presentation-only: keep the synthetic identity for isolated APIs, but hide it on screen.
 const presentationStyle=document.createElement('style');
 presentationStyle.textContent='[data-participant-tag],#identity{display:none!important}';
 document.head.append(presentationStyle);
 // Keep source attribution in the original teaching configuration. In this
 // presentation view only, retain the teaching process without the source line.
 function presentationSession(session){
   if(!session)return;
   if(Array.isArray(session.brief))session.brief=session.brief.map(text=>
     typeof text==='string'&&text.startsWith('本任务改编自 Stanford d.school')?
       '本任务包括“理解体验—定义问题—构思—获得反馈—修改”的核心过程。':text);
   if(session.bonus_task)session.bonus_task={...session.bonus_task,source_course:''};
 }
 presentationSession(state.session);presentationSession(state.carry_from?.session);
 // Escape lets teachers recover the switcher even while focus is inside the frame.
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!parent.document.fullscreenElement)parent.postMessage({type:'lesson-preview-tools',serial:new URLSearchParams(location.search).get('pv')},location.origin);});
 function memoryStorage(){const m=new Map();return {get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(String(k))??null,setItem:(k,v)=>m.set(String(k),String(v)),removeItem:k=>m.delete(String(k)),clear:()=>m.clear()}}
 const ss=memoryStorage(),ls=memoryStorage();
 for(const [k,v] of [['sessionStorage',ss],['localStorage',ls]]){Object.defineProperty(window,k,{value:v,configurable:false});if(window[k]!==v)throw Error('无法隔离学生浏览器数据');}
 // The workshop UI checks its pending-image cache even before a file is selected.
 // Provide an empty disposable cache, so it does not show a false storage error.
 if(page==='workshop'){
   const files=new Map();
   const database={close(){},transaction(){
     const tx={objectStore(){const request=fn=>{const req={};queueMicrotask(()=>{req.result=fn();req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.())});return req};return {get:key=>request(()=>files.get(key)),put:(v,key)=>request(()=>{files.set(key,v);return key}),delete:key=>request(()=>files.delete(key))}}};return tx;
   }};
   Object.defineProperty(window,'indexedDB',{value:{open(){const req={result:database};queueMicrotask(()=>req.onsuccess?.());return req}},configurable:false});
 }
 const esc=(s='')=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
 const reviewComplete=view!=='review-entry'&&view!=='home'&&view!=='recall';
 let chat=[],workshopState={status:{},review_mode:'online',assessment_only:false,vote_state:'open',assessment_ready:true,portfolio:null,improve:null,reflection:null,final:null};
 const reviewStatus={complete:reviewComplete,survey_complete:reviewComplete,total:0,answered:0,overall_complete:reviewComplete};
 const sample={record_id:'preview-example',prompt:'【界面示例】画笔固定后仍会晃动，我该怎样检查固定位置？',reply:'【界面示例】先观察晃动发生在哪个连接处，再检查固定材料是否过松。可以尝试调整一个位置后重新试画，比较变化。'};
 const answers={},rewrites={};
 if(view!=='orientation'){
   state.learning_gate='';if(state.orientation)state.orientation={...state.orientation,completed:true,completed_at:stamp()};
 }
 if(view.startsWith('wizard-')){
   const n=Number(view.slice(7));ss.setItem('lesson-wizard:'+id+':'+sid,n);
   if(n>=3&&state.task_progress)state.task_progress.completed_steps=['task1'];
   if(n===4&&state.task_progress)state.task_progress.completed_steps=['task1','task2'];
 }
 if(view.startsWith('w8-')&&state.task_progress)state.task_progress.completed_steps=['task1','task2','task3'].slice(0,Number(view.slice(3)));
 const parseBody=b=>{if(b instanceof FormData)return Object.fromEntries(b);if(typeof b==='string'){try{return JSON.parse(b)}catch{return {}}}return b||{}};
 function response(path,method='GET',b={}){
   const p=String(path).split('?')[0].replace(/^\/express\/api/,'');
   if(p==='/workshop/entry')return {workshop:false,active_session_id:sid,session_open:true};
   if(p==='/session/current')return clone(state);
   if(p==='/session/event')return {};
   if(p==='/session/orientation/start')return {orientation:{...state.orientation,started_at:stamp()}};
   if(p==='/session/orientation/complete'){state.learning_gate='';state.orientation={...state.orientation,completed:true,completed_at:stamp(),saved_answers:b.answers||{}};return {completed:true,orientation:clone(state.orientation)}}
   if(['/session/save','/session/submit','/session/step-submit','/session/reopen'].includes(p)){
     state.record.text_fields={...state.record.text_fields,...b.textFields};
     if(p==='/session/submit')state.record.submitted_at=stamp();
     if(p==='/session/reopen')state.record.submitted_at=null;
     if(p==='/session/step-submit'&&state.task_progress&&!state.task_progress.completed_steps.includes(b.stepKey))state.task_progress.completed_steps.push(b.stepKey);
     return {record:clone(state.record),task_progress:clone(state.task_progress)};
   }
   if(p==='/chat/open'||p==='/chat/state')return {record:clone(state.record),messages:clone(chat)};
   if(p==='/chat/send'){
     const user_message={role:'user',content:String(b.message||''),created_at:stamp(),message_id:'preview-user-'+chat.length};
     const assistant_message_row={role:'assistant',content:'【截图预览示例，未连接真实AI】请先明确要解决的困难、已尝试的方法，再结合设计要求判断下一步。',created_at:stamp(),message_id:'preview-ai-'+chat.length};
     chat.push(user_message,assistant_message_row);state.chat_messages=clone(chat);return {record:clone(state.record),message:assistant_message_row.content,user_message,assistant_message_row};
   }
   if(p==='/peer/gallery')return {cards:[],mine:[]};
   if(p==='/design-review/status')return {...reviewStatus};
   if(p==='/design-review'&&method==='GET')return {review_schema:'2',attempt_id:'',items:[sample],answers:clone(answers),rewrite_allowed:group==='B',rewrites:clone(rewrites)};
   if(p==='/design-review'&&method==='POST'){answers[b.record_id]={...b};return {...b}}
   if(p==='/design-review/rewrite'){rewrites[b.record_id]={...b};return {...b}}
   if(p==='/workshop/state'||p==='/workshop/control-state')return clone(workshopState);
   if(p==='/workshop/assessments')return {forms:clone(forms)};
   if(p==='/workshop/portfolio'&&method==='GET')return {portfolio:workshopState.portfolio,history:{oldSteps:{},warnings:[]},design:[],work:[]};
   if(p==='/workshop/reviews')return {mode:'onsite',cards:[{student_id:'preview-1',owner_label:'示例作品一'},{student_id:'preview-2',owner_label:'示例作品二'}],mine:[],received:[]};
   if(p==='/workshop/vote'&&method==='GET')return {state:'open',cards:[],vote:null,results:null,submitted_count:0,roster_count:30,threshold:15,final_at:null};
   if(p==='/workshop/reflection'&&method==='GET')return {reflection:null,messages:[],bank:[]};
   if(p==='/workshop/practice'&&method==='GET')return state.orientation?{...state.orientation,saved_answers:{}}:null;
   // Reject any operation that would otherwise require real files or backing services.
   if(method!=='GET'&&(/^\/workshop\/(assessment|portfolio|review|vote|improve|reflection|practice|final)$/.test(p))){
     const key=p.split('/').at(-1);workshopState.status[key]=true;return {...b,complete:true,missing:[]};
   }
   throw Error('此操作在截图预览中不可用，不会写入正式数据。');
 }
 window.App={apiBase:'/express/api',loginVersion:'preview',participantId:()=>id,cohortRevision:()=> 'lesson-preview',clearParticipant(){},setParticipantId(){},requireParticipant(){document.querySelectorAll('[data-participant-tag]').forEach(x=>x.textContent=id);return id},escapeHtml:esc,photoUrl:()=>'',api:async(path,opt={})=>response(path,opt.method||'GET',parseBody(opt.body))};
 // Even the older student code that uses fetch directly never reaches the production API.
 window.fetch=async(path,opt={})=>{
   try{return new Response(JSON.stringify(response(path,opt.method||'GET',parseBody(opt.body))),{status:200,headers:{'Content-Type':'application/json'}})}
   catch(e){return new Response(JSON.stringify({error:e.message}),{status:400,headers:{'Content-Type':'application/json'}})}
 };
 // All navigation remains in the preview parent. Never open a live student page.
 document.addEventListener('click',e=>{
   const control=e.target.closest('a,button,input[type=file]');if(!control)return;
   if(control.matches('input[type=file]')){e.preventDefault();e.stopImmediatePropagation();return}
   if(control.tagName==='A'){
     e.preventDefault();e.stopImmediatePropagation();
     const href=control.getAttribute('href')||'';
     if(href.includes('design-review.html'))window.parent.postMessage({type:'lesson-preview-nav',target:'recall'},'*');
     else if(href.includes('task.html'))window.parent.postMessage({type:'lesson-preview-nav',target:'task'},'*');
   }else if(['switchStudent','saveAndExit','exit'].includes(control.id)){
     e.preventDefault();e.stopImmediatePropagation();window.parent.postMessage({type:'lesson-preview-nav',target:'task'},'*');
   }
 },true);
 // Direct entry into the selected existing task interface, without completing real gates.
 function autoOpen(){
   if(page==='workshop'&&view!=='home'){
     const b=document.querySelector('[data-open="'+view+'"]');if(b){b.click();return true}
   }else if(view==='reading'){
     const b=document.getElementById('readingBrief');if(b){b.click()}
     const start=document.getElementById('readingStart');if(start){start.click();return true}
   }else return true;
   return false;
 }
 window.PreviewRuntimeReady=true;
 const observer=new MutationObserver(()=>{if(autoOpen())observer.disconnect()});
 observer.observe(document.documentElement,{childList:true,subtree:true});if(autoOpen())observer.disconnect();
})();
