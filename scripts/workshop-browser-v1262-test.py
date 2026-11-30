"""Actual Chromium DOM/IndexedDB interactions against mocked HTTP API.
Does NOT validate real Express routing, EdgeOne, Coze, or school network.
Run: python scripts/workshop-browser-v1262-test.py (requires playwright and Chromium).
"""
import asyncio, base64, csv, io, json, os, re, shutil, subprocess, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.async_api import async_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
FORMS=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {FORMS,publicForm} from './src/config/workshopAssessment.js';console.log(JSON.stringify(FORMS.map(publicForm)))"],cwd=ROOT))
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/B1sAAAAASUVORK5CYII=')
class Handler(SimpleHTTPRequestHandler):
 def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT/'public')))
threading.Thread(target=server.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{server.server_port}'
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('chromium-browser') or shutil.which('google-chrome'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  ctx=await browser.new_context(accept_downloads=True,viewport={'width':900,'height':1000})
  page=await ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  await page.add_init_script("sessionStorage.setItem('participant_id','S01');sessionStorage.setItem('participant_login_verified','11.12');sessionStorage.setItem('cohort_revision','mock-revision');")
  saved={}; ops={};images=[];attempts=[];calls=[];block_submit=False;slow_first=asyncio.Event();first_started=asyncio.Event();fail_batch=False
  def state():return {'id':'S01','status':{'assessment':all(saved.get(k,{}).get('complete') for k in ['knowledge','survey']),'portfolio':False,'review':False,'practice':False,'vote':False,'reflection':False,'improve':False},'assessment_only':True,'review_mode':'onsite','vote_state':'not_open','assessment_ready':True}
  async def handler(route):
   nonlocal block_submit, fail_batch
   req=route.request;url=urlparse(req.url);path=url.path.split('/express/api/')[-1];qs=parse_qs(url.query);calls.append(path)
   async def out(data,status=200,headers=None):await route.fulfill(status=status,content_type='application/json',body=json.dumps(data,ensure_ascii=False),headers=headers or {})
   if path=='workshop/state' or path=='workshop/control-state':return await out(state())
   if path=='workshop/assessments':return await out({'forms':[dict(f,saved=saved.get(f['id'])) for f in FORMS]})
   if path=='workshop/assessment':
    d=req.post_data_json;attempts.append(d.copy());op=d['operation_id'];f=d['assessment_id'];
    if d['submit'] and block_submit:
     # Server may have committed, but the client did not receive an acknowledgement.
     r={**d,'complete':True,'submitted_at':'2026-11-30T00:00:00Z','saved_at':'2026-11-30T00:00:00Z'};ops[op]=r;saved[f]=r;await route.abort();return
    r=ops.get(op) or (saved[f] if f in saved and saved[f].get('complete') else {**d,'complete':d['submit'],'saved_at':'2026-11-30T00:00:00Z'});ops[op]=r;saved[f]=r;return await out(r)
   if path=='workshop/portfolio':return await out({'portfolio':None,'history':{'oldSteps':{},'warnings':[]},'design':[],'work':list(reversed(images))})
   if path=='workshop/image':
    raw=req.post_data_buffer;op=re.search(rb'name="operation_id"\r\n\r\n([^\r]+)',raw).group(1).decode();attempts.append({'image':op})
    if not images and not first_started.is_set():first_started.set();await slow_first.wait()
    row=next((x for x in images if x['operation_id']==op),None)
    if not row:row={'operation_id':op,'ref':'img/'+op,'url':BASE+'/fake.png','display_version':len(images)+1};images.append(row)
    return await out(row)
   if path=='workshop/vote':return await out({'state':'not_open','cards':[]})
   if path=='workshop-admin/chat.csv':
    n=int(qs.get('batch_start',['0'])[0]);
    if fail_batch and n==10:return await out({'error':'模拟批次读取失败'},503)
    # One explicitly empty batch, all other batches one valid multi-line CSV row.
    count=0 if n==5 else 1;body='\ufeffparticipant_id,content'+('' if not count else f'\r\n"S{n+1:02d}","含换行\n和逗号,的消息"')
    return await route.fulfill(status=200,content_type='text/csv; charset=utf-8',headers={'X-Record-Count':str(count),'X-Storage-Namespace':'mock-root'},body=body)
   if path.startswith('workshop-admin/'):return await out({'error':'未使用的模拟接口'},400)
   return await out({'error':'未使用的模拟接口'},400)
  await ctx.route('**/express/api/**',handler)
  await ctx.route('**/fake.png',lambda r:r.fulfill(status=200,content_type='image/png',body=PNG))
  await page.goto(BASE+'/workshop.html');await expect(page.locator('[data-open="assessment"]')).to_be_visible()
  await page.locator('[data-open="assessment"]').click();await page.locator('#form_0').click();await expect(page.locator('#ai')).to_be_hidden()
  # Actual browser offline simulation: local draft survives navigation, and automatic sync works when online.
  await ctx.set_offline(True);await page.locator('[data-item="K01"][data-opt="1"]').check();await expect(page.locator('#assessStatus')).to_contain_text('尚未同步')
  await page.locator('[data-go="home"]').click();await expect(page.locator('[data-task-status="assessment"]')).to_contain_text('待同步')
  await ctx.set_offline(False);await expect(page.locator('#banner')).to_contain_text('待同步测评已获服务器确认',timeout=10000);assert saved['knowledge']['responses']['K01']=='B'
  await page.locator('[data-go="assessment"]').click();await page.locator('#form_0').click();await expect(page.locator('[data-item="K01"][data-opt="1"]')).to_be_checked()
  # Fill real 12-question form, verify independent submissions and retry id when acknowledgement is lost.
  for pg in range(4):
   for f in await page.locator('[data-item][data-opt="0"]').all():await f.check()
   if pg<3:await page.locator('#nextA').click();await expect(page.locator('#assessStatus')).to_contain_text('同步至服务器',timeout=10000)
  block_submit=True;await page.locator('#submitA').click();await expect(page.locator('#assessStatus')).to_contain_text('提交尚未获得服务器确认',timeout=10000);old=next(x for x in reversed(attempts) if x.get('submit'));assert len(old['responses'])==12
  await expect(page.locator('[data-item]').first).to_be_disabled();await page.locator('[data-go="home"]').click();await expect(page.locator('[data-task-status="assessment"]')).to_contain_text('待同步');block_submit=False
  await page.evaluate("window.dispatchEvent(new Event('online'))");await expect(page.locator('#banner')).to_contain_text('待同步测评已获服务器确认',timeout=10000)
  again=next(x for x in reversed(attempts) if x.get('submit'));assert again['operation_id']==old['operation_id'];assert again['responses']==old['responses']
  await page.locator('[data-go="assessment"]').click();await expect(page.locator('#page')).to_contain_text('12题 · 已提交');await expect(page.locator('#page')).to_contain_text('35题 · 可继续作答')
  print('BROWSER PASS: actual Chromium offline local draft + navigation + reconnect; confirmed submit retries same ID and locked answers; independent form, AI hidden.',flush=True)
  # Upload first image, switch task and select second while old request is pending, then retry and keep both.
  await page.locator('[data-go="portfolio"]').click();await page.locator('#portfolio_work_file').set_input_files({'name':'a.png','mimeType':'image/png','buffer':PNG});await expect(page.locator('#portfolio_work_status')).to_contain_text('尚未上传');await page.locator('#portfolio_work_upload').click();await asyncio.wait_for(first_started.wait(),timeout=10)
  await page.locator('[data-go="home"]').click();await page.locator('[data-go="portfolio"]').click();await page.locator('#portfolio_work_file').set_input_files({'name':'b.png','mimeType':'image/png','buffer':PNG});await expect(page.locator('#portfolio_work_status')).to_contain_text('尚未上传');slow_first.set();await expect(page.locator('#banner')).to_contain_text('新图片仍待上传',timeout=10000)
  # Reload to prove pending new image survived in IndexedDB, not just in memory.
  await page.reload();await page.locator('[data-go="portfolio"]').click();await expect(page.locator('#portfolio_work_status')).to_contain_text('有未同步图片');await page.locator('#portfolio_work_upload').click();await expect(page.locator('#portfolio_work_status')).to_contain_text('服务器已保存',timeout=10000);assert len(images)==2 and images[0]['operation_id']!=images[1]['operation_id']
  print('BROWSER PASS: actual IndexedDB conditional cleanup, delayed first upload, cross-task second image, refresh and second successful upload.',flush=True)
  # Actual admin export JS on minimal test fixture (not full admin authentication page).
  admin=await ctx.new_page();admin.on('pageerror',lambda e:errors.append(str(e)))
  fixture='<html><body><div id="workshopAdmin"></div>'+''.join(f'<select id="{k}"></select>' for k in ['wsTestId','wsExportId','wsExportSid','wsMode'])+''.join(f'<button id="{k}">{k}</button>' for k in ['wsReload','wsSave','wsSaveRoster','wsFreeze','wsVoteOpen','wsVoteClose','wsProgress','wsTest','wsChatCheck','wsChatDownload','wsNewExport','wsAssessExport'])+''.join(f'<div id="{k}"></div>' for k in ['wsStatus','wsExportStatus','wsProgressTable','wsAssessment','wsRoster'])+'<script src="/js/common.js"></script><script src="/js/workshop-admin.js"></script></body></html>'
  await ctx.route('**/test-admin-fixture',lambda r:r.fulfill(status=200,content_type='text/html',body=fixture));await admin.goto(BASE+'/test-admin-fixture')
  async with admin.expect_download() as down:await admin.locator('#wsChatDownload').click()
  dl=await down.value;rows=list(csv.reader(io.StringIO(Path(await dl.path()).read_text(encoding='utf-8-sig'))));assert len(rows)==6 and len(rows[0])==2 and rows[1][1]=='含换行\n和逗号,的消息';assert rows[-1][0]=='S26';await expect(admin.locator('#wsExportStatus')).to_contain_text('5 条记录')
  fail_batch=True;downloads=[];admin.on('download',lambda d:downloads.append(d));await admin.locator('#wsChatDownload').click();await expect(admin.locator('#wsExportStatus')).to_contain_text('未生成不完整的全班文件');assert not downloads
  await admin.locator('#wsExportId').select_option('batch:0')
  async with admin.expect_download() as down2:await admin.locator('#wsChatDownload').click()
  d2=await down2.value;assert len(list(csv.reader(io.StringIO(Path(await d2.path()).read_text(encoding='utf-8-sig')))))==2
  assert not errors,errors
  print('BROWSER PASS: six batches merge valid multiline CSV, explicit empty batch, error blocks partial download, individual batch download; no page errors.',flush=True)
  await browser.close()
try:asyncio.run(main())
finally:server.shutdown()
