export function countReadingExchanges(messages=[]){
 const pairs=new Map();
 for(const m of messages){
  const key=String(m?.interaction_id||'');
  if(!key||m.request_failed||!['user','assistant'].includes(m.role)||!String(m.content||'').trim())continue;
  if(!pairs.has(key))pairs.set(key,new Set());
  pairs.get(key).add(m.role);
 }
 return [...pairs.values()].filter(x=>x.has('user')&&x.has('assistant')).length;
}
