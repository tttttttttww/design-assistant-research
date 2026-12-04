/* Visual navigation only; original inputs, handlers, gates and data endpoints are untouched. */
window.CourseWorkspace={
 mount(s){
  if(!/^W[1-8]$/.test(s.id)||s.task_flow)return;
  const main=document.querySelector('.course-main'),side=document.querySelector('.course-side'),form=document.getElementById('taskForm'),brief=main?.querySelector('.task-box');
  if(!main||!form||!brief||!side)return;
  const E=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n};
  const labels={W1:'快速设计',W2:'情境分析',W3:'方案构思',W4:'纸质原型',W5:'制作审查',W6:'原型制作',W7:'迭代改进',W8:'评价与反思'};
  const nav=E('nav','workspace-nav');nav.setAttribute('aria-label','页面定位');const title=E('div','workspace-nav-title');title.append(E('span','','学习工作台'),E('strong','',labels[s.id]||'当前任务'));nav.append(title);
  const anchors=[['01','任务情境',brief],['02','任务记录',form.closest('.card')||form]];
  const uploads=form.querySelector('.artifact-list');if(uploads?.children.length)anchors.push(['03','成果上传',uploads]);
  const ai=side.querySelector('.ai-card');if(ai)anchors.push([String(anchors.length+1).padStart(2,'0'),'AI助手',ai]);
  const items=E('div','workspace-nav-items');for(const [num,label,target] of anchors){target.classList.add('workspace-anchor');const button=E('button','workspace-jump');button.type='button';button.append(E('span','',num),E('strong','',label));button.onclick=()=>target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});items.append(button)}nav.append(items);
  const progress=E('div','workspace-progress');const stat=E('strong','',''),track=E('div','workspace-track'),fill=E('div','workspace-fill');track.append(fill);progress.append(stat,track,E('small','','仅统计可见必填文字/选择项，不代表已保存或任务完成。'));nav.append(progress);main.prepend(nav);
  function update(){const fields=(s.fields||[]).filter(f=>f.required&&!String(f.stage||'').startsWith('bonus_'));const nodes=[...form.querySelectorAll('[data-field]')];const active=fields.map(f=>nodes.find(n=>n.dataset.field===f.key)).filter(n=>n&&n.getClientRects().length);const n=active.filter(x=>String(x.value||'').trim()).length;stat.textContent='已填写 '+n+' / '+active.length+' 项';fill.style.width=(active.length?n/active.length*100:0)+'%'}
  form.addEventListener('input',update);form.addEventListener('change',update);form.addEventListener('click',()=>requestAnimationFrame(update));update();
  const pack=brief.querySelector('.resource-pack');if(pack){pack.classList.add('workspace-resources');const cards=pack.querySelectorAll('.resource-card');cards.forEach((c,i)=>{const h=c.querySelector('h4');if(h){const idx=E('span','resource-index',String(i+1).padStart(2,'0'));h.prepend(idx)}})}
  const requirements=brief.querySelector(':scope > .requirements');if(requirements){requirements.classList.add('workspace-checklist');[...requirements.children].forEach((li,i)=>li.prepend(E('span','requirement-num',String(i+1).padStart(2,'0'))))}
  const rec=form.closest('.card');if(rec){rec.classList.add('workspace-record');const head=rec.querySelector(':scope > h2');if(head)head.classList.add('workspace-record-title')}
  const direct=[...form.children].filter(n=>n.tagName==='LABEL'&&n.querySelector('[data-field]'));direct.forEach((label,i)=>{label.classList.add('workspace-field');label.prepend(E('span','field-index',String(i+1).padStart(2,'0')))});
 }
};
