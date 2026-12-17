// Exercise the real student HTML render functions against every synthetic preview state.
// This is a DOM-light regression check for generated markup, not browser pixel rendering.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {lessonPreviewData} from '../src/config/lessonPreview.js';
const d=lessonPreviewData(),src=n=>fs.readFileSync('public/js/'+n+'.js','utf8');
function environment(config){
 const elements=new Map();
 const node=()=>({innerHTML:'',textContent:'',dataset:{},classList:{toggle(){},add(){},remove(){},contains(){return false}},click(){this.onclick?.()},addEventListener(){},removeEventListener(){},querySelector(){return null},querySelectorAll(){return []},before(){},prepend(){},append(){},setAttribute(){},getAttribute(){return null}});
 for(const id of ['app','page','identity','nav','ai','banner','review','progress','notice','toast','switchStudent','exit'])elements.set(id,node());
 const document={body:node(),documentElement:node(),getElementById(id){if(!elements.has(id))elements.set(id,node());return elements.get(id)},querySelectorAll(){return []},querySelector(){return null},createElement:node,addEventListener(){},removeEventListener(){},createTreeWalker(){return {nextNode(){return null}}}};
 const c={PreviewConfig:config,document,parent:{postMessage(){}},structuredClone,Response,FormData,URLSearchParams,location:{search:'',href:'',replace(){throw Error('Unexpected navigation')}},navigator:{onLine:true},MutationObserver:class{observe(){}disconnect(){}},NodeFilter:{SHOW_TEXT:4},AbortController,crypto:globalThis.crypto,queueMicrotask,setTimeout,clearTimeout,setInterval,clearInterval,console,addEventListener(){},removeEventListener(){},scrollTo(){},alert(){},confirm(){return false}};
 c.window=c;c.globalThis=c;vm.createContext(c);vm.runInContext(src('lesson-preview-runtime'),c);assert(c.PreviewRuntimeReady);return {c,elements};
}
let tested=0;
for(const lesson of d.lessons)for(const group of ['A','B']){
 const original=lesson.variants[group],sid=lesson.id;
 if(sid==='W9'){
  const {c,elements}=environment({state:structuredClone(original),group,view:'home',page:'workshop',forms:d.forms});
  vm.runInContext(src('workshop').replace('void startWorkshop();','window.previewGo=go; window.previewStart=startWorkshop;'),c);await c.previewStart();
  await new Promise(r=>setTimeout(r,30));
  const html=elements.get('page').innerHTML;assert(html.includes('今日任务'),sid+' '+group+' '+html.slice(0,200));tested++;
  for(const stage of ['assessment','portfolio','practice','review','vote','improve','reflection']){
    await c.previewGo(stage);
    const markup=elements.get('page').innerHTML;assert(markup.length>120&&!markup.includes('class="error"'),sid+' '+group+' '+stage+' '+markup.slice(0,400));tested++;
  }
  await c.previewGo('home');continue;
 }
 const views=original.session.task_flow? (sid==='W8'?['w8-0','w8-1','w8-2','w8-3']:['wizard-0','wizard-1','wizard-2','wizard-3','wizard-4']):['task'];
 if(original.orientation)views.push('orientation');
 if(sid==='W10')views.push('review-entry');
 if(['W11','W12'].includes(sid))views.push('reading');
 for(const view of views){
   const {c,elements}=environment({state:structuredClone(original),group,view,page:'task',forms:d.forms});
   vm.runInContext(src('lesson-wizard'),c);
   // Use the real rendering functions; omit event binding only in the lightweight DOM harness.
   const task=src('task').replace(/\nload\(\);\s*$/,'');
   vm.runInContext(task,c);
   await vm.runInContext(`(async()=>{state=await App.api('/session/current');state.history_review_status=await App.api('/design-review/status');if(window.PreviewConfig.view==='reading')readingOpened=true;wire=()=>{};wireOrientation=()=>{};render();})()`,c);
   const html=elements.get('app').innerHTML;
   assert(html.length>400,sid+' '+group+' '+view+' empty');
   assert(!html.includes('undefined</h1>'),sid+' '+group+' '+view+' undefined');
   if(view==='reading')assert(html.includes('course-grid')&&html.includes('reading-brief'),sid+' reading');
   tested++;
 }
}
for(const sid of ['W10','W11','W12'])for(const group of ['A','B']){
 const row=d.lessons.find(x=>x.id===sid);const {c,elements}=environment({state:structuredClone(row.variants[group]),group,view:'recall',page:'design-review',forms:d.forms});
 const review=src('design-review').replace(/^import[^\n]*\n/,'').replace(/\nload\(\);\s*$/,'');
 const model=src('design-review-model').replace(/^export\s+/gm,'');
 vm.runInContext(model+'\n'+review,c);await vm.runInContext('load()',c);
 const markup=elements.get('review').innerHTML;
 assert(markup.includes('界面示例')&&!markup.includes('dr-error'),sid+' '+group+' '+markup.slice(0,300));tested++;
}
console.log('PASS: generated '+tested+' real student renderer views across all 12 lessons and both variants.');
