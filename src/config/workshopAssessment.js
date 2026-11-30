// W9 supplementary measurement. Reuse the existing candidate intention items verbatim;
// W9 is an interim pre-activity measure, not an asserted matched pre/post wave.
import {QUESTIONNAIRE_ITEMS,QUESTIONNAIRE_META,QUESTIONNAIRE_VERSION} from './researchConfig.js';
export const STAGE='W9_pre_activity_interim';
const knowledge=[
 ['diagnosis','你制作的画笔固定装置在试画时发生了晃动，但还不清楚是哪个部位出现了问题。接下来怎样做比较合适？',['请AI介绍常见的画笔固定方法，再选择一种进行修改。','观察晃动发生的位置和情况，再根据发现的问题决定怎样求助。','将作品图片发给AI，请它推荐一种新的固定结构。'],'B'],
 ['request','你正在设计一个手机支架。老师要求每个人自主决定支架的结构，但你不太了解怎样使支架保持稳定。你会怎样向AI求助？',['请AI解释支架保持稳定的原理，并介绍几种可参考的结构。','请AI根据现有材料选定一个最稳定的结构，再按照它的方案制作。','请AI生成一个完整方案，然后对方案中的部分结构进行修改。'],'A'],
 ['evaluation','AI建议你使用金属夹固定画笔，并认为这样可以提高稳定性，但你的装置有重量限制。接下来怎样做比较合适？',['请AI重新推荐一种较轻的材料，并优先采用新的建议。','先使用金属夹完成制作，再根据使用效果决定是否更换。','比较增加金属夹后的总重量和固定效果，再决定是否采用。'],'C'],
 ['processing','AI建议通过增加固定点来减少画笔晃动，并提供了一个参考示例，你已经理解了这个建议。接下来怎样做比较合适？',['根据自己装置的结构确定固定点的位置，尝试修改并检查效果。','继续向AI询问其他固定方法，收集更多建议后再作决定。','参照AI提供的示例，在对应位置增加固定点，完成这一部分的制作。'],'A'],
 ['diagnosis','你正在制作一个收纳盒，发现硬纸板和塑料片连接处容易脱落，已经尝试过胶带和双面胶。下面哪种提问方式更合适？',['怎样才能让手工制作中的材料连接得更加牢固？','除了胶带和双面胶，还有哪些常见的材料连接方法？','我的硬纸板和塑料片连接处容易脱落，试过胶带和双面胶，还有什么适合这两种材料的方法？'],'C'],
 ['request','你已经知道怎样调整装置的画笔角度，也能够解释为什么这样调整。此时怎样做比较合适？',['先向AI确认调整方案，再开始动手。','根据已有知识完成调整，如果出现新的困难再寻求帮助。','请AI提供其他调整方案，比较之后再选择。'],'B'],
 ['evaluation','AI推荐了两种书架结构，并认为第一种更加稳定。但你发现自己的材料和AI描述的材料不完全一样。你应该怎样做？',['结合自己的材料条件，重新比较两种结构的适用性。','采用AI推荐的第一种结构，同时加强材料连接。','请AI再次给出推荐结果，根据新的推荐选择方案。'],'A'],
 ['processing','你按照AI的建议修改了画笔固定结构，但试画时仍然出现画笔转动的问题。接下来怎样做比较合适？',['继续增加固定点，直到画笔不再转动。','请AI再提供一个不同的固定方案，重新制作。','检查转动发生的原因，结合实际情况调整之前的建议。'],'C'],
 ['diagnosis','你正在制作一个纸桥，已经反复调整了几次，但纸桥仍无法承受要求的重量，而且你不知道失败的原因。接下来怎样做比较合适？',['根据之前的设计继续调整，希望通过更多尝试找到解决方法。','向AI说明失败情况及已经尝试的方法，请它帮助分析原因。','请AI提供一个能够达到承重要求的完整纸桥设计，作为新的制作方案。'],'B'],
 ['request','老师要求你自主完成作品设计图。你已经确定了整体结构，但不知道怎样在图上表示材料连接的位置。此时怎样向AI求助比较合适？',['请AI根据自己的设计内容生成一张规范的完整设计图。','请AI展示一个完整的参考设计图，然后尽量按照参考图的画法修改。','请AI说明怎样标注材料连接位置，并提供相关的局部示例。'],'C'],
 ['evaluation','AI建议你改变装置的佩戴位置，理由是这样可以提高使用舒适度。但你的同伴试用后认为原来的位置更加舒适。你应该怎样做？',['结合实际试用情况，比较两种佩戴位置的使用效果。','将同伴的反馈告诉AI，请AI决定最终使用哪个位置。','优先保留原来的佩戴位置，因为同伴已经进行了实际试用。'],'A'],
 ['processing','AI向你推荐了一种连接方法，但你没有所需的材料，只有其他几种材料可以使用。怎样处理这个建议比较合适？',['请AI再推荐一种连接方法，暂时不考虑原来的建议。','理解原来建议的连接原理，结合现有材料进行调整并检查效果。','选择与AI推荐材料最相似的一种材料，按照原来的步骤完成制作。'],'B']
];
const benefit=["向AI请教，可以帮我搞清楚以前不懂的设计问题。", "当我的设计或制作出现问题时，向AI请教可以帮助我了解问题出在哪里。", "遇到不懂的地方，及时向AI请教，有助于我学好设计思维课程。", "遇到自己不会解决的设计问题时，向AI请教可以让我学会一些解决问题的技巧和方法。", "在向AI请教的过程中，我加深了对设计问题的理解。", "就设计问题向AI提问，让我感到设计学习很有趣。", "遇到不懂的问题就向AI请教，可以帮助我提高设计学习表现。"];
const behavior=["虽然自己动动脑筋也能解决设计问题，但嫌麻烦，所以直接请AI告诉自己怎么做。", "遇到设计问题时，不做任何尝试就直接向AI索要完整的解决方案。", "让AI替自己完成本来应该由自己完成的设计任务。", "直接照搬AI生成的设计方案。", "因为不会解决设计问题，所以直接照搬AI提供的解决办法，而不进行自己的思考。", "遇到不会解决的设计问题时，没有解决，也没有寻求帮助，而是直接跳过这个问题。", "没有理解老师讲解的设计知识，需要帮助，但没有向AI提问。", "虽然花了很长时间也没有解决某个设计问题，但却没有向AI请教。", "虽然不明白设计任务的要求，但却没有向AI请教。", "因为无法完成老师布置的设计任务，所以请AI给自己一些提示。", "在完成设计任务时，因为不明白任务要求而向AI请教。", "因为不知道怎样解决某个设计问题，所以请AI讲解解决问题的方法。", "在完成设计任务时，因为花了很长时间也没有解决问题，所以向AI请教。", "在设计或制作过程中，因为不知道问题出在哪里而请AI帮助分析。"];
const scale=(labels,start=1)=>labels.map((label,i)=>({value:i+start,label}));
const agree=scale(['极不同意','不同意','有些同意','同意','极同意']);
const frequency=scale(['没有','1—2次','3—4次','5—6次','7—8次','9—10次','11次及以上'],0);
const survey=[...benefit.map((text,i)=>({id:`B${i+1}`,source_no:i+10,dimension:'benefit',section:'benefit',text,options:agree})),...QUESTIONNAIRE_ITEMS.map(i=>({...i,section:'intention',options:QUESTIONNAIRE_META.scale})),...behavior.map((text,i)=>({id:`F${i+1}`,source_no:i+31,dimension:i<5?'executive_frequency':i<9?'avoidance_frequency':'instrumental_frequency',section:'frequency',text,options:frequency}))];
export const FORMS=[
 {id:'knowledge',version:'ai-help-knowledge-sjt-v1-20261129',title:'AI辅助学习情境判断测验',instruction:'请根据每道题提供的信息，选择最合适的做法。每道题只有一个最佳选项。请独立完成。',items:knowledge.map(([dimension,text,options,answer],i)=>({id:`K${String(i+1).padStart(2,'0')}`,dimension,text,answer,section:'knowledge',options:options.map((label,j)=>({value:'ABC'[j],label}))}))},
 {id:'survey',version:'ai-help-survey35-v1-20261129',intention_version:QUESTIONNAIRE_VERSION,title:'AI辅助学习情况调查',instruction:'请根据真实想法和实际经历作答，没有正确或错误答案。',items:survey}
];
export const sectionInfo={knowledge:{title:'情境判断',instruction:'请选择最合适的做法。',size:3},benefit:{title:'第一部分',instruction:'请根据实际感受选择同意程度。',size:5},intention:{title:'第二部分',instruction:QUESTIONNAIRE_META.instruction,size:5},frequency:{title:'第三部分',instruction:'从参加本次设计思维工作坊课程以来，你在完成设计任务的过程中，做过以下事情多少次？',size:5}};
export function formPages(f){const out=[];for(const section of [...new Set(f.items.map(i=>i.section))]){const info=sectionInfo[section],items=f.items.filter(i=>i.section===section);for(let i=0;i<items.length;i+=info.size)out.push({title:info.title,instruction:info.instruction,ids:items.slice(i,i+info.size).map(x=>x.id)});}return out;}
export const getForm=id=>FORMS.find(f=>f.id===id);
export const publicForm=f=>({id:f.id,version:f.version,title:f.title,instruction:f.instruction,pages:formPages(f),items:f.items.map(({id,text,options})=>({id,text,options}))});
export function canonicalAssessment(rows,f){const all=(rows||[]).filter(r=>r.assessment_id===f.id&&r.instrument_version===f.version);const resets=all.filter(r=>r.record_type==='reopen').sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at))||String(a.operation_id).localeCompare(String(b.operation_id)));const attempt_id=resets.at(-1)?.operation_id||'initial';const valid=all.filter(r=>r.record_type!=='reopen'&&(r.attempt_id||'initial')===attempt_id);const completed=valid.filter(r=>r.complete===true).sort((a,b)=>String(a.saved_at).localeCompare(String(b.saved_at))||String(a.operation_id).localeCompare(String(b.operation_id)));const drafts=valid.filter(r=>!r.complete).sort((a,b)=>Number(a.client_updated_ms||0)-Number(b.client_updated_ms||0)||String(a.saved_at).localeCompare(String(b.saved_at)));return {record:completed[0]||drafts.at(-1)||null,completed_count:completed.length,attempt_id,reopen_count:resets.length};}
export const assessmentComplete=rows=>FORMS.every(f=>canonicalAssessment(rows,f).record?.complete===true);
const fail=m=>{throw Object.assign(new Error(m),{status:400});};
export function validateResponses(f,input,submit=false){if(!input||typeof input!=='object'||Array.isArray(input))fail('答案格式无效');const valid=new Map(f.items.map(i=>[i.id,i]));const out={};for(const [k,v] of Object.entries(input)){const item=valid.get(k);if(!item||!item.options.some(x=>x.value===v))fail('存在无效题目或选项，请刷新重试。');out[k]=v;}if(submit&&Object.keys(out).length!==f.items.length)fail('还有未作答题目，请补充后提交。');return out;}
export function scoreForm(f,responses){const d={};let total=0;const items={};for(const i of f.items){if(!Object.hasOwn(responses,i.id))continue;const v=f.id==='knowledge'?Number(responses[i.id]===i.answer):responses[i.id];(d[i.dimension]??=[]).push(v);if(f.id==='knowledge'){total+=v;items[i.id]=v;}}if(f.id==='knowledge')return {total,max:12,dimensions:Object.fromEntries(Object.entries(d).map(([k,a])=>[k,a.reduce((s,v)=>s+v,0)])),item_scores:items};return {dimensions:Object.fromEntries(Object.entries(d).map(([k,a])=>[k,Number((a.reduce((s,v)=>s+v,0)/a.length).toFixed(3))])),dimension_sums:Object.fromEntries(Object.entries(d).map(([k,a])=>[k,a.reduce((s,v)=>s+v,0)]))};}
