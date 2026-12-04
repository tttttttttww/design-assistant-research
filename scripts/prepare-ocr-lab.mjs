import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {mkdir,copyFile,readdir} from 'node:fs/promises';
const req=createRequire(import.meta.url),tRoot=dirname(req.resolve('tesseract.js/package.json')),tReq=createRequire(join(tRoot,'package.json')),cRoot=dirname(tReq.resolve('tesseract.js-core/package.json')),dest='public/vendor/ocr-lab';
await mkdir(join(dest,'core'),{recursive:true});
for(const name of ['tesseract.min.js','worker.min.js'])await copyFile(join(tRoot,'dist',name),join(dest,name));
const files=(await readdir(cRoot)).filter(n=>/\.wasm(?:\.js)?$/.test(n));
if(!files.length)throw Error('Missing Tesseract WASM core');
for(const name of files)await copyFile(join(cRoot,name),join(dest,'core',name));
