(()=> {
 'use strict';
 const $=id=>document.getElementById(id), lesson=$('pvLesson'), group=$('pvGroup'), stage=$('pvStage'), frame=$('pvFrame'), status=$('previewStatus');
 let data,seq=0; const sources=new Map();
 const source=async(path)=>{if(!sources.has(path)){const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('无法加载界面：'+path);sources.set(path,await r.text())}return sources.get(path)};
 const current=()=>data.lessons.find(x=>x.id===lesson.value);
 const options=(s,items,value)=>{s.replaceChildren(...items.map(([v,t])=>new Option(t,v)));if(items.some(x=>x[0]===value))s.value=value};
 function stages(){
   const row=current(),s=row.variants[group.value],id=row.id,items=[];
   if(id==='W9')items.push(['home','任务大厅'],['assessment','学习测评'],['portfolio','我的作品'],['practice','学习小练习'],['review','同伴互评'],['vote','作品投票'],['improve','作品改进'],['reflection','学习回顾']);
   else{
     if(s.orientation)items.push(['orientation','课前学习 / 求助小练习']);
     if(id==='W10')items.push(['review-entry','回忆调查入口'],['recall','AI求助后行为回忆']);
     if(['W11','W12'].includes(id))items.push(['home','迁移任务大厅'],['recall','AI求助后行为回忆'],['reading','阅读装置设计图纸任务']);
     else if(id==='W8')items.push(...['上传图纸与作品图','五步设计过程与发布','同伴互评','AI建议处理与提交'].map((label,i)=>['w8-'+i,label]));
     else if(s.session.task_flow)items.push(...(id==='W7'?['上传上节图纸','设计自检','图纸自主迭代','原型自主迭代','回顾与提交']:id==='W10'?['查看已有成果','成果检查','确认检查','整理作品','提交成果']:['看已有成果','找问题','AI讨论与任务一','做今天的任务','回顾与提交']).map((label,i)=>['wizard-'+i,label]));
     else items.push(['task','本节任务']);
   }
   options(stage,items,stage.value);
 }
 const inlineJSON=x=>JSON.stringify(x).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const scriptText=x=>x.replace(/<\/script/gi,'<\\/script');
 async function render(){
   const request=++seq,row=current(),mode=group.value,view=stage.value;
   status.textContent='正在打开第'+row.number+'节…';$('pvFull').disabled=true;
   try{
     const page=view==='recall'?'design-review':row.id==='W9'?'workshop':'task';
     let html=await source('/'+page+'.html');
     // Reuse exactly the deployed student markup and scripts; only the data transport is replaced.
     if(page==='design-review'){
       const [model,review]=await Promise.all([source('/js/design-review-model.js?v=20261205-v2'),source('/js/design-review.js?v=20261214-retake-v1')]);
       const bundled=model.replace(/^export\s+/gm,'')+'\n'+review.replace(/^import[^\n]*\n/,'');
       html=html.replace(/<script\s+type="module"[^>]*src="\/js\/design-review\.js[^"]*"[^>]*><\/script>/,()=>'<script>'+scriptText(bundled)+'</script>');
     }
     const config={state:row.variants[mode],group:mode,view,page,forms:data.forms};
     const common=/<script\s+src="\/js\/common\.js[^"]*"[^>]*><\/script>/i;
     if(!common.test(html))throw Error('学生端页面未完整加载，请检查平台部署或访问授权');
     html=html.replace(common,()=>'<script>window.PreviewConfig='+inlineJSON(config)+'</script><script src="/js/lesson-preview-runtime.js?v=20261217"></script>');
     // Fetch the public source in the authenticated parent, then inline it; the opaque child
     // requires no cookies or network access (including on protected EdgeOne preview links).
     const styles=[...html.matchAll(/<link\s+[^>]*href="(\/css\/[^"]+)"[^>]*>/gi)];
     const scripts=[...html.matchAll(/<script\s+src="(\/js\/[^"]+)"[^>]*><\/script>/gi)];
     const content=await Promise.all([...styles,...scripts].map(m=>source(m[1])));
     styles.forEach((m,i)=>{html=html.replace(m[0],()=>'<style>'+content[i].replace(/<\/style/gi,'<\\/style')+'</style>')});
     scripts.forEach((m,i)=>{html=html.replace(m[0],()=>'<script>'+scriptText(content[styles.length+i])+'</script>')});
     if(request!==seq)return;
     const origin=location.origin;
     // Opaque sandbox + strict CSP: no network requests, submissions, persistent browser
     // storage, top-level navigation, or pop-up windows from the student preview.
     const csp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; base-uri "+origin;
     html=html.replace(/<head>/i,()=>'<head><meta http-equiv="Content-Security-Policy" content="'+csp+'"><base href="'+origin+'/">');
     frame.srcdoc=html;status.textContent='第'+row.number+'节 · '+TeacherLessonNames.title(row.id)+' · 当前版本界面示意；无真实学生记录。';
     $('pvFull').disabled=false;
   }catch(e){if(request===seq){status.textContent=e.message+'，请重新预览。';}}
 }
 window.addEventListener('message',e=>{
   if(e.source!==frame.contentWindow||e.origin!=='null'||e.data?.type!=='lesson-preview-nav')return;
   if(e.data.target==='recall'&&[...stage.options].some(o=>o.value==='recall')){stage.value='recall';void render();}
   else if(e.data.target==='task'){stages();stage.selectedIndex=0;void render();}
 });
 function groups(){
   const previous=group.value,row=current(),a=row.variants.A.ai_variant,b=row.variants.B.ai_variant;
   const label=v=>v==='supported'?'支架AI界面':v==='free'?'普通AI界面':'无需AI';
   if(a===b){options(group,[['A','共同界面（'+label(a)+'）']],'A');group.disabled=true;}
   else{options(group,[['A',label(a)+'（A组）'],['B',label(b)+'（B组）']],previous);group.disabled=false;}
 }
 lesson.onchange=()=>{stage.replaceChildren();groups();stages();void render()}; group.onchange=()=>{stages();void render()};stage.onchange=render;
 $('pvReload').onclick=render;$('pvFull').onclick=()=>{if(frame.requestFullscreen) frame.requestFullscreen().catch(()=>{status.textContent='浏览器不允许全屏，可按 F11 后截图。'});else status.textContent='请按 F11 进入浏览器全屏。'};
 (async()=>{try{
   const r=await fetch('/express/api/admin/lesson-preview',{cache:'no-store',credentials:'same-origin'});if(r.status===401)throw Error('请先登录教师后台，再打开预览。');if(!r.ok)throw Error('无法读取课次配置（'+r.status+'）');
   data=await r.json();if(!Array.isArray(data.lessons)||data.lessons.length!==12)throw Error('课次配置不完整');
   options(lesson,data.lessons.map(x=>[x.id,TeacherLessonNames.label(x.id)]));for(const el of [lesson,group,stage,$('pvReload')])el.disabled=false;
   groups();stages();await render();
 }catch(e){status.textContent=e.message;}})();
})();
