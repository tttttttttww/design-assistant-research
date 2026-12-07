// Historical records are evidence, not fabricated live events.
export const actualToSid=n=>Number(n)===1?'W2':Number(n)===2?'W1':Number(n)>=3&&Number(n)<=13&&Number.isInteger(Number(n))?'W'+Number(n):'';
export const sidToActual=s=>s==='W1'?2:s==='W2'?1:/^W(?:[3-9]|1[0-3])$/.test(s)?Number(s.slice(1)):null;
export const TYPES=['design','prototype','chat_image','chat','task','advice','peer','test','questionnaire','interview','class_photo','other'];
export const TYPE_LABELS={design:'设计图纸',prototype:'实物原型',chat_image:'对话图片',chat:'AI对话',task:'任务记录',advice:'AI建议处理',peer:'同伴互评',test:'评分与测试',questionnaire:'问卷',interview:'访谈',class_photo:'课堂照片',other:'其他资料'};
const unique=a=>[...new Set(a.filter(Boolean))],validId=x=>/^S(?:0[1-9]|[12]\d|30)$/.test(x);
const get=(r,keys)=>{for(const k of keys){if(r[k]!=null&&String(r[k]).trim())return String(r[k]).trim()}return ''};
function ids(s){return [...String(s).toUpperCase().matchAll(/(?:^|[^A-Z0-9])S(0[1-9]|[12]\d|30)(?!\d)/g)].map(m=>'S'+m[1])}
const cn={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'十一':11,'十二':12,'十三':13};
const lesson=x=>actualToSid(cn[x]||x);
export function classify(path,row={},scheme='actual'){
 const p=String(path),rid=get(row,['participant_id','student_id','学生编号','编号','学号']);
 const ii=unique([...ids(p),...ids(rid),...(/^\d{1,2}$/.test(rid)&&Number(rid)>=1&&Number(rid)<=30?['S'+rid.padStart(2,'0')]:[])]);
 const actual=unique([...p.matchAll(/第\s*(\d{1,2}|十[一二三]?|[一二三四五六七八九])\s*(?:节(?:课)?|课)/g)].map(m=>lesson(m[1])).concat(lesson(get(row,['actual_lesson','实际课次','实际节次']))));
 const legacy=unique([...p.toUpperCase().matchAll(/(?:^|[^A-Z0-9])W(1[0-5]|[1-9])(?!\d)/g)].map(m=>'W'+m[1]).concat(get(row,['session_id','course_session_id','sid','课次编号','课次（原始/归档）']).toUpperCase()));
 const names=(p+' '+get(row,['session_title','title','任务名称'])).toLowerCase(),typeNames=(p+' '+get(row,['artifact_key','type','类型'])).toLowerCase();
 const hint=/午餐|school.lunch/.test(names)&&!/椅子|chair/.test(names)?'W2':/椅子|chair/.test(names)&&!/午餐|school.lunch/.test(names)?'W1':'';
 const map=legacy.map(w=>scheme==='backend'&&sidToActual(w)?w:scheme==='legacy12'?({'W1':'W1','W2':'W2','W3':'W3','W4':'W4','W5':'W5','W8':'W6','W9':'W7','W10':'W8','W14':'W9','W15':'W10'}[w]||''):'');
 const unknown=legacy.length>0&&map.some(x=>!x),candidates=unique([...actual,...map,hint]);
 let type='other';
 if(/\.(png|jpe?g|webp)$/i.test(p)){
 if(/chat_images|chat.image|聊天图片|对话图片/.test(typeNames))type='chat_image';
 else if(/课堂照片|活动照片/.test(typeNames))type='class_photo';
 else if(/图纸|草图|sketch|drawing|design_version|workshop_design|椅子设计图/.test(typeNames))type='design';
 else if(/原型|实物|prototype|wear|showcase|workshop_work/.test(typeNames))type='prototype';
 }else if((get(row,['role','角色','发言者'])&&get(row,['content','message_text','消息内容','对话内容']))||(get(row,['prompt','user_prompt','学生提问','提问内容','学生提问原文'])&&get(row,['reply','assistant_reply','AI回复','AI回答','AI回复原文'])))type='chat';
 else if(/建议处理|advice|suggestion/.test(typeNames))type='advice';
 else if(/互评|peer/.test(typeNames))type='peer';
 else if(/问卷|questionnaire|前测|后测/.test(typeNames))type='questionnaire';
 else if(/测试|评分|rubric|score|assessment/.test(typeNames))type='test';
 else if(/访谈|interview/.test(typeNames))type='interview';
 else if(/chat|对话|聊天/.test(typeNames))type='chat';
 else if(/任务|学习单|task|record|revision/.test(typeNames))type='task';
 const sid=candidates.length===1&&(!unknown||hint&&legacy.length===1&&legacy[0]===hint)?candidates[0]:'';
 const id=ii.length===1?ii[0]:ii.length===0&&type==='class_photo'?'CLASS':'';
 return {id,sid,type,reason:[ii.length>1?'学生编号冲突':!id?'学生编号待确认':'',candidates.length>1?'课次冲突':!sid?'课次待确认':'',type==='other'?'类型待确认':''].filter(Boolean).join('；')};
}
export function assignment(a){return {id:String(a?.id||''),sid:String(a?.sid||''),type:String(a?.type||'')}}
export function validAssignment(a){return (validId(a.id)||a.id==='CLASS')&&!!sidToActual(a.sid)&&TYPES.includes(a.type)}
