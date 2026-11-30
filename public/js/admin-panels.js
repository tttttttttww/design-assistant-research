(()=>{
  const panels=[...document.querySelectorAll('.admin-panel')];
  const links=[...document.querySelectorAll('[data-admin-panel]')];
  function selectPanel(id){
    const chosen=panels.find(p=>p.id===id)||panels[0];
    if(!chosen)return;
    for(const p of panels)p.hidden=p!==chosen;
    for(const a of links){const active=a.dataset.adminPanel===chosen.id;a.classList.toggle('selected',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  }
  function fromHash(){
    const id=location.hash.slice(1);const target=document.getElementById(id);
    const panel=target?.closest('.admin-panel');
    selectPanel(panel?.id||'classPanel');
    if(target&&panel&&target!==panel){let parent=target.parentElement;while(parent&&parent!==panel){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}target.scrollIntoView({block:'start'});}
  }
  for(const a of links)a.addEventListener('click',e=>{e.preventDefault();const id=a.dataset.adminPanel;selectPanel(id);if(location.hash!=='#'+id)history.replaceState(null,'','#'+id);window.scrollTo({top:0});});
  window.addEventListener('hashchange',fromHash);fromHash();
})();
