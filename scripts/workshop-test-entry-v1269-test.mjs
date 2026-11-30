import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const dir=await mkdtemp(join(tmpdir(),'test-entry1269-'));process.env.NODE_ENV='test';process.env.USE_LOCAL_STORAGE='1';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='test-entry-1269';
const w=await import('../src/services/workshopService.js');
const {isAllowedParticipant,isTestParticipant,normalizeParticipantId}=await import('../src/utils/validators.js');
try{
 const source=read('src/routes/workshop.js');
 const t=await w.createTest('S00'), real=await w.createTest('S01');
 assert.deepEqual(await w.testContext(t.token),t);
 let authorized=false,formalSettingsCalls=0;
 const context=vm.createContext({w,isAllowedParticipant,isTestParticipant,normalizeParticipantId,requireAdmin:(req,res,next)=>req.teacher?next():res.status(401).json({error:'admin required'}),research:{getSettings:async()=>{formalSettingsCalls++;return {session_open:false,active_session_id:'W8'}}}});
 vm.runInContext(source.slice(source.indexOf('const tokenFrom='),source.indexOf("router.use('/workshop'"))+';globalThis.user=user;globalThis.authIfTest=authIfTest;',context);
 const response={status(n){this.code=n;return this},json(){}};
 for(const request of [{headers:{'x-workshop-test':t.token},query:{participantId:'S00'}},{headers:{},query:{participantId:'S00',_teacher_test:t.token}},{headers:{},body:{participantId:'S00',_teacher_test:t.token}}]){
   authorized=false;request.teacher=false;context.authIfTest(request,response,()=>authorized=true);assert.equal(authorized,false);assert.equal(response.code,401);
   request.teacher=true;context.authIfTest(request,response,()=>authorized=true);assert.equal(authorized,true);assert.equal((await context.user(request,{write:true})).token,t.token);
 }
 assert.equal(formalSettingsCalls,0);await assert.rejects(()=>context.user({headers:{},query:{participantId:'S00'}}),/开始教师试用/);await assert.rejects(()=>context.user({headers:{},query:{participantId:'S01',_teacher_test:t.token}}),/编号不匹配/);await assert.rejects(()=>context.user({headers:{},query:{participantId:'S01',_teacher_test:randomUUID()}}),/已经结束/);await assert.rejects(()=>context.user({headers:{},query:{participantId:'S01'}}),/尚未开放/);
 await w.save(real,'portfolio',randomUUID(),{title:'试用'});assert.equal((await w.rows({id:'S01'},'portfolio')).length,0);
 assert.match(source,/upload\.single\('image'\),authIfTest,handle/);assert.match(source,/workshop-admin\/test',requireAdmin/);
 const client=read('public/js/workshop-admin.js'),elements={wsTest:{disabled:false},wsTestId:{value:'S00'},wsTestStatus:{textContent:''}};let destination='',fail=false;
 const c=vm.createContext({$:id=>elements[id],json:async()=>{if(fail)throw new Error('登录已过期');return t;},location:{assign:url=>destination=url},encodeURIComponent});
 vm.runInContext(client.slice(client.indexOf("$('wsTest').onclick="),client.indexOf("$('wsRedoId').innerHTML")),c);
 await elements.wsTest.onclick();assert.equal(destination,`/workshop.html?student=S00&test=${t.token}`);fail=true;destination='';await elements.wsTest.onclick();assert.equal(destination,'');assert.equal(elements.wsTest.disabled,false);assert.match(elements.wsTestStatus.textContent,/登录已过期/);
 assert.match(read('public/js/index.js'),/r\.active_session_id==='W9'&&r\.is_test/);assert.match(read('public/js/workshop.js'),/返回教师后台/);assert.match(read('public/admin.html'),/id="wsTestStatus"/);
 console.log('V12.6.9 TEST ENTRY PASS: same-tab launch, visible error, explicit admin authorization for header/query/body, multipart guard, test works while formal class closed, wrong/stale token rejected, formal data isolated. Local service and VM, not live HTTP.');
}finally{await rm(dir,{recursive:true,force:true});}
