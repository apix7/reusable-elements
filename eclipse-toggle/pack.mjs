// Package the same custom element for offline demos and website use.
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=fileURLToPath(new URL('.',import.meta.url));
const output=resolve(process.argv[2] || 'dist');
const site=join(output,'site');
const text=name=>readFile(join(source,name),'utf8');
const [script,index,compact]=await Promise.all(['eclipse-toggle.js','index.html','compact.html'].map(text));
const motion=index.replace('<eclipse-toggle scene>', '<eclipse-toggle scene demo>');
const inline=index.replace('<eclipse-toggle scene>', '<eclipse-toggle scene dark>')
  .replace(/<style>[\s\S]*?<\/style>/,
  '<style>html,body{margin:0;padding:0}eclipse-toggle[scene]{display:block;width:100%;aspect-ratio:4/3}</style>');
function embed(html) {
  return html.replace('<script defer src="./eclipse-toggle.js"></script>','')
    .replace('</body>',()=>'<script>'+script+'</script>\n</body>');
}
await mkdir(site,{recursive:true});
await copyFile(join(source,'README.md'),join(site,'README.md'));
for (const [name,content] of Object.entries({
  'site/eclipse-toggle.js':script, 'site/index.html':index, 'site/compact.html':compact,
  'site/motion.html':motion, 'Motion.html':embed(motion), 'Try-Eclipse.html':embed(index),
  'Header.html':embed(compact), 'Inline.html':embed(inline)
})) await writeFile(join(output,name),content);
console.log('Standalone switch and offline examples ready.',Buffer.byteLength(script),'bytes of JavaScript.');
