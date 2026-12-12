import {createHash} from 'node:crypto';
import XLSX from 'xlsx';
const sidSet=new Set(Array.from({length:8},(_,i)=>'W'+(i+3)));
const validId=id=>/^S(?:0[1-9]|[12][0-9]|30)$/.test(id);
const clean=v=>String(v??'').trim();
const norm=v=>clean(v).replace(/\r\n?/g,'\n').replace(/[\u00a0\t ]+/g,' ').replace(/ *\n */g,'\n');
const hash=s=>createHash('sha256').update(s).digest('hex');
const dateText=v=>{if(typeof v!=='number')return clean(v);const d=XLSX.SSF.parse_date_code(v);if(!d)return String(v);const p=n=>String(n).padStart(2,'0');return d.y+'-'+p(d.m)+'-'+p(d.d)+'T'+p(d.H)+':'+p(d.M)+':'+p(d.S);};
export function parseRecallWorkbook(buffer,usablePair){
 const wb=XLSX.read(buffer,{type:'buffer',cellDates:false}),expected=['实验组B','对照组A'];
 if(!expected.every(n=>wb.SheetNames.includes(n)))throw Error('Excel必须包含实验组B和对照组A两个工作表');
 const byStudent={},counts={};for(let i=1;i<=30;i++){const id='S'+String(i).padStart(2,'0');byStudent[id]=[];counts[id]={raw:0,eligible:0,excluded:0,outside:0};}
 const occurrence=new Map();let raw=0,eligible=0,outside=0,excluded=0;
 for(const name of expected){
  const rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:'',raw:true,blankrows:false});
  const h=rows.shift()||[],col=k=>h.indexOf(k);
  const names=['学生编号','课次（原始/归档）','原始时间','学生提问原文','AI回复原文'];
  if(names.some(k=>col(k)<0))throw Error(name+'的必需列缺失，请使用原始对话Excel');
  for(const row of rows){
   const at=k=>col(k)<0?'':row[col(k)],id=clean(at('学生编号')).toUpperCase(),sid=clean(at('课次（原始/归档）')).toUpperCase();
   if(!row.some(v=>clean(v)))continue;
   if(!validId(id)||!/^W\d+$/.test(sid))throw Error('发现无效学生编号或课次，请检查原表');
   raw++;counts[id].raw++;
   if(!sidSet.has(sid)){outside++;counts[id].outside++;continue;}
   const prompt=clean(at('学生提问原文')),reply=clean(at('AI回复原文')),has_image=/^有(?:$|[（(\s])/.test(clean(at('图片附件'))),variant=clean(at('实际AI条件')),time=dateText(at('原始时间'));
   if(/未见AI回复|未回复|失败/.test(clean(at('记录状态')))||!usablePair({prompt,reply,has_image})){excluded++;counts[id].excluded++;continue;}
   const key=JSON.stringify([id,sid,time,norm(prompt),norm(reply)]),n=(occurrence.get(key)||0)+1;occurrence.set(key,n);
   const rid='excel-'+hash(key+'|'+n).slice(0,32);
   byStudent[id].push({record_id:rid,source_session_id:sid,user_message_id:rid+':user',assistant_message_id:rid+':assistant',prompt:prompt||'（图片提问）',reply,created_at:time,source_time:time,source:'excel_reference',has_image,source_ai_variant:['free','supported'].includes(variant)?variant:''});
   eligible++;counts[id].eligible++;
  }
 }
 if(!raw||!eligible)throw Error('Excel没有可回顾的W3—W10有效问答');
 return {revision:hash(buffer),created_at:new Date().toISOString(),raw,eligible,outside,excluded,counts,byStudent};
}
// Exact text matching consumes each existing record at most once, keeping repeated real exchanges.
export function matchRecallReference(items,referenceItems){
 const claimed=new Set();let matched=0,added=0;
 for(const x of referenceItems){
  const equal=y=>y.source_session_id===x.source_session_id&&norm(y.prompt)===norm(x.prompt)&&norm(y.reply)===norm(x.reply);
  const available=y=>!claimed.has(y.record_id)&&equal(y);
  const found=items.find(y=>!claimed.has(y.record_id)&&y.record_id===x.record_id)||items.find(y=>available(y)&&x.created_at&&y.created_at===x.created_at)||items.find(available);
  if(found){claimed.add(found.record_id);if(!found.source_ai_variant&&x.source_ai_variant)found.source_ai_variant=x.source_ai_variant;if(x.has_image)found.has_image=true;matched++;}
  else{items.push({...x});claimed.add(x.record_id);added++;}
 }
 return {reference_count:referenceItems.length,reference_matched:matched,reference_added:added,reference_uncovered:referenceItems.length-matched-added,cloud_extra:items.filter(y=>!claimed.has(y.record_id)).length};
}

// The verified workbook defines the required survey; unmatched cloud records stay in an audit archive.
// Prefer a previously answered, unambiguous exact pair; never transfer answers by fuzzy similarity.
export function selectRequiredRecall(candidates,referenceItems,answers={}){
 const items=[],claimed=new Set();let matched=0,added=0;
 const unique=[...new Map(candidates.map(x=>[x.record_id,x])).values()],referenceIds=new Set(referenceItems.map(x=>x.record_id));
 for(const x of referenceItems){
  const available=unique.filter(y=>!claimed.has(y.record_id)&&y.source_session_id===x.source_session_id&&norm(y.prompt)===norm(x.prompt)&&norm(y.reply)===norm(x.reply));
  const sameId=available.find(y=>y.record_id===x.record_id);
  const other=available.filter(y=>!referenceIds.has(y.record_id));
  const sameTime=other.filter(y=>y.created_at&&y.created_at===x.created_at);
  const sameTextRefs=referenceItems.filter(y=>y.source_session_id===x.source_session_id&&norm(y.prompt)===norm(x.prompt)&&norm(y.reply)===norm(x.reply)).length;
  const proven= sameTime.length===1?sameTime[0]:sameTextRefs===1&&other.length===1?other[0]:null;
  const selected=sameId&&answers[sameId.record_id]?sameId:proven&&answers[proven.record_id]?proven:sameId||proven;
  if(selected){
   claimed.add(selected.record_id);
   items.push({...selected,reference_record_id:x.record_id,reference_match:selected.record_id===x.record_id?'reference_id':sameTime.includes(selected)?'exact_text_time':'unique_exact_text',source_ai_variant:selected.source_ai_variant||x.source_ai_variant||'',has_image:!!(selected.has_image||x.has_image)});
   matched++;
  }else{items.push({...x,reference_record_id:x.record_id,reference_match:'reference_only'});claimed.add(x.record_id);added++;}
 }
 const extras=unique.filter(y=>!claimed.has(y.record_id)).map(y=>({...y,review_status:'待核实（未列入学生必答）'}));
 return {items,extras,reference_count:referenceItems.length,reference_matched:matched,reference_added:added,reference_uncovered:referenceItems.length-items.length,cloud_extra:extras.length};
}
