(()=>{
 'use strict';
 // The static preview frame is a separate document; it never starts a live participant.
 const page=document.body.dataset.previewPage;
 const serial=new URLSearchParams(location.search).get('pv');
 const send=(type,extra={})=>parent.postMessage({type,serial,...extra},location.origin);
 const sources={
 task:[['/js/lesson-wizard.js?v=20261204r1-w10'],['/js/course-workspace.js?v=20261204studio'],['/js/task.js?v=20261212-lesson6-demo-v7']],
 workshop:[['/js/workshop.js?v=20261205-clean-copy']],
 'design-review':[['/js/design-review.js?v=20261214-retake-v1','module']]
 };
 if(parent===window||!serial||!sources[page])return;
 let started=false,failed=false,ready=false;
 const fail=message=>{if(failed)return;failed=true;send('lesson-preview-error',{message:String(message||'学生端渲染失败').slice(0,250)});};
 const load=(src,type)=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;if(type)el.type=type;el.onload=resolve;el.onerror=()=>reject(Error('脚本加载失败：'+src));document.body.append(el);});
 window.addEventListener('error',e=>{if(e.message)fail(e.message);});
 window.addEventListener('unhandledrejection',e=>fail(e.reason?.message||e.reason));
 const cssReady=()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(el=>!!el.sheet);
 const root=()=>document.getElementById(page==='task'?'app':page==='workshop'?'page':'review');
 function isReady(){
   const el=root();if(!el||!el.children.length||!cssReady())return false;
   const text=el.innerText.trim();if(!text||text==='正在读取你的历史对话…'||text==='加载中…')return false;
   if(el.querySelector(':scope > .notice.warn:only-child, :scope > .panel > p.error')||/^(暂时无法读取|连接失败|无法加载)/.test(text)) {fail(text);return false;}
   return true;
 }
 window.addEventListener('message',async e=>{
   if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='lesson-preview-config'||String(e.data.serial)!==serial||started)return;
   started=true;
   try{
     window.PreviewConfig=e.data.config;
     if(window.PreviewConfig.page!==page)throw Error('预览类型不匹配');
     await load('/js/lesson-preview-runtime.js?v=20261218r4');
     if(!window.PreviewRuntimeReady)throw Error('安全预览运行环境未初始化，已停止加载');
     for(const [src,type] of sources[page])await load(src,type);
     const watch=setInterval(()=>{
       if(failed||ready){clearInterval(watch);return}
       if(isReady()){ready=true;clearInterval(watch);send('lesson-preview-rendered');}
     },100);
     setTimeout(()=>{clearInterval(watch);if(!ready&&!failed)fail(cssReady()?'学生端任务未完成渲染':'原学生端样式加载失败');},10000);
   }catch(err){fail(err.message)}
 });
 send('lesson-preview-request');
})();
