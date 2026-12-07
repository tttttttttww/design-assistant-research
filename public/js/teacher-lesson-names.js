/* Teacher-facing labels only. Never change stored session IDs or task content. */
(function(g){
 const names={
 W2:[1,'午餐体验设计'],W1:[2,'椅子快速设计挑战'],
 W3:[3,'辅助绘画装置：理解使用者与设计要求'],
 W4:[4,'辅助绘画装置：需求界定与纸质原型图'],
 W5:[5,'辅助绘画装置：制作前设计审查'],
 W6:[6,'辅助绘画装置：科学知识应用与原型制作'],
 W7:[7,'辅助绘画装置：图纸修改与原型迭代'],
 W8:[8,'辅助绘画装置：作品完善与同伴互评'],
 W9:[9,'辅助绘画装置：新条件下的设计优化'],
 W10:[10,'辅助绘画装置：设计回顾与成果确认'],
 W11:[11,'辅助阅读装置：迁移任务（图纸设计）'],
 W12:[12,'辅助阅读装置：迁移任务（图纸优化）'],
 W14:[null,'辅助绘画装置：设计优化（旧记录）'],
 W15:[null,'辅助绘画装置：成果验证（旧记录）']
 };
 const idOf=s=>typeof s==='string'?s:String(s?.id||s?.sid||'');
 const number=s=>names[idOf(s)]?.[0]??null;
 const title=s=>names[idOf(s)]?.[1]||String(s?.title||idOf(s)).replace(/^第\s*\d+\s*[节课][：:·、\s]*/,'');
 const label=s=>number(s)!=null?'第'+number(s)+'节 · '+title(s):'历史存档 '+idOf(s)+' · '+title(s);
 const normal=s=>number(s)!=null&&s?.archived!==true&&s?.hidden_from_platform!==true;
 g.TeacherLessonNames=Object.freeze({number,title,label,normal});
})(globalThis);
