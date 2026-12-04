export function inspectPresence({record,keys,uploads,imports}){
 const count=p=>keys.filter(k=>k.startsWith(p)&&k.endsWith('.json')).length;
 const messages=count('chat/messages/'),revisions=count('revisions/'),events=count('events/');
 const task=Object.values(record?.text_fields||{}).some(v=>v!=null&&String(v).trim()!=='');
 const indexed=Object.values(record?.artifacts||{}).some(v=>v?.file_path)||Object.values(record?.artifact_versions||{}).some(a=>Array.isArray(a)&&a.some(v=>v?.file_path))||count('artifact-versions/')>0;
 const images=uploads.some(k=>/\.(png|jpe?g|webp)$/i.test(k))||indexed||count('workshop-v1/images/')>0;
 const assessment=['assessment','review','vote'].some(k=>count('workshop-v1/'+k+'/')>0);
 const workshop=['portfolio','improve','reflection','final'].some(k=>count('workshop-v1/'+k+'/')>0);
 const has=!!(messages||revisions||events||task||images||assessment||workshop||record?.started_at||record?.submitted_at);
 return {has,task:task||workshop||revisions>0,images,assessment,messages,events,imported:imports.length,started:!!record?.started_at,submitted:!!record?.submitted_at};
}