import fs from 'node:fs';
const pages=['task','workshop','design-review'];
const csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data: blob:; font-src 'self' data:; connect-src 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; base-uri 'none';";
for(const page of pages){
 const input=fs.readFileSync('public/'+page+'.html','utf8');
 let html=input.replace(/<head>/i,'<head><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
 html=html.replace(/<body([^>]*)>/i,'<body$1 data-preview-page="'+page+'">');
 // Never run the production common.js; run student UI ONLY after the synthetic data runtime is installed.
 html=html.replace(/<script\s+[^>]*src="[^"]+"[^>]*>\s*<\/script>/gi,'');
 html=html.replace('</body>','<script src="/js/lesson-preview-frame.js?v=20261217r3"></script></body>');
 const file='public/lesson-preview-'+page+'.html';
 if(process.argv.includes('--check')){if(fs.readFileSync(file,'utf8')!==html)throw Error(file+' is out of sync');}
 else fs.writeFileSync(file,html);
}
