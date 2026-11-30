import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'live-vote1271-'));process.env.NODE_ENV='test';process.env.USE_LOCAL_STORAGE='1';process.env.LOCAL_STORAGE_DIR=dir;process.env.EXPERIMENT_RUN_ID='live-vote-1271';
const w=await import('../src/services/workshopService.js');const {isAllowedParticipant,isTestParticipant,normalizeParticipantId}=await import('../src/utils/validators.js');
try{
 const routes=new Map(),router={get:(path,...fn)=>routes.set('GET '+path,fn),post:(path,...fn)=>routes.set('POST '+path,fn),use:()=>{}};
 const context=vm.createContext({router,w,randomUUID,research:{getSettings:async()=>({session_open:true,active_session_id:'W9',cohort_revision:'r1'})},isAllowedParticipant,isTestParticipant,normalizeParticipantId,requireAdmin:(req,res,next)=>next(),upload:{single:()=>()=>{}},console:{error:()=>{}}});
 const src=readFileSync(new URL('../src/routes/workshop.js',import.meta.url),'utf8');vm.runInContext(src.slice(src.indexOf('const handle='),src.indexOf('// Admin-only controls')),context);
 async function invoke(method,path,id,body={}){const req={headers:{'x-cohort-revision':'r1'},query:{participantId:id},body:{participantId:id,...body}};const res={code:200,headersSent:false,status(n){this.code=n;return this},json(data){this.data=data;this.headersSent=true;return this;}};await routes.get(method+' '+path).at(-1)(req,res);return res;}
 const get=id=>invoke('GET','/workshop/vote',id);const ballot=(id,choices)=>invoke('POST','/workshop/vote',id,{operation_id:randomUUID(),choices});const publish=id=>w.save({id},'portfolio',randomUUID(),{title:id,complete:true,work:{ref:id,url:'/fake/'+id}});
 const empty=await get('S04');assert.equal(empty.data.submitted_count,0);assert.equal(empty.data.state,'not_open');
 await publish('S05');const one=await get('S04');assert.equal(one.data.cards.length,1);assert.equal(one.data.cards[0].student_id,'S04');assert.equal(one.data.cards[0].owner_label,'S04、S05');assert.equal(one.data.cards[0].eligible,false);
 for(const id of w.IDS.slice(0,14).filter(id=>id!=='S05'))await publish(id);
 const fourteen=await get('S06');assert.equal(fourteen.data.submitted_count,14);assert.equal(fourteen.data.cards.length,13);assert.equal(fourteen.data.state,'not_open');assert.equal((await ballot('S06',['S01'])).code,409);
 await publish('S15');const open=await get('S06');assert.equal(open.data.state,'open');assert.equal(open.data.submitted_count,15);assert.equal(open.data.results,null);assert.equal((await ballot('S04',['S04'])).code,400);assert.equal((await ballot('S05',['S04'])).code,400);assert.equal((await ballot('S04',['S05'])).code,400);assert.equal((await ballot('S06',['S01','S02','S03','S04'])).code,400);assert.equal((await ballot('S06',['S01','S01'])).code,400);
 assert.equal((await ballot('S06',['S01','S04'])).code,200);await publish('S16');const late=await get('S06');assert.equal(late.data.submitted_count,16);assert.ok(late.data.cards.some(x=>x.student_id==='S16'));assert.deepEqual(Array.from(late.data.cards.filter(x=>x.student_id!=='S16').map(x=>x.student_id)),Array.from(open.data.cards.map(x=>x.student_id)));
 await w.save({id:'S15'},'portfolio',randomUUID(),{title:'draft',complete:false});assert.equal((await get('S06')).data.submitted_count,16);
 assert.equal((await ballot('S06',['S16'])).code,200);
 for(const id of ['S04','S05']){const r=await invoke('GET','/workshop/reviews',id);assert.equal(r.data.cards.length,3);assert.ok(r.data.cards.every(x=>!['S04','S05'].includes(x.student_id)));assert.equal((await invoke('POST','/workshop/review',id,{to:id==='S04'?'S05':'S04',suggestion:'测试',operation_id:randomUUID()})).code,400);}
 const author=w.IDS.find(id=>w.assignments(id,w.IDS).includes('S04'));assert.ok(author);const rr=await invoke('POST','/workshop/review',author,{to:'S04',suggestion:'测试建议',operation_id:randomUUID()});assert.equal(rr.code,200);assert.ok((await w.reviewReceived({id:'S04'},await w.control())).some(x=>x.operation_id===rr.data.operation_id));assert.ok((await w.reviewReceived({id:'S05'},await w.control())).some(x=>x.operation_id===rr.data.operation_id));
 const final=await w.setControl({vote_action:'finalize'});assert.ok(final.vote_final_at);assert.equal((await get('S06')).data.results,null);await publish('S17');assert.ok(!(await get('S06')).data.cards.some(x=>x.student_id==='S17'));assert.equal((await ballot('S06',['S17'])).code,400);await assert.rejects(()=>w.setControl({vote_action:'close'}),/3分钟/);
 assert.equal((await ballot('S06',['S16','S04'])).code,200);
 const oldNow=Date.now;Date.now=()=>oldNow()+181000;let closed;try{closed=await w.setControl({vote_action:'close'});}finally{Date.now=oldNow;}
 assert.equal(closed.vote_state,'closed');const result=await get('S06');assert.equal(result.data.results.counts.S16,1);assert.equal(result.data.results.counts.S04,1);assert.equal(result.data.results.counts.S01,0);assert.equal(result.data.results.voters,1);assert.equal((await ballot('S06',['S01'])).code,409);
 const t=await w.createTest('S04');const tc=await w.control(t);assert.equal(tc.vote_state,'open');assert.ok(tc.vote_cards.every(x=>!w.sameWork(x.student_id,'S04',tc.roster)));assert.equal((await w.control()).vote_state,'closed');
 const js=readFileSync(new URL('../public/js/workshop.js',import.meta.url),'utf8');new vm.Script(js);assert.match(js,/setInterval\(.*15000/);assert.match(js,/clearInterval\(voteTimer\)/);
 console.log('V12.7.1 LIVE VOTE PASS: 14/15 threshold, shared card, stable order, live additions, no self/partner vote or review, shared review, revisions replace, freeze, 3-minute confirmation, closed results, test isolation. Local storage + VM routes only.');
}finally{await rm(dir,{recursive:true,force:true});}
