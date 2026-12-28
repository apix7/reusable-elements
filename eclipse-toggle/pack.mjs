// Package the same custom element for offline demos and website use.
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=fileURLToPath(new URL('.',import.meta.url));
const output=resolve(process.argv[2] || 'dist');
const site=join(output,'site');
const text=name=>readFile(join(source,name),'utf8');
const [script,index,compact,gallery]=await Promise.all(
  ['eclipse-toggle.js','index.html','compact.html','gallery.html'].map(text));
const motion=index.replace('<eclipse-toggle scene>', '<eclipse-toggle scene demo>');
const inline=motion.replace(/<style>[\s\S]*?<\/style>/,
  '<style>html,body{margin:0;padding:0}eclipse-toggle[scene]{display:block;width:100%;aspect-ratio:4/3}</style>');
function embed(html,code=script) {
  return html.replace(/<script defer src="[^"]+"><\/script>/,'')
    .replace('</body>',()=>'<script>'+code+'</script>\n</body>');
}
for (const dir of ['examples','variants']) await mkdir(join(site,dir),{recursive:true});
await copyFile(join(source,'README.md'),join(site,'README.md'));
const sources={};
for (let i=1;i<=7;i++) {
  const example='examples/var-'+i+'.html', file='variants/var-'+i+'.js';
  const html=await text(example);
  sources[i]=i===7?script:await text(file);
  if (i!==7) await writeFile(join(site,file),sources[i]);
  await writeFile(join(site,example),html);
  await writeFile(join(output,'Var-'+i+'.html'),embed(html,sources[i]));
}
const standalone=gallery.replace('const sources={};',
  ()=>'const sources='+JSON.stringify(sources).replaceAll('<','\\u003c')+';');
for (const [name,content] of Object.entries({
  'site/eclipse-toggle.js':script, 'site/index.html':index, 'site/compact.html':compact,
  'site/gallery.html':gallery, 'Variations.html':standalone,
  'Gallery-Inline.html':standalone.replace('<html lang="en">','<html lang="en" data-inline>'),
  'site/motion.html':motion, 'Motion.html':embed(motion), 'Try-Eclipse.html':embed(index),
  'Header.html':embed(compact), 'Inline.html':embed(inline)
})) await writeFile(join(output,name),content);
console.log('Standalone switch and offline examples ready.',Buffer.byteLength(script),'bytes of JavaScript.');
