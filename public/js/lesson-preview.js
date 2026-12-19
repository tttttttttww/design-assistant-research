(()=> {
 'use strict';
 const $=id=>document.getElementById(id), lesson=$('pvLesson'), group=$('pvGroup'), stage=$('pvStage'), frame=$('pvFrame'), status=$('previewStatus');
 let data,seq=0,ready=false,automatic=false,manualScale=100,fitFrame=0;
 const zoom=$('pvZoom'),width=$('pvWidth'),auto=$('pvAuto'),area=$('pvArea');
 function showScale(scale){zoom.value=String(Math.round(scale));$('pvZoomValue').textContent=Math.round(scale)+'%';}
 function applyScale(scale){
   showScale(scale);
   if(ready&&frame.contentDocument?.body)frame.contentDocument.body.style.zoom=String(scale/100);
 }
 function setWidth(){area.style.setProperty('--preview-width',width.value+'%');$('pvWidthValue').textContent=width.value+'%';}
 function setAutomatic(value){automatic=value;auto.setAttribute('aria-pressed',String(value));}
 function fit(){
   fitFrame=0;if(!ready||!automatic)return;
   const d=frame.contentDocument;if(!d?.body)return;
   const available=frame.clientHeight;
   applyScale(100);
   if(!available)return;
   let scale=100;
   for(let i=0;i<8;i++){
     const height=Math.max(d.body.getBoundingClientRect().height,d.documentElement.scrollHeight);
     if(!height||height<=available+1||scale<=40)break;
     scale=Math.max(40,Math.min(scale-1,Math.floor(scale*available/height)));
     applyScale(scale);
   }
 }
 function scheduleFit(){
   if(!ready)return;
   if(!automatic){applyScale(manualScale);return;}
   if(fitFrame)cancelAnimationFrame(fitFrame);
   fitFrame=requestAnimationFrame(fit);
 }
 zoom.addEventListener('input',()=>{setAutomatic(false);manualScale=Number(zoom.value);applyScale(manualScale);});
 width.addEventListener('input',()=>{setWidth();scheduleFit();});
 auto.onclick=()=>{setAutomatic(true);scheduleFit();};
 $('pvReset').onclick=()=>{setAutomatic(false);manualScale=100;width.value='100';setWidth();applyScale(100);};
 window.addEventListener('resize',scheduleFit);
 setWidth();showScale(manualScale);
 const toolsOpen=value=>{document.body.classList.toggle('tools-open',value);$('pvTools').setAttribute('aria-expanded',String(value));scheduleFit();};
 $('pvTools').onclick=()=>toolsOpen(true);$('pvHideTools').onclick=()=>toolsOpen(false);
 const current=()=>data.lessons.find(x=>x.id===lesson.value);
 const options=(s,items,value)=>{s.replaceChildren(...items.map(([v,t])=>new Option(t,v)));if(items.some(x=>x[0]===value))s.value=value};
 function stages(){
   const row=current(),s=row.variants[group.value],id=row.id,items=[];
   if(group.value==='A'&&/^W[3-9]$|^W10$/.test(id))items.push(['course-intro','课前回顾']);
   if(group.value==='B'&&/^W[3-9]$|^W10$/.test(id))items.push(['strategy-demo','求助策略学习'],['reflection-demo','历史求助回顾']);
   if(id==='W9')items.push(['home','任务大厅'],['assessment','学习测评'],['portfolio','我的作品'],['practice','学习小练习'],['review','同伴互评'],['vote','作品投票'],['improve','作品改进'],['reflection','学习回顾']);
   else{
     if(s.orientation&&!(group.value==='B'&&/^W[3-9]$|^W10$/.test(id)))items.push(['orientation','课前学习 / 求助小练习']);
     if(id==='W10')items.push(['review-entry','回忆调查入口'],['recall','AI求助后行为回忆']);
     if(['W11','W12'].includes(id))items.push(['home','迁移任务大厅'],['recall','AI求助后行为回忆'],['reading','阅读装置设计图纸任务']);
     else if(id==='W8')items.push(...['上传图纸与作品图','五步设计过程与发布','同伴互评','AI建议处理与提交'].map((label,i)=>['w8-'+i,label]));
     else if(s.session.task_flow)items.push(...(id==='W7'?['上传上节图纸','设计自检','图纸自主迭代','原型自主迭代','回顾与提交']:id==='W10'?['查看已有成果','成果检查','确认检查','整理作品','提交成果']:['看已有成果','找问题','AI讨论与任务一','做今天的任务','回顾与提交']).map((label,i)=>['wizard-'+i,label]));
     else items.push(['task','本节任务']);
   }
   if(group.value==='B'&&/^W[3-9]$|^W10$/.test(id)){const i=items.findIndex(x=>x[0]==='reflection-demo');if(i>=0)items.push(items.splice(i,1)[0]);}
   if(group.value==='A'&&/^W[3-9]$|^W10$/.test(id))items.push(['course-summary','课堂小结']);
   options(stage,items,stage.value);
 }
 let pending=null,timer=null;
 function clearTimer(){clearTimeout(timer);timer=null;}
 function render(){
   const request=++seq,row=current(),mode=group.value,view=stage.value;
   if(!row||!row.variants[mode]||!view)return;
   ready=false;frame.onload=null;$('pvFull').disabled=true;
   const demo=group.value==='B'&&/^W[3-9]$|^W10$/.test(row.id);
   if(['strategy-demo','reflection-demo','course-intro','course-summary'].includes(view)){
     pending=null;clearTimer();status.textContent='';ready=false;
     frame.src='/lesson-preview-scaffold.html?lesson='+row.id+'&view='+view+'&group='+mode+'&course='+encodeURIComponent(JSON.stringify({title:row.variants[mode].session.title,brief:row.variants[mode].session.brief,requirements:row.variants[mode].session.requirements,previous:data.lessons.find(x=>x.number===row.number-1)?.variants[mode]?.session?.title,number:row.number}))+'&pv='+request+'&v=20261219r2';
     frame.onload=()=>{frame.onload=null;ready=true;$('pvFull').disabled=false;scheduleFit();};
     return;
   }
   const page=view==='recall'?'design-review':row.id==='W9'?'workshop':'task';
   pending={serial:String(request),config:{state:row.variants[mode],group:mode,view,page,forms:data.forms},row};
   clearTimer();status.textContent='正在加载…';$('pvFull').disabled=true;
   frame.src='/lesson-preview-'+page+'.html?pv='+request+'&v=20261218r5';
   timer=setTimeout(()=>{if(pending?.serial===String(request)){status.textContent='加载超时，请点击刷新。';toolsOpen(true);}},16000);
 }
 window.addEventListener('message',e=>{
   if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
   if(e.data?.type==='scaffold-demo-nav'&&/^W[3-9]$|^W10$/.test(current()?.id)){const target=e.data.target;const opt=[...stage.options].find(o=>o.value===target)||[...stage.options].find(o=>!['course-intro','course-summary','strategy-demo','reflection-demo','orientation'].includes(o.value));if(opt){stage.value=opt.value;render();}return;}
   if(!pending)return;
   const msg=e.data||{};
   if(msg.type==='lesson-preview-tools'&&String(msg.serial)===pending.serial){if(document.body.classList.contains('preview-only'))exitScreenshot();else toolsOpen(true);return;}
   if(msg.type==='lesson-preview-nav'){
     if(msg.target==='recall'&&[...stage.options].some(o=>o.value==='recall')){stage.value='recall';render();}
     else if(msg.target==='task'){stages();const opt=[...stage.options].find(o=>!['course-intro','course-summary','strategy-demo','reflection-demo','orientation','review-entry','recall'].includes(o.value));if(opt)stage.value=opt.value;render();}
     return;
   }
   if(String(msg.serial)!==pending.serial)return;
   if(msg.type==='lesson-preview-request'){
     frame.contentWindow.postMessage({type:'lesson-preview-config',serial:pending.serial,config:pending.config},location.origin);
   }else if(msg.type==='lesson-preview-rendered'){
     clearTimer();status.textContent='';ready=true;$('pvFull').disabled=false;
     if(/^W[3-9]$|^W10$/.test(current()?.id)){
       const d=frame.contentDocument,supported=group.value==='B';
       {
         const main=d.querySelector('.course-main')||d.querySelector('main')||d.querySelector('#app');
         const old=main?.querySelector('.workspace-nav');
         const nav=d.createElement('nav');nav.className='workspace-nav';nav.setAttribute('aria-label','课堂学习流程');
         const title=d.createElement('div');title.className='workspace-nav-title';title.innerHTML='<span>学习工作台</span><strong>设计任务</strong>';nav.append(title);
         const items=d.createElement('div');items.className='workspace-nav-items';
         for(const [i,v,t] of (supported?[[1,'strategy-demo','求助策略学习'],[2,'task','正式设计任务'],[3,'reflection-demo','历史求助回顾']]:[[1,'course-intro','课前回顾'],[2,'task','正式设计任务'],[3,'course-summary','课堂小结']])){
           const button=d.createElement('button');button.className='workspace-jump';button.type='button';button.innerHTML=('<span>0'+i+'</span>')+'<strong>'+t+'</strong>';
           if(v==='task'){button.setAttribute('aria-current','step');button.style.background='#e1ece5';}
           button.onclick=()=>{if(v==='task')return;stage.value=v;render();};items.append(button);
         }
         nav.append(items);if(old)old.replaceWith(nav);else if(main)main.prepend(nav);
       }
     }
     scheduleFit();
   }else if(msg.type==='lesson-preview-error'){
     clearTimer();ready=false;status.textContent='加载失败：'+msg.message+'。请点击刷新。';toolsOpen(true);$('pvFull').disabled=true;
   }
 });
 function groups(){
   const previous=group.value,row=current(),a=row.variants.A.ai_variant,b=row.variants.B.ai_variant;
   const label=v=>v==='supported'?'支架AI界面':v==='free'?'普通AI界面':'无需AI';
   options(group,[['A','A组 · '+(a===b?'共同界面（'+label(a)+'）':label(a))],['B','B组 · '+(a===b?'共同界面（'+label(b)+'）':label(b))]],previous);group.disabled=false;
 }
 lesson.onchange=()=>{stage.replaceChildren();groups();stages();void render()}; group.onchange=()=>{stage.replaceChildren();stages();void render()};stage.onchange=render;
 $('pvReload').onclick=render;
 function enterScreenshot(){document.body.classList.add('preview-only');toolsOpen(false);$('pvExitCapture').hidden=false;scheduleFit();}
 function exitScreenshot(){document.body.classList.remove('preview-only');$('pvExitCapture').hidden=true;toolsOpen(true);if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});scheduleFit();}
 $('pvFull').onclick=()=>{enterScreenshot();if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});};
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('preview-only'))exitScreenshot();else scheduleFit();});
 $('pvExitCapture').onclick=exitScreenshot;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(document.body.classList.contains('preview-only'))exitScreenshot();else toolsOpen(true);}});
 (async()=>{try{
   const r=await fetch('/express/api/admin/lesson-preview',{cache:'no-store',credentials:'same-origin'});if(r.status===401)throw Error('请先登录教师后台，再打开预览。');if(!r.ok)throw Error('无法读取课次配置（'+r.status+'）');
   data=await r.json();if(!Array.isArray(data.lessons)||data.lessons.length!==12)throw Error('课次配置不完整');
   options(lesson,data.lessons.map(x=>[x.id,TeacherLessonNames.label(x.id)]));for(const el of [lesson,group,stage,$('pvReload')])el.disabled=false;
   groups();stages();await render();
 }catch(e){status.textContent=e.message;toolsOpen(true);}})();
})();
