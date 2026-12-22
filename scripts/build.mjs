import {cp,mkdir,copyFile,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await cp('public','dist',{recursive:true});
await mkdir('dist/vendor',{recursive:true});
await copyFile('node_modules/@zxing/browser/umd/zxing-browser.min.js','dist/vendor/zxing.js');
console.log('ParaStock — fichiers statiques préparés dans dist.');
