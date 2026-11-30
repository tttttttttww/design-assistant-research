document.getElementById('loginForm').onsubmit=async e=>{
  e.preventDefault();
  const id=document.getElementById('participantId').value.trim().toUpperCase();
  const studentName=document.getElementById('studentName').value.trim();
  const box=document.getElementById('error');
  box.classList.add('hidden');
  try{
    const r=await App.api('/validate',{method:'POST',body:JSON.stringify({participantId:id,studentName})});
    if(r.active_session_id==='W9'&&r.is_test){
      try{const t=await App.api('/workshop-admin/test',{method:'POST',body:JSON.stringify({participantId:r.participant_id})});if(!t.test||!t.token)throw new Error('试用凭证未返回');location.assign(`/workshop.html?student=${encodeURIComponent(t.id)}&test=${encodeURIComponent(t.token)}`);return;}catch(err){throw new Error(err.status===401?'请先进入教师后台登录，再点击「开始教师试用」。':`教师试用进入失败：${err.message}`);}
    }
    App.setParticipantId(r.participant_id,r.cohort_revision||'');
    location.href=r.active_session_id==='W9'?'/workshop.html':'/task.html';
  }catch(x){
    box.textContent=x.message;
    box.classList.remove('hidden');
  }
};
