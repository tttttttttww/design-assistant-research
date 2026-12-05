// Stable response codes. These are self-reported actions, not observed behavioral codes.
export const prompts=[
 {key:'read',title:'当时你看了这条回复吗？',options:['认真看完了','只看了一部分','没有看','记不清了']},
 {key:'evaluate',title:'当时你做过哪些判断或检查？',multi:true,options:['判断是否解决我的问题','考虑是否适合我的设计','考虑回复是否正确','考虑能否实际实现','动手尝试检查','询问老师或同学确认','查找其他资料确认','没有进行判断或检查','记不清了'],exclusive:[7,8]},
 {key:'process',title:'收到回复后，你当时还做过什么？',multi:true,options:['继续向AI追问','让AI进一步解释','与自己的想法比较','比较不同建议','与自己的想法结合','调整AI的建议','用于修改设计图','用于实物制作','以上都没有','记不清了'],exclusive:[8,9]},
 {key:'decision',title:'最终你怎样处理这条回复？',options:['直接采用','调整后采用','只采用其中一部分','用于理解知识，没有直接修改作品','考虑后决定不采用','没有进一步处理','记不清了','这不是与任务有关的帮助']},
 {key:'reason',title:'你为什么这样处理？',multi:true}
];
export const reasons=[
 ['能够解决问题','与原来的想法一致','尝试后发现有效','方法容易操作','相信AI的建议','想尽快完成任务'],
 ['不完全适合我的作品','材料或条件有限','原建议存在不足','我有自己的想法','尝试后需要调整'],
 ['不完全适合我的作品','只需要部分信息','材料或条件有限','我有其他想法'],
 ['主要想了解知识或原理','帮助我理解问题','暂时不需要修改作品','还没有进入实际制作阶段'],
 ['没有解决我的问题','认为回复不正确','不符合实际条件','尝试后无效','找到其他方法','老师或同学提供其他方法'],
 ['当时没有时间','问题已经解决','没有看懂','回复太复杂','当时不需要帮助','只是为了完成对话次数']
];
export const emptyReasons=['没有需要询问AI的问题','通过自己尝试解决','询问老师或同学','没有使用AI','设备或网络问题','记不清了','其他原因'];
export function question(key,a){if(key==='usage')return usageQuestion;if(key==='actions')return actionQuestion;if(key==='non_use')return overallQuestion;const p=prompts.find(x=>x.key===key);if(key!=='reason')return p;const options=[...(reasons[a.decision]||[]),'其他原因','记不清了'];return {...p,options,exclusive:[options.length-1]};}
export function nextKey(key,a){if(key==='read'&&a.read>=2)return null;if(key==='decision'&&a.decision>=6)return null;return prompts[prompts.findIndex(x=>x.key===key)+1]?.key||null;}
export function validAnswers(a){
 if(!a||typeof a!=='object'||Array.isArray(a))return false;
 let k='read',seen=[];
 while(k){const q=question(k,a),v=a[k];seen.push(k);
  if(q.multi){if(!Array.isArray(v)||!v.length||new Set(v).size!==v.length||v.some(i=>!Number.isInteger(i)||i<0||i>=q.options.length)||(v.length>1&&v.some(i=>q.exclusive?.includes(i))))return false;}
  else if(!Number.isInteger(v)||v<0||v>=q.options.length)return false;
  k=nextKey(k,a);
 }
 return Object.keys(a).every(k=>seen.includes(k));
}

export const REVIEW_SCHEMA='2';
export const usageQuestion={key:'usage',title:'当时你最终是怎样使用这条回复的？',options:['直接按照建议做了','调整建议后使用了','只使用了其中一部分','帮助我理解问题或启发思路，但没有直接使用建议','准备尝试，但还没有做','考虑后决定不使用','看过，但没有进一步处理','没有提供我需要的帮助','没有阅读这条回复','记不清了']};
export const actionQuestion={key:'actions',title:'当时你对这条回复做过哪些事情？',multi:true,options:['检查是否符合我的困难和设计要求','结合已有知识或经验判断','考虑材料、结构及制作条件','通过实际制作或测试进行检查','询问老师或同学','查找其他资料','继续询问AI','调整了自己的设计思路','修改了图纸或实物','用于完成测试、互评或其他任务','没有做过上述事情','记不清了'],exclusive:[10,11]};
export const overallQuestion={key:'non_use',title:'之前设计绘画装置时，如果遇到困难却没有向AI提问，通常是什么原因？',multi:true,options:['我能自己想办法解决','我向老师寻求了帮助','我向同学寻求了帮助','我觉得实际动手尝试更有用','我觉得AI不能解决这个问题','我不知道该怎样向AI提问','我不太想使用AI','时间不够或设备使用不方便','有困难，但我没有继续解决','没有遇到这样的情况','记不清了','其他原因'],exclusive:[9,10]};
export const OVERALL_ID='overall_non_use';
// A reply that was read but did not provide needed help can still have been evaluated.
export const skipActions=v=>v===8||v===9;
export function validMulti(q,v){return Array.isArray(v)&&v.length>0&&new Set(v).size===v.length&&v.every(i=>Number.isInteger(i)&&i>=0&&i<q.options.length)&&!(v.length>1&&v.some(i=>q.exclusive?.includes(i)));}
export function validV2(a,overall=false){
 if(!a||typeof a!=='object'||Array.isArray(a))return false;
 const keys=Object.keys(a);
 if(overall)return keys.length===1&&validMulti(overallQuestion,a.non_use);
 if(!Number.isInteger(a.usage)||a.usage<0||a.usage>=usageQuestion.options.length)return false;
 return skipActions(a.usage)?keys.length===1:keys.length===2&&validMulti(actionQuestion,a.actions);
}
