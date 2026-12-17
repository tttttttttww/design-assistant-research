import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {lessonPreviewData} from '../src/config/lessonPreview.js';
const d=lessonPreviewData();
assert.deepEqual(d.lessons.map(x=>x.id),['W2','W1','W3','W4','W5','W6','W7','W8','W9','W10','W11','W12']);
assert.deepEqual(d.forms.map(f=>f.items.length),[12,35]);
for(const f of d.forms)for(const i of f.items)assert(!('answer' in i));
const runtime=fs.readFileSync('public/js/lesson-preview-runtime.js','utf8');
for(const lesson of d.lessons)for(const group of ['A','B']){
 const state=lesson.variants[group];assert.equal(state.participant.participant_id,'预览学生');
 assert.equal(state.record.submitted_at,null);assert.deepEqual(state.chat_messages,[]);
 if(state.orientation)for(const c of state.orientation.checks){assert(!('correct' in c));assert(!('explanation' in c));}
 if(['W11','W12'].includes(lesson.id)){assert.equal(state.ai_variant,'free');assert.equal(state.orientation,null);}
 const doc={querySelectorAll:()=>[],querySelector:()=>null,getElementById:()=>null,addEventListener(){},documentElement:{}};
 const context={PreviewConfig:{state:structuredClone(state),group,view:'task',page:'task',forms:d.forms},document:doc,parent:{postMessage(){}},structuredClone,Response,FormData,MutationObserver:class{observe(){}disconnect(){}}};
 context.window=context;vm.runInNewContext(runtime,context);
 const r=await context.App.api('/session/current');assert.equal(r.session.id,lesson.id);
 await context.App.api('/session/save',{method:'POST',body:JSON.stringify({textFields:{test:'preview'}})});
 assert.equal((await context.App.api('/session/current')).record.text_fields.test,'preview');
 assert.deepEqual(state.record.text_fields,{});
 const deny=await context.fetch('/express/api/admin/settings',{method:'POST',body:'{}'});assert.equal(deny.status,400);
}
const html=fs.readFileSync('public/lesson-preview.html','utf8'),admin=fs.readFileSync('public/admin.html','utf8'),script=fs.readFileSync('public/js/lesson-preview.js','utf8');
assert(html.includes('sandbox="allow-scripts allow-same-origin"'));assert(!script.includes('srcdoc'));assert(admin.includes('href="/lesson-preview.html"'));
for(const page of ['task','workshop','design-review']){
 const frame=fs.readFileSync('public/lesson-preview-'+page+'.html','utf8');
 assert(frame.includes("connect-src 'none'"));assert(frame.includes("form-action 'none'"));
 assert(frame.includes('/js/lesson-preview-frame.js'));assert(!frame.includes('/js/common.js'));
 const original=fs.readFileSync('public/'+page+'.html','utf8');
 assert.deepEqual([...frame.matchAll(/href="(\/css\/[^"]+)"/g)].map(m=>m[1]),[...original.matchAll(/href="(\/css\/[^"]+)"/g)].map(m=>m[1]));
}
assert(script.includes('lesson-preview-rendered'));assert(script.includes('requestFullscreen'));
const model=fs.readFileSync('public/js/design-review-model.js','utf8').replace(/^export\s+/gm,'');
const review=fs.readFileSync('public/js/design-review.js','utf8').replace(/^import[^\n]*\n/,'');
new vm.Script(model+'\n'+review);
console.log('PASS: 12 lessons, both variants, 47 public assessment items, isolated in-memory API, blocked production mutation, review script syntax.');
