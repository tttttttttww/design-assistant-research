const api = async (path, options = {}) => {
  const r = await fetch('/express/api/admin' + path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    cache: 'no-store',
  });
  let d=null,raw='';
  try{raw=await r.text();d=JSON.parse(raw);}catch{}
  if(!r.ok)throw new Error(d?.error||`HTTP ${r.status}：云函数返回异常或超时（不能判断历史为空）`);
  if(d===null||typeof d!=='object')throw new Error('教师后台接口没有返回JSON数据，可能当前 Pages 只部署了静态网页、云函数未生效，或预览网址已失效。请检查 /express/api/admin/settings 的云函数请求与部署日志。');
  return d;
};

const uploadApi = async (path, formData) => {
  const r = await fetch('/express/api/admin' + path, { method: 'POST', body: formData });
  let d = {};
  try { d = await r.json(); } catch {}
  if (!r.ok) throw new Error(d.error || '上传失败');
  return d;
};

let rows = [], settings = null, sessions = [], selectedParticipantId = '';
let liveSelectedParticipantId = '';
let liveViewSid='',liveViewRows=null,liveCheckSeq=0,liveDetailSeq=0,liveActivityExpanded=false;
const viewedSid=()=>liveViewSid||settings?.active_session_id||'';
const visibleLiveRows=()=>liveViewRows||rows;
let liveAutoRefresh = true;
let liveTimer = null;
let liveRefreshing = false;
let liveRefreshQueued = false;
const LIVE_POLL_MS = 15000;
function showAdminWarning(message=''){
  const box=document.getElementById('adminDataWarning');
  if(!box)return;
  box.textContent=message;
  box.classList.toggle('hidden',!message);
}
let liveDetailCache = { id:'', session_id:'', messages:[], events:[], revisions:[] };
let liveLastRefreshAt = '';
const esc = App.escapeHtml;
const fmtSeconds = v => v == null ? '—' : v < 60 ? `${v}s` : `${Math.floor(v / 60)}m ${v % 60}s`;

const RELEASE_FINGERPRINT='20261204r1';
async function verifyCurrentDeployment(){
  const label=document.getElementById('deployedBuildStatus');
  const btn=document.getElementById('verifyDeployment');
  if(!label)return;
  if(btn)btn.disabled=true;
  label.textContent='正在检查目前真正运行的服务器…';
  try{
    const response=await fetch('/express/health?nocache='+Date.now(),{cache:'no-store',headers:{'Accept':'application/json'}});
    const raw=await response.text();
    let data=null;
    try{data=JSON.parse(raw);}catch{}
    if(!response.ok||!data||data.ok!==true){
      label.textContent='云函数接口不可用（HTTP '+response.status+'）。网页打开不等于后台能够保存数据，请检查 EdgeOne 构建产物中的 Functions。';
    }else if(data.release!==RELEASE_FINGERPRINT){
      label.textContent='服务器版本不一致：当前运行 '+String(data.release||data.version||'未知旧版本')+'，要求 '+RELEASE_FINGERPRINT+'。请检查腾讯云构建部署及所选预览链接。';
    }else{
      label.textContent='网页与服务器版本一致（'+RELEASE_FINGERPRINT+'）。如学生状态仍失败，请检查 Blob 环境变量、存储绑定和云函数日志。';
    }
  }catch(e){
    label.textContent='无法读取云函数版本：'+String(e.message||e)+'。请在腾讯云构建部署中检查 Functions 和最新提交。';
  }finally{if(btn)btn.disabled=false;}
}
document.getElementById('verifyDeployment')?.addEventListener('click',verifyCurrentDeployment);
verifyCurrentDeployment();

async function check() {
  try {
    await api('/settings');
    if(showApp())return;
    await loadSettings();
    await loadParticipants();
    startLiveTimer();
  } catch (e) {
    const loginWarning=document.getElementById('loginError');
    if(document.getElementById('app')?.classList.contains('hidden')){
      if(loginWarning && !/HTTP 401|未登录|Unauthorized/i.test(String(e.message||''))){ loginWarning.textContent='后台服务暂时不可用：'+e.message;loginWarning.classList.remove('hidden'); }
    } else showAdminWarning('后台初始化失败：'+e.message);
  }
}
function showApp() {
  if(new URLSearchParams(location.search).get('next')==='history'){location.replace('/history-center.html');return true;}
  document.getElementById('login').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
}

document.getElementById('loginForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('/login', { method: 'POST', body: JSON.stringify({ password: document.getElementById('password').value }) });
    if(showApp())return;
    await loadSettings();
    await loadParticipants();
    startLiveTimer();
  } catch (x) {
    const b = document.getElementById('loginError');
    b.textContent = x.message;
    b.classList.remove('hidden');
  }
};
document.querySelectorAll('.admin-nav a[href^="#"]').forEach(a=>a.addEventListener('click',()=>{const target=document.querySelector(a.getAttribute('href'));target?.closest('details.admin-extra')?.setAttribute('open','');}));
document.getElementById('logout')?.addEventListener('click',async()=>{ try{await api('/logout',{method:'POST'});}finally{location.reload();} });

async function loadSettings() {
  settings = await api('/settings');
  if(!Array.isArray(settings.sessions)||!settings.active_session_id)throw new Error('后台未返回有效课次设置。请确认当前 Pages 部署包含云函数及完整配置，不能把空数据当作正常设置。');
  sessions = settings.sessions;
  const selector=document.getElementById('liveSessionSelect');if(selector){const prev=liveViewSid;const available=sessions.filter(s=>TeacherLessonNames.normal(s)).sort((a,b)=>TeacherLessonNames.number(a)-TeacherLessonNames.number(b));const active=sessions.find(s=>s.id===settings.active_session_id);selector.innerHTML='<option value="">当前课堂'+(active&&TeacherLessonNames.number(active)!=null?' · 第'+TeacherLessonNames.number(active)+'节':'')+'</option>'+available.map(s=>`<option value="${esc(s.id)}">${esc(TeacherLessonNames.label(s))}</option>`).join('');selector.value=available.some(s=>s.id===prev)?prev:'';liveViewSid=selector.value;}
  const f = document.getElementById('settingsForm');
  const activeOptions=sessions.filter(s=>!s.hidden_from_platform&&(!s.archived||s.id===settings.active_session_id)).sort((a,b)=>(a.actual_lesson||a.order)-(b.actual_lesson||b.order));
  f.active_session_id.innerHTML = activeOptions.map(s => `<option value="${s.id}">${esc(TeacherLessonNames.label(s))}</option>`).join('');
  f.active_session_id.value = settings.active_session_id;
  f.session_open.checked = Boolean(settings.session_open);
  f.questionnaire_enabled.checked = Boolean(settings.questionnaire_enabled);
  f.active_session_locked.checked = Array.isArray(settings.locked_session_ids) && settings.locked_session_ids.includes(settings.active_session_id);
  f.active_session_id.onchange = () => { f.active_session_locked.checked = Array.isArray(settings.locked_session_ids) && settings.locked_session_ids.includes(f.active_session_id.value); };
  document.getElementById('activeSessionBadge').textContent = `当前：第${sessions.find(s=>s.id===settings.active_session_id)?.actual_lesson || '?'}节 · ${sessions.find(s => s.id === settings.active_session_id)?.title || ''}`;
  renderSessionCards();
  const badge=document.getElementById('activeSessionBadge');
  badge.textContent += settings.session_open ? ' · 已开放' : ' · 未开放';
  if(f.active_session_locked.checked)badge.textContent += ' · 已锁定';
  window.dispatchEvent(new CustomEvent('admin:settings-loaded',{detail:{session:settings.active_session_id}}));
}
document.getElementById('settingsForm').onsubmit = async e => {
  e.preventDefault();
  const f=e.target,requested=f.active_session_id.value;
  try {
    const saved=await api('/settings',{method:'POST',body:JSON.stringify({
      active_session_id:requested,session_open:f.session_open.checked,
      questionnaire_enabled:f.questionnaire_enabled.checked,active_session_locked:f.active_session_locked.checked,
    })});
    if(saved.active_session_id!==requested) throw new Error('服务器未切换到所选课次，请确认当前部署包含 '+requested+'。');
    await loadSettings();
    if(settings.active_session_id!==requested) throw new Error('保存后读取的课次与所选课次不一致。请检查 EdgeOne Blob 存储绑定和运行环境配置。');
    const loaded=await loadParticipants();
    if(loaded)showAdminWarning('');
    alert('当前课次已切换为 '+requested+'。'+(!loaded?'学生状态读取失败，请看页面顶部提示；课次设置已成功保存。':''));
  } catch(x){showAdminWarning('切换课堂失败：'+x.message);alert('无法切换课次：'+x.message);}
};

for(const [buttonId,sid] of [['openReading11','W11'],['openReading12','W12']]){
 const button=document.getElementById(buttonId);
 if(button)button.onclick=()=>{
  const f=document.getElementById('settingsForm');
  if(!settings||!Array.from(f.active_session_id.options).some(o=>o.value===sid)){alert('请先确认课堂设置已读取，并部署最新版本。');return;}
  if(!confirm(sid==='W11'?'确认将全班当前课堂切换为辅助阅读装置设计，并开放迁移任务？':'确认将全班切换为辅助阅读装置图纸优化，并开放任务？'))return;
  f.active_session_id.value=sid;f.session_open.checked=true;f.active_session_locked.checked=false;f.requestSubmit();
 };
}
function renderSessionCards() {
  const visible=sessions.filter(s=>!s.archived).sort((a,b)=>(a.actual_lesson||a.order)-(b.actual_lesson||b.order));
  document.getElementById('sessionCards').innerHTML = visible.map(s => `<div class="session-card ${s.id === settings.active_session_id ? 'current' : ''}"><div class="row between"><strong>${s.actual_lesson?'第'+s.actual_lesson+'节':'历史课次'} · ${s.date}</strong><span class="badge">${s.ai_mode === 'condition' ? '按组AI' : s.ai_mode === 'free' ? '自由AI' : '无AI'}</span></div><h3>${esc(TeacherLessonNames.title(s))}</h3><p>${esc(s.subtitle)}</p><p class="small">${esc(s.brief.slice(0,1).join(' '))}</p><details><summary>查看完整教学任务</summary><p>${esc(s.brief.join(' '))}</p></details>${s.candidate ? '<div class="notice"><strong>教师说明：</strong>候选任务，正式实施前仍可替换。</div>' : ''}<button class="btn ghost set-current" data-id="${s.id}">设为当前课次</button></div>`).join('');
  document.querySelectorAll('.set-current').forEach(b=>b.onclick=async()=>{
    const requested=b.dataset.id;
    try{
      b.disabled=true;
      const saved=await api('/settings',{method:'POST',body:JSON.stringify({
        active_session_id:requested,session_open:settings.session_open,questionnaire_enabled:settings.questionnaire_enabled,
      })});
      if(saved.active_session_id!==requested)throw new Error('服务器没有接受所选课次 '+requested+'，请核对部署版本。');
      await loadSettings();
      if(settings.active_session_id!==requested)throw new Error('服务器写入后未读到新课次，请检查 Blob 数据存储连接。');
      const loaded=await loadParticipants();
      if(loaded)showAdminWarning('');
      window.scrollTo({top:0,behavior:'smooth'});
      if(!loaded)alert(requested+' 已切换成功，但学生状态未能加载。请看页面顶部的读取错误提示。');
    }catch(e){
      showAdminWarning('无法切换到 '+requested+'：'+e.message);
      alert('切换失败：'+e.message);
    }finally{b.disabled=false;}
  });
}

document.getElementById('createDefault').onclick = async () => { await api('/participants/create-default', { method: 'POST' }); await loadParticipants(); };

let rosterPreviewData = null;
const rosterFile = document.getElementById('rosterFile');
const rosterPreviewBox = document.getElementById('rosterPreview');
document.getElementById('chooseRoster').onclick = () => rosterFile.click();
rosterFile.onchange = async () => {
  const file = rosterFile.files?.[0];
  if (!file) return;
  document.getElementById('rosterFileName').textContent = file.name;
  rosterPreviewBox.classList.remove('hidden');
  rosterPreviewBox.innerHTML = '<div class="detail-loading"><span class="spinner-inline"></span>正在读取名单并检查编号、姓名、年级……</div>';
  try {
    const fd = new FormData();
    fd.append('roster', file);
    rosterPreviewData = await uploadApi('/participants/roster-preview', fd);
    renderRosterPreview(rosterPreviewData);
  } catch (x) {
    rosterPreviewData = null;
    rosterPreviewBox.innerHTML = `<div class="notice warn"><strong>名单读取失败：</strong>${esc(x.message)}</div>`;
  }
};

function renderRosterPreview(d) {
  const duplicateNameText = (d.duplicate_names || []).map(group => group.map(x => `${x.participant_id} ${x.login_name}`).join(' / '));
  const problems = [];
  if (d.errors?.length) problems.push(`有 ${d.errors.length} 行需要修正`);
  if (d.missing?.length) problems.push(`缺少 ${d.missing.length} 个编号`);
  const status = d.ready_for_full_import
    ? '<div class="notice roster-ready"><strong>可以导入：</strong>已识别 S01–S30 共30人。请再核对下面预览，然后点击“确认导入30人”。</div>'
    : `<div class="notice warn"><strong>暂时不能完整导入：</strong>${esc(problems.join('；') || '名单格式需要检查')}。</div>`;
  const errorHtml = d.errors?.length
    ? `<details open><summary>需要修正的行（${d.errors.length}）</summary><div class="roster-errors">${d.errors.map(e => `<div>第${e.line}行 · ${esc(e.participant_id)}：${esc(e.reason)}</div>`).join('')}</div></details>`
    : '';
  const missingHtml = d.missing?.length ? `<div class="small warn-text">缺少编号：${d.missing.join('、')}</div>` : '';
  const sameNameHtml = duplicateNameText.length
    ? `<div class="notice warn"><strong>发现同名学生：</strong>${duplicateNameText.map(esc).join('；')}。编号+姓名仍可使用，但同名学生若互相输错编号，姓名无法进一步区分；上课时请特别提醒他们核对编号。</div>`
    : '';
  const rowsHtml = (d.rows || []).map(r => `<tr><td>${esc(r.participant_id)}</td><td>${esc(r.login_name)}</td><td>${esc(r.grade || '—')}</td><td>${esc(r.condition || '保持原值')}</td></tr>`).join('');
  rosterPreviewBox.innerHTML = `${status}${sameNameHtml}${errorHtml}${missingHtml}<div class="row between roster-preview-head"><div class="small">文件：${esc(d.filename || '')} · 工作表：${esc(d.sheet_name || '')} · 有效 ${d.valid_count || 0} 人</div><div class="row roster-action-buttons"><button class="btn" id="confirmRosterImport" type="button" ${d.ready_for_full_import ? '' : 'disabled'}>更新现有名单（保留数据）</button></div></div><div class="notice roster-mode-note"><strong>数据安全：</strong>当前版本只允许更新姓名校验/年级/组别，不删除 S01–S30 已有任务、作品、聊天和图片。</div><div class="table-wrap roster-preview-table"><table class="admin-table"><thead><tr><th>编号</th><th>姓名</th><th>年级</th><th>condition</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="4">没有识别到有效学生</td></tr>'}</tbody></table></div><p class="small">隐私说明：这里显示姓名只是为了老师导入前核对；确认后平台只保存姓名哈希，原Excel/CSV文件不会保存。</p>`;
  const confirmBtn = document.getElementById('confirmRosterImport');
  if (confirmBtn && d.ready_for_full_import) confirmBtn.onclick = confirmRosterImport;
}

async function confirmRosterImport() {
  if (!rosterPreviewData?.ready_for_full_import) return;
  const btn = document.getElementById('confirmRosterImport');
  btn.disabled = true;
  btn.textContent = '正在导入…';
  try {
    const payloadRows = rosterPreviewData.rows.map(r => ({
      participant_id: r.participant_id,
      login_name: r.login_name,
      grade: r.grade,
      condition: r.condition,
    }));
    const r = await api('/participants/roster-import', { method: 'POST', body: JSON.stringify({ rows: payloadRows }) });
    rosterPreviewBox.innerHTML = `<div class="notice roster-ready"><strong>名单导入完成：</strong>${r.imported_count} 人。姓名明文没有保存，学生现在可用“编号 + 姓名”登录。</div>`;
    rosterPreviewData = null;
    rosterFile.value = '';
    document.getElementById('rosterFileName').textContent = '已完成导入';
    await loadParticipants();
  } catch (x) {
    btn.disabled = false;
    btn.textContent = '更新现有名单';
    alert(x.message);
  }
}

document.getElementById('bulkBtn').onclick = async () => {
  const r = await api('/participants/bulk-meta', { method: 'POST', body: JSON.stringify({ text: document.getElementById('bulkText').value }) });
  const bad = r.result.filter(x => x.status !== 'ok');
  alert(`处理 ${r.result.length} 行${bad.length ? `，${bad.length} 行无效` : ''}`);
  await loadParticipants();
};

function badge(v, t = '已完成') { return v ? `<span class="badge">${t}</span>` : '—'; }

function renderGroupAdjuster() {
  const box = document.getElementById('groupAdjustTable');
  const counts = document.getElementById('groupCounts');
  if (!box || !counts) return;
  const formal = rows.filter(x => !x.is_test && x.login_name_ready);
  const a = formal.filter(x => x.condition === 'A').length;
  const b = formal.filter(x => x.condition === 'B').length;
  const u = formal.filter(x => !['A','B'].includes(x.condition)).length;
  counts.innerHTML = `<span class="badge big">对照组 A（普通AI）：${a}</span><span class="badge big">求助支架组 B：${b}</span>${u ? `<span class="badge big warn-badge">未分组：${u}</span>` : ''}`;
  const body = formal.map(x => {
    const fixed = Boolean(x.condition_fixed);
    const label = x.condition === 'A' ? '对照组 A（普通AI）' : x.condition === 'B' ? '求助支架组 B' : '未分组';
    return `<tr><td><strong>${x.participant_id}</strong>${fixed ? ' <span class="badge">固定</span>' : ''}</td><td>${esc(x.grade || '—')}年级</td><td>${fixed
      ? `<strong>${label}</strong><div class="small">${esc(x.condition_fixed_reason || '')}</div>`
      : `<select class="manual-condition-select" data-id="${x.participant_id}"><option value="unassigned" ${x.condition==='unassigned'?'selected':''}>未分组</option><option value="A" ${x.condition==='A'?'selected':''}>对照组 A（普通AI）</option><option value="B" ${x.condition==='B'?'selected':''}>求助支架组 B</option></select>`}</td><td>${fixed ? '—' : `<button class="btn ghost mini save-condition" data-id="${x.participant_id}" type="button">保存组别</button>`}</td></tr>`;
  }).join('');
  box.innerHTML = `${rows.some(x=>x.read_error)?'<div class="notice warn"><strong>警告：</strong>部分学生记录当前读取失败，不能根据缺失数据显示或重新分组。</div>':''}<div class="notice">第6—10节：A组普通AI，B组求助支架。已有分组不会自动改变。</div><div class="table-wrap group-adjust-table"><table class="admin-table"><thead><tr><th>编号</th><th>年级</th><th>当前组别</th><th>操作</th></tr></thead><tbody>${body || (rows.some(x=>x.read_error)?'<tr><td colspan="4">学生资料读取失败，请先修复存储读取</td></tr>':'<tr><td colspan="4">请先导入正式学生名单。</td></tr>')}</tbody></table></div>`;
  box.querySelectorAll('.save-condition').forEach(btn => btn.onclick = async () => {
    const id = btn.dataset.id;
    const select = box.querySelector(`.manual-condition-select[data-id="${id}"]`);
    const next = select?.value || 'unassigned';
    const row = rows.find(x => x.participant_id === id);
    if (!row || row.condition === next) return;
    const nextLabel = next === 'A' ? '对照组 A（普通AI）' : next === 'B' ? '求助支架组 B' : '未分组';
    if ((row.started || row.ai_used) && !confirm(`${id} 已经进入过当前课次或使用过AI。

仍要把组别改为“${nextLabel}”吗？
已有记录不会删除，但之后AI会按新组别运行。`)) {
      select.value = row.condition;
      return;
    }
    try {
      btn.disabled = true;
      btn.textContent = '保存中…';
      await api(`/participant/${id}/meta`, { method:'POST', body:JSON.stringify({ condition:next }) });
      await loadParticipants();
    } catch (e) {
      alert(e.message);
      btn.disabled = false;
      btn.textContent = '保存组别';
    }
  });
}

async function loadParticipants() {
  let fetched;
  try { fetched=await api('/participants'); }
  catch(e){
    const message='学生状态读取失败：'+e.message+'。这不代表学生记录为0。请先检查云函数日志、BLOB_STORE_NAME 和 EdgeOne Blob 绑定。课次切换功能仍可独立使用。';
    showAdminWarning(message);
    document.getElementById('participantTable').innerHTML='<div class="notice warn">'+esc(message)+'</div>';
    document.getElementById('liveParticipantList').innerHTML='<div class="notice warn">学生列表读取失败，当前没有可信的计数。</div>';
    document.getElementById('summary').innerHTML='<div class="notice warn">统计暂不可用（不是0）。</div>';
    setLiveRefreshState(message,'error');
    return false;
  }
  if(!Array.isArray(fetched)){
    showAdminWarning('学生状态接口返回了非列表数据，可能是页面与后台部署版本不一致。');
    return false;
  }
  rows=fetched;
  const failedCount=rows.filter(x=>x.read_error).length;
  if(failedCount)showAdminWarning('有 '+failedCount+' 个学生编号读取失败；这些状态为未知，不是0轮、未进入或丢失。请检查存储诊断及云函数日志。');
  else showAdminWarning('');
  renderGroupAdjuster();
  const formal = rows.filter(x => !x.is_test && !x.read_error), sid = settings?.active_session_id || '';
  document.getElementById('currentTitle').textContent = `${TeacherLessonNames.number(sid)!=null?'第'+TeacherLessonNames.number(sid)+'节':sid} · 课堂数据总览`;
  const stats = [
    ['正式编号', rows.filter(x=>!x.is_test).length],
    ['状态读取失败', failedCount],
    ['姓名校验已设置', formal.filter(x => x.login_name_ready).length],
    ['已进入任务', formal.filter(x => x.started).length],
    ['打开过AI', formal.filter(x => x.first_ai_open_latency_seconds != null).length],
    ['发过AI消息', formal.filter(x => x.ai_used).length],
    ['聊天图片', formal.reduce((n, x) => n + (x.chat_image_count || 0), 0)],
    ['已提交', formal.filter(x => x.submitted).length],
  ];
  document.getElementById('summary').innerHTML = stats.map(([k, v]) => `<div class="summary-card"><strong>${v}</strong><span>${k}</span></div>`).join('');
  const rosterReady = formal.filter(x=>x.login_name_ready).length;
  const rosterNotice=failedCount
    ? `<div class="notice warn roster-warning"><strong>学生数据部分读取失败：</strong>${failedCount}个编号的状态未知。已成功读取${formal.length}名学生的资料，其中${rosterReady}名有姓名校验。请勿把读取失败算成未设置或0轮。</div>`
    : rosterReady===formal.length
      ? `<div class="notice roster-ready"><strong>姓名校验名单已就绪：</strong>${rosterReady}/${formal.length}。学生需要“编号 + 姓名”同时匹配才能进入。</div>`
      : `<div class="notice warn roster-warning"><strong>上课前还要完成姓名校验名单：</strong>目前 ${rosterReady}/${formal.length} 已设置。未设置姓名的正式编号将无法登录。</div>`;
  document.getElementById('participantTable').innerHTML = `${rosterNotice}<div class="table-wrap"><table class="admin-table"><thead><tr><th>编号</th><th>姓名校验</th><th>年级</th><th>condition</th><th>进入任务</th><th>首次打开AI</th><th>首次发消息</th><th>学生消息</th><th>聊天图片</th><th>任务图片</th><th>提交</th><th>操作</th></tr></thead><tbody>${rows.map(x => x.read_error?`<tr data-id="${x.participant_id}" class="p-row"><td><strong>${x.participant_id}</strong></td><td colspan="11"><strong>读取失败（不是0）</strong> · 此账号的状态未知，请检查云端存储。</td></tr>`:`<tr data-id="${x.participant_id}" class="p-row ${selectedParticipantId === x.participant_id ? 'selected-row' : ''}"><td><button class="participant-link view-detail" data-id="${x.participant_id}" type="button"><strong>${x.participant_id}</strong></button>${x.is_test ? ' <span class="badge">测试</span>' : ''}</td><td>${x.is_test ? '<span class="small">教师测试号 · 免校验</span>' : (x.login_name_ready ? '<span class="badge">已设置</span>' : '<span class="small warn-text">未设置</span>')}</td><td>${esc(x.grade || '')}</td><td>${esc(x.condition)}${x.condition_fixed?' <span class="badge">固定</span>':''}</td><td>${badge(x.started)}</td><td>${fmtSeconds(x.first_ai_open_latency_seconds)}</td><td>${fmtSeconds(x.first_user_message_latency_seconds)}</td><td>${x.user_turn_count}</td><td>${x.chat_image_count || 0}</td><td>${x.artifact_count || 0}</td><td>${badge(x.submitted)}</td><td class="reset-cell"><div class="row action-row"><button class="btn ghost mini view-detail" data-id="${x.participant_id}" type="button">查看记录</button>${x.is_test?`<button class="btn danger ghost mini reset-current" data-id="${x.participant_id}" type="button">重置测试记录</button>`:''}</div></td></tr>`).join('')}</tbody></table></div>`;
  document.querySelectorAll('.p-row').forEach(tr => tr.onclick = e => {
    if (e.target.closest('button')) return;
    selectLiveParticipant(tr.dataset.id, true);
    detail(tr.dataset.id, true);
  });
  document.querySelectorAll('.view-detail').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    selectLiveParticipant(btn.dataset.id, true);
    detail(btn.dataset.id, true);
  });
  document.querySelectorAll('.reset-current').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    resetOne(btn.dataset.id, sid);
  });
  if(!liveViewSid){liveViewRows=null;renderLiveParticipantList();}else refreshLiveMonitor({force:true});
  return failedCount===0;
}


const liveStatusMeta = status => ({
  read_error:['读取失败','error'], no_record:['未找到记录','muted'], saved_record:['有历史记录','working'], not_started:['未进入','muted'], working:['任务中','working'], ai_open:['已打开AI','aiopen'],
  typing:['正在输入','typing'], draft_cancelled:['取消发送','draftcancel'], draft_left:['草稿未发','draftleft'],
  processing:['AI处理中','processing'], replied:['已回复','replied'], error:['异常','error'], submitted:['已提交','submitted'],
}[status] || ['—','muted']);

function refreshClockText(iso){
  if(!iso) return '';
  const d=new Date(iso); if(Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
function setLiveRefreshState(text, cls=''){
  const el=document.getElementById('liveRefreshState'); if(!el) return;
  el.className=`live-refresh-state ${cls}`.trim();
  el.textContent=text;
}

function renderLiveParticipantList(){
  const box=document.getElementById('liveParticipantList');
  if(!box) return;
  const oldScroll=box.scrollTop;
  const ordered=[...visibleLiveRows()].sort((a,b)=>{
    if(a.is_test&&!b.is_test) return 1;
    if(!a.is_test&&b.is_test) return -1;
    return String(a.participant_id).localeCompare(String(b.participant_id));
  });
  const formalCount=ordered.filter(x=>!x.is_test).length;
  const testCount=ordered.filter(x=>x.is_test).length;
  const toolbar=`<div class="live-list-toolbar"><strong>${formalCount}名学生</strong>${testCount?`<span class="small">${testCount}个测试号</span>`:''}</div>`;
  box.innerHTML=toolbar+(ordered.map(x=>{
    const [label,cls]=liveStatusMeta(x.live_status);
    const gradeText=x.is_test?'测试账号':`${esc(x.grade||'—')}年级`;
    const testBadge=x.is_test?' <span class="badge test-badge">测试</span>':'';
    const preview=x.last_student_message_preview?`<div class="live-preview">${esc(x.last_student_message_preview)}</div>`:'';
    return `<button class="live-student ${x.is_test?'test-account ':''}${liveSelectedParticipantId===x.participant_id?'selected':''}" data-id="${x.participant_id}" type="button"><div class="live-student-top"><strong>${x.participant_id}${testBadge}</strong><span class="live-status ${cls}">${label}</span></div><div class="live-student-meta"><span>${gradeText}</span><span>${x.read_error?'读取失败':(x.user_turn_count==null?'消息待核对':`${x.user_turn_count}条提问`)}</span><span>${x.task_field_label?esc(x.task_field_label):x.workshop_record_count?'专项记录 '+x.workshop_record_count+' 条':'—'}</span></div>${preview}</button>`;
  }).join('') || '<div class="small">暂无学生</div>');
  box.scrollTop=oldScroll;
  box.querySelectorAll('.live-student').forEach(btn=>btn.onclick=()=>selectLiveParticipant(btn.dataset.id));
}

function liveMessageHtml(id,sid,m){
  const who=m.role==='assistant'?'AI':'学生';
  const stage=m.task_field_label?` · ${esc(m.task_field_label)}`:'';
  const latency=m.role==='assistant'&&m.ai_latency_ms!=null?` · ${(Number(m.ai_latency_ms)/1000).toFixed(1)}s`:'';
  const failed=m.request_failed?' · 请求失败':'';
  const route=m.agent_route?` · 系统路由 ${esc(m.agent_route)}${m.scaffold_triggered?' · 已触发支架':''}`:'';
  return `<div class="live-bubble ${m.role==='assistant'?'assistant':'user'}"><div class="live-msg-meta"><strong>${who}</strong><span>${esc(m.created_at||'')}${stage}${latency}${failed}${route}</span></div><div class="live-msg-text">${esc(m.content||'')}</div>${(m.attachments||[]).length?`<div class="photo-grid chat-photos">${m.attachments.map(a=>chatImage(id,sid,a)).join('')}</div>`:''}</div>`;
}

function liveActivityRows(){
  const rows=[];
  const labelForEvent=(e)=>{
    const d=e?.data||{};
    const secs=d.duration_ms!=null?`${(Number(d.duration_ms)/1000).toFixed(1)}秒`:'';
    const chars=d.max_chars||d.current_chars||d.initial_chars||0;
    switch(e.type){
      case 'ai_draft_started': return ['开始输入AI问题', chars?`当前/初始 ${chars} 字`: ''];
      case 'ai_draft_deleted_unsent': return ['删除未发送', [chars?`最多 ${chars} 字`:'',secs,d.edit_count?`编辑 ${d.edit_count} 次`:''].filter(Boolean).join(' · ')];
      case 'ai_draft_left_unsent': return ['草稿未发送', [chars?`${chars} 字`:'',secs,d.reason?`原因 ${d.reason}`:''].filter(Boolean).join(' · ')];
      case 'ai_draft_sent': return ['发送AI问题', [d.final_chars?`${d.final_chars} 字`:'',secs].filter(Boolean).join(' · ')];
      case 'chat_history_revisit': return ['回看旧AI回复', d.dwell_ms?`停留约 ${(Number(d.dwell_ms)/1000).toFixed(1)}秒`: ''];
      case 'ai_request_started': return ['AI开始处理', d.task_field_label||''];
      case 'help_seeking_route_decision': return ['系统求助路由（非正式编码）', [d.agent_route||'',d.scaffold_triggered?'触发EHS支架':'未触发支架',d.route_parse_status&&d.route_parse_status!=='ok'?`解析 ${d.route_parse_status}`:''].filter(Boolean).join(' · ')];
      case 'ai_request_completed': return ['AI回复完成', d.ai_latency_ms!=null?`${(Number(d.ai_latency_ms)/1000).toFixed(1)}秒`:''];
      case 'ai_request_failed': return ['AI请求异常', d.error||''];
      case 'ai_opened': return ['打开AI助手', ''];
      case 'session_submitted': return ['提交本课次任务', ''];
      case 'task_started': return ['进入本课次任务', ''];
      default: return null;
    }
  };
  for(const e of liveDetailCache.events||[]){
    const meta=labelForEvent(e); if(!meta) continue;
    rows.push({at:e.at||'', kind:'event', title:meta[0], detail:meta[1]||'', index:Number(e.event_index||0)});
  }
  for(const r of liveDetailCache.revisions||[]){
    const detail=[`V${r.field_revision_no||r.revision_index||''}`, r.seconds_since_last_ai_reply!=null&&r.last_ai_message_id?`距AI回复 ${r.seconds_since_last_ai_reply}s`: '', r.save_reason?`保存：${r.save_reason}`:''].filter(Boolean).join(' · ');
    rows.push({at:r.created_at||'', kind:'revision', title:`修改任务字段「${r.field_label||r.field_key||'任务文字'}」`, detail, index:Number(r.revision_index||0)});
  }
  return rows.sort((a,b)=>Date.parse(a.at||0)-Date.parse(b.at||0)).slice(-50);
}
function liveActivityHtml(){
  const list=liveActivityRows();
  return `<div class="live-activity-head"><div><strong>行为轨迹</strong><div class="small">仅记录可观察事件</div></div></div><div class="live-activity-list">${list.length?list.map(x=>`<div class="live-activity-item ${x.kind}"><div class="live-activity-time">${esc(refreshClockText(x.at)||'—')}</div><div><strong>${esc(x.title)}</strong>${x.detail?`<div class="small">${esc(x.detail)}</div>`:''}</div></div>`).join(''):'<div class="live-empty compact">暂无行为事件。</div>'}</div>`;
}

async function selectLiveParticipant(id, forceScroll=true){
  liveSelectedParticipantId=id;
  liveDetailCache={id,session_id:'',messages:[],events:[],revisions:[]};
  renderLiveParticipantList();
  await loadLiveParticipant(id, forceScroll, true);
}

const maxIdx=(arr,key)=>arr.reduce((m,x)=>Math.max(m,Number(x?.[key]||0)),0);
function mergeByIndex(current, incoming, key){
  const map=new Map((current||[]).map(x=>[Number(x?.[key]||0),x]));
  for(const x of incoming||[]) map.set(Number(x?.[key]||0),x);
  return [...map.values()].sort((a,b)=>Number(a?.[key]||0)-Number(b?.[key]||0));
}

function renderLiveParticipantPane(id,d,forceScroll=false){
  const pane=document.getElementById('liveChatPane'); if(!pane) return;
  const oldScroll=pane.querySelector('.live-chat-messages');
  const nearBottom=oldScroll?oldScroll.scrollHeight-oldScroll.scrollTop-oldScroll.clientHeight<80:true;
  const oldActivity=pane.querySelector('.live-activity-list');
  const activityNearBottom=oldActivity?oldActivity.scrollHeight-oldActivity.scrollTop-oldActivity.clientHeight<60:true;
  const x=d.summary||{};
  const [label,cls]=liveStatusMeta(x.live_status);
  const msgs=liveDetailCache.messages||[];
  pane.innerHTML=`<div class="live-chat-head"><div><div class="row"><strong>${esc(id)}</strong><span class="live-status ${cls}">${label}</span></div><div class="small">${esc(TeacherLessonNames.number(d.session_id)!=null?'第'+TeacherLessonNames.number(d.session_id)+'节':d.session_id||'')} · 学生消息 ${x.read_error?'读取失败':x.user_turn_count??'—'} · AI回复 ${x.read_error?'读取失败':x.assistant_turn_count??'—'}${x.task_field_label?` · 当前/最近：${esc(x.task_field_label)}`:''}</div></div><div class="live-detail-actions"><button class="btn ghost mini toggle-live-activity" type="button" aria-expanded="${liveActivityExpanded}" aria-controls="liveActivityPanel">${liveActivityExpanded?'收起行为轨迹':'行为轨迹'}</button><button class="btn ghost mini open-full-detail" data-id="${esc(id)}" type="button">完整记录</button></div></div><div class="live-detail-body ${liveActivityExpanded?'activity-open':'activity-closed'}"><div class="live-chat-messages">${msgs.length?msgs.map(m=>liveMessageHtml(id,d.session_id,m)).join(''):'<div class="live-empty">当前课次还没有AI对话。</div>'}${x.processing?'<div class="live-thinking"><span class="spinner-inline"></span>AI正在处理学生刚刚发送的问题…</div>':''}</div><aside class="live-activity-panel" id="liveActivityPanel" ${liveActivityExpanded?'':'hidden'}>${liveActivityHtml()}</aside></div>`;
  pane.querySelector('.open-full-detail')?.addEventListener('click',()=>detail(id,true));
  pane.querySelector('.toggle-live-activity')?.addEventListener('click',e=>{liveActivityExpanded=!liveActivityExpanded;const body=pane.querySelector('.live-detail-body'),panel=pane.querySelector('#liveActivityPanel');body.classList.toggle('activity-open',liveActivityExpanded);body.classList.toggle('activity-closed',!liveActivityExpanded);panel.hidden=!liveActivityExpanded;e.currentTarget.setAttribute('aria-expanded',String(liveActivityExpanded));e.currentTarget.textContent=liveActivityExpanded?'收起行为轨迹':'行为轨迹';});
  const sc=pane.querySelector('.live-chat-messages'); if(sc&&(forceScroll||nearBottom)) sc.scrollTop=sc.scrollHeight;
  const ac=pane.querySelector('.live-activity-list'); if(ac&&activityNearBottom) ac.scrollTop=ac.scrollHeight;
}

async function loadLiveParticipant(id=liveSelectedParticipantId, forceScroll=false, reset=false){
  if(!id) return;
  const pane=document.getElementById('liveChatPane'); if(!pane) return;
  if(reset||liveDetailCache.id!==id) liveDetailCache={id,session_id:'',messages:[],events:[],revisions:[]};
  const afterMessage=maxIdx(liveDetailCache.messages,'message_index');
  const afterEvent=maxIdx(liveDetailCache.events,'event_index');
  const afterRevision=maxIdx(liveDetailCache.revisions,'revision_index');
  try{
    const request=++liveDetailSeq,sid=viewedSid();const d=await api(`/live/${id}?session_id=${encodeURIComponent(sid)}&afterMessage=${afterMessage}&afterEvent=${afterEvent}&afterRevision=${afterRevision}&full=${reset?1:0}`);if(request!==liveDetailSeq||sid!==viewedSid()||id!==liveSelectedParticipantId)return;
    if(liveDetailCache.session_id && liveDetailCache.session_id!==d.session_id){
      liveDetailCache={id,session_id:d.session_id,messages:[],events:[],revisions:[]};
      return loadLiveParticipant(id,forceScroll,true);
    }
    liveDetailCache.session_id=d.session_id||liveDetailCache.session_id;
    liveDetailCache.messages=mergeByIndex(liveDetailCache.messages,d.chat_messages,'message_index');
    liveDetailCache.events=mergeByIndex(liveDetailCache.events,d.events,'event_index');
    liveDetailCache.revisions=mergeByIndex(liveDetailCache.revisions,d.revisions,'revision_index');
    renderLiveParticipantPane(id,d,forceScroll);
  }catch(e){ pane.innerHTML=`<div class="notice warn">实时对话读取失败：${esc(e.message)}</div>`; }
}

function mergeLiveStatuses(payload){
  const map=new Map(rows.map(x=>[x.participant_id,x]));
  for(const x of payload?.rows||[]){
    const current=map.get(x.participant_id);
    if(current) Object.assign(current,x); else rows.push(x);
  }
}

async function refreshLiveMonitor({force=false}={}){
  if((!liveAutoRefresh&&!force)||document.hidden) return;
  if(liveRefreshing){ liveRefreshQueued=true; setLiveRefreshState('上一轮仍在刷新，已排队下一次…','busy'); return; }
  liveRefreshing=true;
  const btn=document.getElementById('liveRefresh'); if(btn){btn.disabled=true;btn.textContent='刷新中…';}
  setLiveRefreshState('正在轻量刷新…','busy');
  try{
    const sid=viewedSid(),fresh=await api('/live-statuses?session_id='+encodeURIComponent(sid));if(sid!==viewedSid())return;
    if(liveViewSid){liveViewRows=fresh.rows.map(x=>({...rows.find(r=>r.participant_id===x.participant_id),...x}));}else{mergeLiveStatuses(fresh);liveViewRows=null;}
    renderLiveParticipantList();
    if(fresh.partial){setLiveRefreshState(`有${fresh.failed_count}个账号读取失败，不能计为0轮。自动刷新已暂停，可点击「立即刷新」重试。`,'error');liveAutoRefresh=false;const toggle=document.getElementById('liveToggle');if(toggle)toggle.textContent='继续自动刷新';}
    if(liveSelectedParticipantId) await loadLiveParticipant(liveSelectedParticipantId,false,false);
    liveLastRefreshAt=fresh?.server_time||new Date().toISOString();
    if(!fresh.partial)setLiveRefreshState(`已更新 ${refreshClockText(liveLastRefreshAt)}`,'ok');
  }catch(e){
    setLiveRefreshState(`刷新失败：${e.message}`,'error');
  } finally {
    liveRefreshing=false;
    if(btn){btn.disabled=false;btn.textContent='立即刷新';}
    if(liveRefreshQueued){ liveRefreshQueued=false; setTimeout(()=>refreshLiveMonitor(),60); }
  }
}
function scheduleLiveTimer(){
  if(liveTimer) clearTimeout(liveTimer);
  if(!liveAutoRefresh||liveViewSid) return;
  liveTimer=setTimeout(async()=>{ await refreshLiveMonitor(); scheduleLiveTimer(); },LIVE_POLL_MS);
}
function startLiveTimer(){
  if(liveTimer) clearTimeout(liveTimer);
  if(settings?.active_session_id==='W9'){liveAutoRefresh=false;const toggle=document.getElementById('liveToggle');if(toggle)toggle.textContent='继续自动刷新';setLiveRefreshState('自动刷新已暂停');document.getElementById('wsProgress')?.click();return;}
  refreshLiveMonitor().finally(scheduleLiveTimer);
}

document.getElementById('liveRefresh')?.addEventListener('click',async()=>{
  if(liveTimer)clearTimeout(liveTimer);
  await refreshLiveMonitor({force:true});
  if(!visibleLiveRows().some(r=>!r.is_test&&(r.started||r.submitted||r.user_turn_count>0||r.assistant_turn_count>0)))await verifyLiveRecords();
  if(liveAutoRefresh)scheduleLiveTimer();
});
document.getElementById('liveToggle')?.addEventListener('click',e=>{
  liveAutoRefresh=!liveAutoRefresh;
  e.currentTarget.textContent=liveAutoRefresh?'暂停自动刷新':'继续自动刷新';
  if(liveAutoRefresh){ refreshLiveMonitor().finally(scheduleLiveTimer); }
  else { if(liveTimer) clearTimeout(liveTimer); liveTimer=null; setLiveRefreshState('自动刷新已暂停'); }
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){ if(liveTimer) clearTimeout(liveTimer); liveTimer=null; }
  else if(liveAutoRefresh){ refreshLiveMonitor().finally(scheduleLiveTimer); }
});


async function verifyLiveRecords(){
 const sid=viewedSid();if(!sid)return;const seq=++liveCheckSeq,btn=document.getElementById('liveVerify'),status=document.getElementById('liveVerifyStatus');if(btn)btn.disabled=true;
 // Pause polling so that metadata-only results cannot replace verified data.
 liveAutoRefresh=false;if(liveTimer)clearTimeout(liveTimer);document.getElementById('liveToggle').textContent='继续自动刷新';
 liveViewRows=visibleLiveRows().map(r=>({...r}));let n=0,found=0,failed=0;
 try{let start=0;while(start!==null){const d=await api('/live-record-check/'+encodeURIComponent(sid)+'?start='+start);if(seq!==liveCheckSeq||sid!==viewedSid())return;for(const r of d.rows){const ix=liveViewRows.findIndex(x=>x.participant_id===r.participant_id);if(ix>=0)liveViewRows[ix]={...liveViewRows[ix],...r};else liveViewRows.push(r);if(r.record_found)found++;if(r.read_error||r.count_mismatch)failed++;n++}start=d.next;renderLiveParticipantList();status.textContent='已检查 '+n+'/30 · 找到 '+found+' 人的原始记录'+(failed?' · '+failed+' 人需核查':'')}
 status.textContent=found?'原始记录：'+found+' 人'+(failed?' · '+failed+' 人需核查':''):'本课当前存储未找到正式学生记录'+(failed?'（部分读取异常）':'')+'；可查看其他课次或历史存储检查。';
 }catch(e){if(seq===liveCheckSeq)status.textContent='原始记录检查中断：'+e.message}finally{if(seq===liveCheckSeq&&btn)btn.disabled=false}
}
document.getElementById('liveVerify')?.addEventListener('click',verifyLiveRecords);
document.getElementById('liveSessionSelect')?.addEventListener('change',async e=>{
 ++liveCheckSeq;++liveDetailSeq;liveViewSid=e.target.value;liveViewRows=null;liveSelectedParticipantId='';liveDetailCache={id:'',session_id:'',messages:[],events:[],revisions:[]};document.getElementById('liveChatPane').innerHTML='<div class="live-empty">选择学生查看AI对话。</div>';document.getElementById('liveVerifyStatus').textContent='';document.getElementById('liveVerify').disabled=false;
 if(liveTimer)clearTimeout(liveTimer);liveAutoRefresh=false;document.getElementById('liveToggle').textContent='继续自动刷新';await refreshLiveMonitor({force:true});if(!visibleLiveRows().some(r=>!r.is_test&&(r.started||r.submitted||r.user_turn_count>0||r.assistant_turn_count>0)))await verifyLiveRecords();
});

async function loadHistorySummary(){
  const box=document.getElementById('historySummary'); if(!box) return;
  try{
    const data=await api('/history-summary');
    box.innerHTML=data.map(x=>`<div class="history-session-card ${settings?.active_session_id===x.session_id?'current':''}"><div class="row between"><strong>${x.session_id}</strong><span class="small">${esc(x.title||'')}</span></div><div class="history-metrics"><span>有记录学生 <b>${x.started}</b></span><span>有聊天文件学生 <b>${x.ai_used}</b></span><span>原始消息对象 <b>${x.raw_chat_message_files??"—"}</b></span></div></div>`).join('');
  }catch(e){ box.innerHTML=`<div class="notice warn">历史课次读取失败：${esc(e.message)}</div>`; }
}
document.getElementById('refreshHistory')?.addEventListener('click',loadHistorySummary);

async function runDiagnostics(){
  const box=document.getElementById('diagnosticResult');
  box.innerHTML='<div class="detail-loading"><span class="spinner-inline"></span>正在只读检查存储…</div>';
  try{
    const d=await api('/storage-diagnostics');
    const sessions=Object.entries(d.by_session||{}).map(([sid,x])=>`<tr><td>${sid}</td><td>${x.records}</td><td>${x.messages}</td><td>${x.events}</td><td>${x.revisions}</td></tr>`).join('');
    const archives=(d.recent_reset_archives||[]).map(a=>`<div class="archive-row"><div><strong>${esc(a.participant_id)} ${esc(a.session_id)}</strong><div class="small">${esc(a.archived_at||'')} · ${esc(a.reason||'')}</div></div></div>`).join('');
    const snap=d.protected_pre_w3_snapshot;
    const snapHtml=snap?`<div class="notice safe-snapshot"><strong>W1/W2/W3干预前安全快照已存在</strong><br><span class="small">${esc(snap.created_at||'')} · ${Number(snap.copied_objects||0)} 个原始对象 · 前缀 <code>${esc(snap.prefix||'')}</code></span><div class="row" style="margin-top:10px"><a class="btn ghost mini" href="#exports">下载安全快照ZIP（到数据导出）</a></div></div>`:`<div class="notice warn"><strong>尚未创建W1/W2/W3干预前安全快照。</strong><br><span class="small">可从历史原始备份下载已有资料；请勿临时生成历史记录。</span></div>`;
    box.innerHTML=`<div class="notice"><strong>当前存储：</strong><code>${esc(d.storage?.root_prefix||'')}</code><br><span class="small">Blob：${esc(d.storage?.blob_store_name||'—')} · 对象总数 ${d.object_count} · 可恢复重置归档 ${d.reset_archive_count}</span></div>${snapHtml}<div class="table-wrap"><table class="admin-table"><thead><tr><th>课次</th><th>record</th><th>messages</th><th>events</th><th>revisions</th></tr></thead><tbody>${sessions}</tbody></table></div>${archives?`<h4>最近可恢复归档</h4><div class="archive-list">${archives}</div>`:'<p class="small">当前没有通过后台“重置”产生的可恢复归档。</p>'}`;


  }catch(e){box.innerHTML=`<div class="notice warn">诊断失败：${esc(e.message)}</div>`;}
}
document.getElementById('runDiagnostics')?.addEventListener('click',runDiagnostics);

async function resetOne(id, sid) {
  const ok = confirm(`确定重置 ${id} 的 ${sid} 记录吗？\n\n会清空该课次当前的进入时间、AI时间、聊天、任务文字、提交状态和作品引用。重置前会自动保存后台归档。`);
  if (!ok) return;
  try {
    const r = await api(`/participant/${id}/session/${sid}/reset`, { method: 'POST', body: JSON.stringify({ confirm: `${id}:${sid}` }) });
    alert(r.archived_previous ? '已重置，并保存了重置前归档。' : '该学生本课次没有活动数据，已保持为空。');
    await loadParticipants();
    if (selectedParticipantId === id) await detail(id, false);
  } catch (x) { alert(x.message); }
}


function taskImage(id, sid, key, p, label = '') {
  if (!p) return '';
  const href = `/express/api/image/${encodeURIComponent(id)}/${encodeURIComponent(sid)}/${encodeURIComponent(key)}/${encodeURIComponent(p.file_name)}`;
  return `<figure class="record-figure"><a target="_blank" href="${href}"><img src="${href}" alt="${esc(label || '任务作品')}"></a>${label ? `<figcaption>${esc(label)}</figcaption>` : ''}</figure>`;
}
function chatImage(id, sid, a) {
  if (!a?.file_name) return '';
  const href = `/express/api/chat-image/${encodeURIComponent(id)}/${encodeURIComponent(sid)}/${encodeURIComponent(a.file_name)}`;
  return `<a target="_blank" href="${href}"><img src="${href}" alt="聊天图片"></a>`;
}
function messages(id, sid, arr = []) {
  return arr.map(m => {
    const route=m.agent_route?`<div class="small">系统路由（仅执行记录，不是正式编码）：${esc(m.agent_route)}${m.scaffold_triggered?' · 已触发EHS支架':''}${m.route_parse_status&&m.route_parse_status!=='ok'?` · ${esc(m.route_parse_status)}`:''}</div>`:'';
    return `<div class="answer-block chat-record ${m.role === 'assistant' ? 'assistant-record' : 'student-record'}"><div><strong>${m.role === 'assistant' ? 'AI' : '学生'} · 第${m.message_index || '—'}条</strong><span class="small"> · ${esc(m.created_at || '')}</span></div>${route}<div class="record-text">${esc(m.content || '')}</div>${(m.attachments || []).length ? `<div class="photo-grid chat-photos">${m.attachments.map(a => chatImage(id, sid, a)).join('')}</div>` : ''}</div>`;
  }).join('') || '<p class="small empty-record">暂无聊天记录</p>';
}
function events(arr = []) {
  return arr.length ? `<details><summary class="small">查看系统事件（${arr.length}）</summary><pre>${esc(JSON.stringify(arr, null, 2))}</pre></details>` : '';
}
function revisions(arr = []) {
  return arr.length ? `<details><summary class="small">查看任务文本版本历史（${arr.length}）</summary><pre>${esc(JSON.stringify(arr, null, 2))}</pre></details>` : '';
}
function sessionHasData(x) {
  const r = x?.record || {};
  return Boolean(r.started_at || r.saved_at || r.submitted_at || x?.chat_session || (x?.chat_messages || []).length || (x?.events || []).length || (x?.revisions || []).length || Object.keys(r.artifacts || {}).length || Object.keys(r.text_fields || {}).length);
}

async function detail(id, scroll = false) {
  selectedParticipantId = id;
  const detailBox = document.getElementById('detail');
  detailBox.dataset.participantId = id;
  detailBox.innerHTML = `<span class="eyebrow">学生完整记录</span><h2>${esc(id)}</h2><div class="detail-loading"><span class="spinner-inline"></span>正在读取13周文字、作品、问卷和AI对话……</div>`;
  if (scroll) detailBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const d = await api(`/participant/${id}`);
    const sessionHtml = sessions.filter(s=>!s.hidden_from_platform).map(s => {
      const x = d.sessions?.[s.id] || { record: {}, chat_session: null, chat_messages: [], events: [], revisions: [] };
      const r = x.record || {};
      const arts = Object.entries(x.artifact_versions||r.artifact_versions||{}).flatMap(([key,versions])=>(Array.isArray(versions)?versions:[versions]).map(v=>[key,v]));
      const fieldLabels = Object.fromEntries((s.fields || []).map(f => [f.key, f.label]));
      const artifactLabels = Object.fromEntries((s.artifacts || []).map(a => [a.key, a.label]));
      const textEntries = Object.entries(r.text_fields || {}).filter(([, v]) => String(v || '').trim());
      const chatImages = (x.chat_messages || []).filter(m => m.message_has_image).length;
      const hasData = sessionHasData(x);
      const shouldOpen = hasData || s.id === settings?.active_session_id;
      return `<details class="answer-block session-detail ${hasData ? 'has-data' : 'no-data'}" ${shouldOpen ? 'open' : ''}><summary><strong>${esc(TeacherLessonNames.label(s))}</strong> ${hasData ? '<span class="badge">有记录</span>' : '<span class="small">暂无记录</span>'} ${r.submitted_at ? '<span class="badge">已提交</span>' : ''}</summary><p class="small">AI变体：${esc(r.ai_variant || x.chat_session?.ai_variant || '—')} ｜首次打开：${fmtSeconds(r.first_ai_open_latency_seconds)} ｜首次发消息：${fmtSeconds(r.first_user_message_latency_seconds)} ｜打开次数：${r.ai_open_count || 0} ｜聊天图片：${chatImages} ｜文本版本：${(x.revisions||[]).length}</p><h4>任务文字记录</h4>${textEntries.length ? textEntries.map(([k, v]) => `<div class="record-field"><strong>${esc(fieldLabels[k] || k)}</strong><div class="record-text">${esc(v)}</div></div>`).join('') : '<p class="small empty-record">暂无任务文字记录</p>'}<h4>任务作品 / 证据图片</h4>${arts.length ? `<div class="photo-grid">${arts.map(([k, p]) => taskImage(id, s.id, k, p, artifactLabels[k] || k)).join('')}</div>` : '<p class="small empty-record">暂无任务作品图片</p>'}<h4>AI聊天</h4>${messages(id, s.id, x.chat_messages)}${revisions(x.revisions||[])}${events(x.events)}<div class="row" style="margin-top:12px"><button class="btn danger ghost mini reset-session-detail" data-id="${id}" data-sid="${s.id}" type="button">重置这一课次</button></div></details>`;
    }).join('');

    detailBox.innerHTML = `<div class="row between detail-heading"><div><span class="eyebrow">学生完整数据</span><h2>${id}${d.participant.is_test ? ' · 教师测试号' : ''}</h2><p class="small">已读取该编号13周的任务文字、作品图片、问卷、AI完整对话、聊天图片、任务文本版本历史和时间戳。有数据的课次会自动展开。</p></div><button class="btn ghost mini" id="refreshDetail" type="button">刷新此学生记录</button></div>
      <div class="section"><h3>基本信息</h3><div class="grid two"><label>年级<input id="grade" value="${esc(d.participant.grade || '')}"></label><label>condition<select id="condition" ${d.participant.condition_fixed?'disabled':''}><option value="unassigned">unassigned</option><option value="A">A · 普通AI</option><option value="B">B · 求助支架</option></select>${d.participant.condition_fixed?`<span class="small">固定组别：${esc(d.participant.condition_fixed_reason||'系统固定')}</span>`:''}</label></div>${d.participant.is_test ? '<p class="small">该编号是教师测试号，不要求姓名校验。S00=支架模式，S99=普通AI。</p>' : `<label class="name-reset-label">登录姓名校验 <span class="small">${d.participant.login_name_hash ? '已设置。出于隐私，系统不保存也不显示姓名明文；如需更正，在下框重新输入。' : '尚未设置，学生现在无法用该编号登录。'}</span><input id="loginName" placeholder="输入姓名后保存；留空表示不修改" autocomplete="off"></label>`}<button class="btn secondary" id="saveMeta">保存</button></div>
      <div class="section"><h3>问卷</h3><div class="grid two"><div class="answer-block"><strong>候选后测（教师启用后）</strong><p class="small">${d.questionnaires?.post?.submitted_at?`已提交：${esc(d.questionnaires.post.submitted_at)}｜IHS=${esc(d.questionnaires.post.scores?.instrumental_mean??'')} EHS=${esc(d.questionnaires.post.scores?.executive_mean??'')} AHS=${esc(d.questionnaires.post.scores?.avoidance_mean??'')}`:'未提交'}</p></div><div class="answer-block"><strong>历史前测（如曾测试）</strong><p class="small">${d.questionnaires?.pre?.submitted_at?`保留但不进入当前正式分析：${esc(d.questionnaires.pre.submitted_at)}`:'无'}</p></div></div></div><div class="section"><h3>13周完整记录</h3>${sessionHtml}</div>`;
    document.getElementById('condition').value = d.participant.condition || 'unassigned';
    document.getElementById('refreshDetail').onclick = () => detail(id, false);
    document.getElementById('saveMeta').onclick = async () => {
      const payload = { grade: document.getElementById('grade').value, condition: document.getElementById('condition').value };
      const loginNameInput = document.getElementById('loginName');
      if (loginNameInput && loginNameInput.value.trim()) payload.login_name = loginNameInput.value.trim();
      await api(`/participant/${id}/meta`, { method: 'POST', body: JSON.stringify(payload) });
      await loadParticipants();
      await detail(id, false);
    };
    document.querySelectorAll('.reset-session-detail').forEach(btn => { if(!['S00','S99'].includes(btn.dataset.id)){btn.remove();return;}btn.onclick = () => resetOne(btn.dataset.id, btn.dataset.sid); });
    document.querySelectorAll('.p-row').forEach(tr => tr.classList.toggle('selected-row', tr.dataset.id === id));
  } catch (e) {
    detailBox.innerHTML = `<span class="eyebrow">学生完整记录</span><h2>${esc(id)}</h2><div class="notice warn"><strong>读取失败：</strong>${esc(e.message)}<br><span class="small">请点击下面按钮重试；如果仍失败，再查看部署日志。</span></div><button class="btn secondary" id="retryDetail" type="button">重新读取</button>`;
    document.getElementById('retryDetail').onclick = () => detail(id, false);
  }
}

check();

// v11.46: For HTTP-origin/browser-insecure ZIP restrictions, attempt a user-gesture
// fetch -> Blob URL download and surface actionable errors. HTTPS remains required
// for reliable secure downloads; large ZIP exports can still hit cloud time limits.
function installSafeExports(){
  const status=document.getElementById('exportProgress');
  if(!status) return;
  const notice=document.getElementById('exportNotice');
  if(location.protocol==='https:'){
    if(notice) notice.innerHTML='<strong>安全下载：</strong>当前站点使用 HTTPS。点击 ZIP 可直接保存；如果大文件失败，可使用下方 CSV / JSON 备份出口。';
    return; // HTTPS: use streamed browser downloads rather than buffering large pictures in RAM.
  }
  if(notice) notice.innerHTML='<strong>当前站点为 HTTP：</strong>部分浏览器会拦截ZIP下载。下面的下载按钮会尝试先在浏览器内获取文件、再保存；若仍失败，请用下方CSV/JSON出口临时备份，并尽快绑定HTTPS域名。';
  document.querySelectorAll('[data-export-download]').forEach(el=>el.addEventListener('click',async ev=>{
    if(location.protocol==='https:') return;
    ev.preventDefault();
    if(el.dataset.busy==='1') return;
    el.dataset.busy='1';
    const filename=el.dataset.name||'export';
    status.textContent=`正在获取 ${filename}，请保持后台打开，不要重复点击……`;
    try{
      const response=await fetch(el.getAttribute('href'),{credentials:'same-origin',cache:'no-store'});
      if(!response.ok){
        let message=`服务器返回 ${response.status}`;
        try{const obj=await response.json();message=obj.error||message;}catch{}
        throw new Error(message);
      }
      const blob=await response.blob();
      if(!blob.size) throw new Error('返回的是空文件，请检查服务器存储和日志');
      if(filename.endsWith('.zip')){
        const signature=new Uint8Array(await blob.slice(0,4).arrayBuffer());
        if(signature[0]!==80||signature[1]!==75) throw new Error('服务器没有返回有效ZIP内容，可能是请求超时或错误页面');
      }
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a'); link.href=url;link.download=filename;link.style.display='none';document.body.appendChild(link);
      link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      status.textContent=`已向浏览器发出保存请求：${filename}（${(blob.size/1048576).toFixed(2)} MB）。请到浏览器下载列表核对文件是否真正保存。`;
    }catch(err){
      status.textContent=`${filename} 下载失败：${err.message}。可用下方CSV/JSON临时备份；若显示不安全下载，请改用HTTPS域名。`;
    }finally{el.dataset.busy='0';}
  }));
}
installSafeExports();


// v11.47 - read-only measures and separate researcher human coding.
const researchSessionSelect=document.getElementById('measureSession');
if(researchSessionSelect){
  researchSessionSelect.innerHTML=Array.from({length:12},(_,i)=>`<option value="W${i+1}">W${i+1}</option>`).join('');
  researchSessionSelect.value='W5';
}
const measureStatus=document.getElementById('measureStatus');
const measurePanel=document.getElementById('measureCodingPanel');
let openMeasure={participant_id:'',session_id:''};
function setMeasureLinks(sid){
 document.getElementById('measureCsv').href='/express/api/admin/export/measurement.csv?session_id='+sid;
 document.getElementById('artifactCsv').href='/express/api/admin/export/artifact-versions.csv?session_id='+sid;
 document.getElementById('researchTablesZip').href='/express/api/admin/export/research-tables/'+sid+'.zip';
 document.getElementById('researchTablesZip').dataset.name='research_tables_'+sid+'.zip';
 document.getElementById('codingCsv').href='/express/api/admin/export/human-coding.csv?session_id='+sid;
 document.getElementById('processCsv').href='/express/api/admin/export/process-sequence.csv?session_id='+sid;
 document.getElementById('interviewCsv').href='/express/api/admin/export/interviews.csv?session_id='+sid;
}
const sumNumbers=(a,k)=>a.reduce((n,x)=>n+Number(x[k]||0),0);
async function loadResearchMeasurements(){
 const sid=researchSessionSelect.value;setMeasureLinks(sid);
 measureStatus.textContent=`正在读取 ${sid} 学生和历史事件，请稍候……`;
 document.getElementById('measureRefresh').disabled=true;
 try{
  const result=await api('/research/measurements?session_id='+sid);
  const a=result.rows||[];
  const noMsg=a.filter(x=>x.user_messages===0).length;
  const openedZero=a.filter(x=>x.ai_open_without_message).length;
  const pending=sumNumbers(a,'messages_pending_human_coding');
  document.getElementById('measureSummary').innerHTML=[
    ['30人中未发送AI消息',noMsg],['打开AI却未发送',openedZero],['学生消息总条数',sumNumbers(a,'user_messages')],['待人工编码消息',pending],['人工IHS',sumNumbers(a,'ihs_human')],['人工EHS',sumNumbers(a,'ehs_human')],
  ].map(([name,n])=>`<div class="summary-card"><strong>${esc(n)}</strong><span>${esc(name)}</span></div>`).join('');
  document.getElementById('measureRows').innerHTML=a.map(x=>`<tr>
     <td><strong>${esc(x.participant_id)}</strong></td><td>${esc(x.condition_at_time||x.condition_current||'—')}</td>
     <td>${x.ai_open_count}</td><td>${x.user_messages}</td>
     <td>${x.draft_unsent_deleted_events+x.draft_unsent_left_events}</td>
     <td>${x.chat_history_revisit_events}</td><td>${x.task_text_revisions}</td>
     <td>${x.ihs_human}/${x.ehs_human}</td><td>${x.messages_pending_human_coding}</td>
     <td><button class="btn ghost mini measure-code" data-id="${esc(x.participant_id)}" data-session="${sid}">逐条查看/编码</button></td></tr>`).join('');
  measureStatus.textContent=`${sid} 已统计30个正式编号，记录生成：${result.generated_at}。无AI消息不等于回避求助。`;
  document.querySelectorAll('.measure-code').forEach(el=>el.onclick=()=>loadResearchCoding(el.dataset.id,el.dataset.session));
  if(openMeasure.session_id===sid && openMeasure.participant_id)await loadResearchCoding(openMeasure.participant_id,sid);
  else measurePanel.innerHTML='';
 }catch(e){measureStatus.textContent='统计失败：'+e.message;}
 finally{document.getElementById('measureRefresh').disabled=false;}
}
async function loadResearchCoding(id,sid){
 openMeasure={participant_id:id,session_id:sid};
 measurePanel.innerHTML=`<div class="notice">正在读取 ${esc(id)} ${esc(sid)} 学生原始提问和人工编码……</div>`;
 try{
  const d=await api(`/research/coding/${id}/${sid}`);
  const codes=new Map(d.codings.map(x=>[Number(x.message_index),x]));
  let msgRows=d.messages.map(m=>{
    const c=codes.get(Number(m.message_index))||{};
    const opt=['','IHS','EHS','OTHER','NOT_HELP'].map(v=>`<option value="${v}" ${c.help_type===v?'selected':''}>${{'':'未编码','IHS':'IHS 工具性','EHS':'EHS 执行性','OTHER':'其他求助','NOT_HELP':'非求助消息'}[v]}</option>`).join('');
    const primaryOptions=[['','主过程未标'],['D','D 困难诊断'],['H','H 请求帮助'],['E','E 评价帮助'],['P','P 加工帮助'],['NONE','无可观察过程']].map(([v,label])=>`<option value="${v}" ${c.primary_process_code===v?'selected':''}>${label}</option>`).join('');
    const fineCodeChoices=[
      ['','细分类未标'],['D_EXPLICIT','D：明确困难/已尝试'],
      ['H_INSTRUMENTAL','H：请求线索/解释'],['H_EXECUTIVE','H：索取完整成果'],['H_CLARIFY','H：澄清先前提问'],['H_EXPLAIN','H：说明自己对问题的理解'],
      ['E_REASONED_AGREE','E：说明肯定建议的依据'],['E_REASONED_QUESTION','E：质疑具体建议'],['E_COMPARE','E：比较/验证建议'],
      ['P_REPORTED_ADOPT','P：报告采用建议'],['P_REPORTED_ADAPT','P：报告调整建议'],['P_REPORTED_REJECT','P：说明没有采用']
    ];
    const fineOptions=fineCodeChoices.map(([v,label])=>`<option value="${v}" ${c.fine_process_code===v?'selected':''}>${label}</option>`).join('');
    const pcs=['D','H','E','P'].map(v=>`<label style="display:inline-flex;gap:4px;align-items:center;margin-right:9px"><input type="checkbox" data-process="${v}" ${c.process_codes?.includes(v)?'checked':''}>${v}</label>`).join('');
    return `<article class="card research-code-card" data-index="${m.message_index}" style="margin-top:10px;padding:12px">
      <div class="row between"><strong>消息 #${m.message_index} · ${esc(m.created_at||'')}</strong><span class="small">智能体路由（不能代替人工）：${esc(m.agent_route_system||'未判别')}</span></div>
      <div class="record-text" style="margin:8px 0;white-space:pre-wrap">${esc(m.content||'')}</div>
      <div class="row" style="flex-wrap:wrap;gap:12px;align-items:center"><label>求助行为<select class="code-help-type">${opt}</select></label><div>过程证据：${pcs}</div><label>主过程（用于序列分析）<select class="code-primary-process">${primaryOptions}</select></label><label>可观察细分行为<select class="code-fine-process">${fineOptions}</select></label></div>
      <label class="small">判定依据/备注（可空）<input type="text" class="code-memo" maxlength="800" value="${esc(c.memo||'')}" placeholder="只记录可观察证据，不能凭猜测判定回避或理解"></label>
      <div class="row" style="margin-top:6px;justify-content:space-between"><span class="small code-saved">${c.updated_at?'最近保存 '+esc(c.updated_at):'尚未编码'}</span><button class="btn secondary mini code-save" type="button">保存该条编码</button></div>
    </article>`;
  }).join('');
  const ir=d.interview||{};
  const irOptions=[['no_difficulty','没有明显困难'],['solved_independently','遇到困难但自己解决'],['asked_teacher_peer','向教师或同伴求助'],['technical_access','设备/网络/平台限制'],['unsure_how_to_ask','不知道怎样表达问题'],['ai_trust_concern','担心AI不准确/不适合'],['possible_avoidance','可能存在回避迹象（待核实）'],['other','其他'],['unknown','尚不能判断']];
  const interviewHtml=`<div class="notice" style="margin-top:10px"><strong>非AI对话访谈归因（独立自陈证据）</strong><p class="small">访谈只记录学生的具体经历，下面原因可多选；不问AI≠回避求助。即使学生有AI对话，也可记录某课次未发送的具体情境。</p>
  <label>是否自述遇到困难<select id="intDifficulty"><option value="unknown" ${!ir.difficulty||ir.difficulty==='unknown'?'selected':''}>无法判断</option><option value="yes" ${ir.difficulty==='yes'?'selected':''}>遇到过</option><option value="no" ${ir.difficulty==='no'?'selected':''}>没有</option></select></label>
  <div style="display:flex;flex-wrap:wrap;gap:10px;margin:8px 0">${irOptions.map(([v,caption])=>`<label style="display:flex;align-items:center;gap:4px"><input class="interview-reason" type="checkbox" value="${v}" ${(ir.reasons||[]).includes(v)?'checked':''}>${caption}</label>`).join('')}</div>
  <label>访谈纪要（避免收集不必要个人信息）<input id="intMemo" maxlength="1000" value="${esc(ir.memo||'')}" placeholder="学生举出的具体困难、求助来源及不问AI的原话摘要"></label>
  <div class="row" style="margin-top:8px"><button class="btn secondary mini" type="button" id="saveInterview">保存访谈归因</button><span class="small" id="interviewStatus">${ir.recorded_at?'已保存 '+esc(ir.recorded_at):'尚无访谈记录'}</span></div></div>`;
  const assessments=new Map((d.artifact_assessments||[]).map(x=>[x.version_id,x]));
  const versions=Object.entries(d.artifact_versions||{}).flatMap(([key,items])=>items.map((v,i)=>({...v,artifact_key:key,ordinal:i+1})));
  const artHtml=versions.length?`<h4 style="margin-top:18px">作品版本与AI建议使用核实</h4><p class="small">时间先后、学生自述及AI关联均不是因果证明。请结合原聊天与两版原图判断；无法确认请选择“证据不足”。</p>${versions.map(v=>{
   const c=assessments.get(v.version_id)||{};
   const verificationOpts=[['pending','未编码'],['evidence_supported','图纸和聊天有明确一致证据'],['reported_only','仅学生报告'],['unclear','证据不足/无法判断'],['not_linked','未见AI关联证据']];
   const natureOpts=[['unknown','未判定'],['substantive','实质性结构/方案修改'],['minor','文字/外观小修改'],['correction','误传更正'],['no_change','未见实质变化']];
   return `<article class="card artifact-evidence-card" data-version-id="${esc(v.version_id)}" style="padding:12px;margin:8px 0"><strong>${esc(v.artifact_key)} · 第${v.ordinal}版（${esc(v.kind||'旧版')}）</strong><p class="small">${esc(v.uploaded_at||'')}；学生报告来源：${esc(v.change_source||'未填')}；关联AI回复：${esc(v.ai_message_id||'未选择')}</p><div class="record-text">${esc(v.change_note||'无修改说明')}</div><div class="row" style="gap:12px;flex-wrap:wrap"><label>AI影响证据<select class="artifact-verified">${verificationOpts.map(([value,t])=>`<option value="${value}" ${c.verification===value?'selected':''}>${t}</option>`).join('')}</select></label><label>作品变化类型<select class="artifact-nature">${natureOpts.map(([value,t])=>`<option value="${value}" ${c.change_nature===value?'selected':''}>${t}</option>`).join('')}</select></label></div><label>证据/核对依据<input class="artifact-evidence-note" maxlength="800" value="${esc(c.evidence_note||'')}" placeholder="例如：AI消息编号、版本间差异、与学生谈话记录"></label><div class="row"><button class="btn secondary mini save-artifact-assessment" type="button">保存版本核实</button><span class="small artifact-assessment-status"></span></div></article>`;
 }).join('')}`:'<p class="small">该课暂无上传图纸记录。</p>';
  let productHtml='';
  if(sid==='W10'){
   const p=await api(`/research/product-scores/${id}`); const pRows=p.scores||[];
   productHtml=`<article class="card" style="margin-top:16px;padding:16px"><h3>W10最终实体作品辅助评分（只评产品，不评设计过程）</h3>
   <p class="small">建议两名独立评分者使用不同代号分别评分。必须查看实体或统一铅笔测试；若只看到照片，请在观察条件如实选择，无法判断的维度留空，不能打0。分组信息不作为评分依据。</p>
   <p class="small">已有评分：${pRows.length?pRows.map(x=>esc(x.rater_id)+'（'+(x.complete?x.total+'/12':'未完成')+'）').join('，'):'尚无'}</p>
   <div class="row" style="flex-wrap:wrap;gap:12px"><label>评分者代号<input id="productRater" value="rater1" maxlength="24" placeholder="如 rater1 / rater2"></label>
   <label>实际观察条件<select id="productObservation"><option value="unknown">未知/尚未观察</option><option value="physical_test">看到实体并完成统一铅笔功能测试</option><option value="physical_no_test">只看到实体，没有统一测试</option><option value="photo_only">仅作品照片</option></select></label></div>
   <div class="row" style="flex-wrap:wrap;gap:14px;margin:10px 0">${[
    ['functionality','功能有效性：铅笔固定及基本绘画功能'],['stability_safety','结构稳定与安全'],
    ['user_fit','针对使用者精细动作限制的适配性'],['novelty','产品设计新颖性']
   ].map(([key,label])=>`<label>${label}<select class="product-dim" data-dim="${key}"><option value="">未观察/未评分</option>${[0,1,2,3].map(n=>`<option value="${n}">${n}分</option>`).join('')}</select></label>`).join('')}</div>
   <label>评分证据/不能判断原因<textarea id="productNote" maxlength="1000" rows="2"></textarea></label>
   <button class="btn secondary mini" type="button" id="productSave">单独保存评分（不改学生作品）</button><span class="small" id="productSaveStatus"></span></article>`;
  }
  measurePanel.innerHTML=`<h3>${esc(id)} · ${esc(sid)} 人工编码</h3><p class="small">原文保留在平台，不在编码时改写；“OTHER”和“非求助消息”分开。过程可多选D困难诊断 / H求助 / E评价帮助 / P加工帮助。编码是研究者判断，不是系统自动结果。</p>${interviewHtml}${msgRows||'<div class="notice">该学生在此课次没有发送任何AI消息。需要访谈确认原因，不能记为回避求助。</div>'}${artHtml}${productHtml}`;
  document.getElementById('productSave')?.addEventListener('click',async()=>{
    const btn=document.getElementById('productSave'),status=document.getElementById('productSaveStatus');
    const scores=Object.fromEntries([...document.querySelectorAll('.product-dim')].map(el=>[el.dataset.dim,el.value]));
    btn.disabled=true;status.textContent='保存中…';
    try{const saved=await api('/research/product-scores',{method:'POST',body:JSON.stringify({participant_id:id,rater_id:document.getElementById('productRater').value,observation_level:document.getElementById('productObservation').value,scores,note:document.getElementById('productNote').value})});status.textContent='已保存 '+saved.updated_at+'；总分 '+(saved.total??'未完成')+'/12';}
    catch(e){status.textContent='评分保存失败：'+e.message;}finally{btn.disabled=false;}
  });
  document.getElementById('saveInterview')?.addEventListener('click',async()=>{
    const btn=document.getElementById('saveInterview');btn.disabled=true;
    const status=document.getElementById('interviewStatus');status.textContent='正在保存……';
    try{const record=await api('/research/interview',{method:'POST',body:JSON.stringify({participant_id:id,session_id:sid,difficulty:document.getElementById('intDifficulty').value,reasons:[...document.querySelectorAll('.interview-reason:checked')].map(x=>x.value),memo:document.getElementById('intMemo').value})});status.textContent='已保存 '+record.recorded_at;}
    catch(e){status.textContent='保存失败：'+e.message;}
    finally{btn.disabled=false;}
  });
  measurePanel.querySelectorAll('.save-artifact-assessment').forEach(b=>b.onclick=async()=>{
   const card=b.closest('.artifact-evidence-card'),status=card.querySelector('.artifact-assessment-status');b.disabled=true;status.textContent='正在保存…';
   try{const saved=await api('/research/artifact-assessment',{method:'POST',body:JSON.stringify({participant_id:id,session_id:sid,version_id:card.dataset.versionId,verification:card.querySelector('.artifact-verified').value,change_nature:card.querySelector('.artifact-nature').value,evidence_note:card.querySelector('.artifact-evidence-note').value,coder:'researcher1'})});status.textContent='已保存 '+saved.updated_at;}
   catch(e){status.textContent='保存失败：'+e.message;}finally{b.disabled=false;}
  });
  measurePanel.querySelectorAll('.code-save').forEach(b=>b.onclick=async()=>{
    const item=b.closest('.research-code-card');const index=Number(item.dataset.index);
    const helpType=item.querySelector('.code-help-type').value;
    const processCodes=[...item.querySelectorAll('[data-process]:checked')].map(x=>x.dataset.process);
    const memo=item.querySelector('.code-memo').value;
    const primaryProcess=item.querySelector('.code-primary-process').value;const fineProcess=item.querySelector('.code-fine-process').value;
    b.disabled=true;const status=item.querySelector('.code-saved');status.textContent='正在保存…';
    try{
      const saved=await api('/research/coding',{method:'POST',body:JSON.stringify({participant_id:id,session_id:sid,message_index:index,help_type:helpType,process_codes:processCodes,primary_process_code:primaryProcess,fine_process_code:fineProcess,memo,coder:'researcher1'})});
      status.textContent='保存成功 '+saved.updated_at+' · 版本 '+saved.revision;
    }catch(e){status.textContent='保存失败：'+e.message;}
    finally{b.disabled=false;}
  });
 }catch(e){measurePanel.innerHTML=`<div class="notice warn">读取逐条编码失败：${esc(e.message)}</div>`;}
}
document.getElementById('measureRefresh')?.addEventListener('click',loadResearchMeasurements);
researchSessionSelect?.addEventListener('change',()=>{openMeasure={participant_id:'',session_id:''};setMeasureLinks(researchSessionSelect.value);});

// Split-by-student backup as a fallback when an entire session ZIP is too large.
const historyOneSid=document.getElementById('historySessionOne');
const historyOneStudent=document.getElementById('historyStudentOne');
const historyOneLink=document.getElementById('historyOneDownload');
if(historyOneSid&&historyOneStudent&&historyOneLink){
 historyOneSid.innerHTML=Array.from({length:12},(_,i)=>`<option value="W${i+1}">W${i+1}</option>`).join('');
 historyOneSid.value='W5';
 historyOneStudent.innerHTML=Array.from({length:30},(_,i)=>`<option value="S${String(i+1).padStart(2,'0')}">S${String(i+1).padStart(2,'0')}</option>`).join('');
 const sync=()=>{historyOneLink.href=`/express/api/admin/export/history-session/${historyOneSid.value}.zip?participant_id=${historyOneStudent.value}`;historyOneLink.dataset.name=`original_history_${historyOneSid.value}_${historyOneStudent.value}.zip`;};
 historyOneSid.addEventListener('change',sync);
 historyOneStudent.addEventListener('change',sync);
 sync();
}

// v11.56: read-only recovery user interface. Does not write any research data.
(function(){
 const ids=document.getElementById('recoveryId'),sid=document.getElementById('recoverySession');
 if(!ids||!sid)return;
 ids.innerHTML=Array.from({length:30},(_,i)=>`<option value="S${String(i+1).padStart(2,'0')}">S${String(i+1).padStart(2,'0')}</option>`).join('');
 sid.innerHTML=Array.from({length:12},(_,i)=>`<option value="W${i+1}">W${i+1}</option>`).join('');sid.value='W4';
 document.getElementById('recoveryProbe').onclick=async()=>{const dest=document.getElementById('recoveryResult');dest.textContent='正在只读检查…';try{dest.textContent=JSON.stringify(await api('/recovery/probe'),null,2);}catch(e){dest.textContent='读取失败（不代表数据为0）：'+e.message;}};
 document.getElementById('recoveryDownload').onclick=()=>{const url=`/express/api/admin/recovery/backup/${encodeURIComponent(ids.value)}/${encodeURIComponent(sid.value)}.zip`;const a=document.createElement('a');a.href=url;a.download='';document.body.appendChild(a);a.click();a.remove();};
})();
