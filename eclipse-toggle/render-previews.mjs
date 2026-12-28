// Capture the real switch offline, one frame at a time. The output is for the READMEs only.
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm,rename,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const output=fileURLToPath(new URL('./previews/',import.meta.url));
const fps=30;

// libwebp estimates the last frame's duration from the average, including
// both long holds. The loop joins mid-slide so it needs one regular frame.
function timeLastFrame(webp) {
  let last;
  for (let pos=12;pos<webp.length;) {
    const size=webp.readUInt32LE(pos+4);
    if (webp.toString('ascii',pos,pos+4)==='ANMF') last=pos;
    pos+=8+size+(size&1);
  }
  if (!last) throw Error('Expected an animated WebP');
  webp.writeUIntLE(Math.round(1000/fps),last+20,3);
}

await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try {
  for (const variant of [1,2,3,4,5,6,7]) {
    const page=await browser.newPage({
      viewport:{width:640,height:416},offline:true,reducedMotion:'no-preference'
    });
    const dir=await mkdtemp(join(output,'.frames-'));
    try {
      // Advancing the clock ourselves preserves the star trails even if
      // taking a screenshot lasts longer than one animation frame.
      await page.addInitScript(()=>{
        let now=0, id=0;
        const frames=new Map();
        performance.now=()=>now;
        window.requestAnimationFrame=fn=>{ frames.set(++id,fn); return id; };
        window.cancelAnimationFrame=key=>frames.delete(key);
        window.step=dt=>{
          now+=dt;
          const callbacks=Array.from(frames.values());
          frames.clear();
          for (const fn of callbacks) fn(now);
          return frames.size;
        };
      });
      await page.goto(new URL(`./examples/var-${variant}.html`,import.meta.url).href);
      await page.evaluate(()=>{
        const el=window.toggle=document.querySelector('eclipse-toggle');
        // Cancel the example's autoplay before stepping through both directions.
        el.disabled=true;
        el.dark=false;
        el.disabled=false;
        const style=document.createElement('style');
        style.textContent='.glints i { animation-play-state: paused }';
        el.shadowRoot.append(style);
      });

      const frames=[];
      let turn;
      for (const dark of [true,false]) {
        const duration=await page.evaluate(dark=>{
          toggle.dark=dark;
          const motion=window.motion=toggle.shadowRoot.querySelector('.moon').getAnimations()[0];
          motion.pause();
          return motion.effect.getTiming().duration;
        },dark);
        const steps=Math.round(duration*fps/1000);
        // Var 1's burst keeps running well after the moon has stopped.
        for (let i=1;;i++) {
          if (i>fps*4) throw Error('Transition did not settle');
          const pending=await page.evaluate(({i,steps,duration})=>{
            if (i<=steps) motion.currentTime=duration*i/steps;
            return window.step(duration/steps);
          },{i,steps,duration});
          frames.push(await page.screenshot());
          if (!pending) break;
        }
        if (dark) turn=frames.length;
      }
      // Start on a distinctive frame in readers that show a static thumbnail.
      const start=[27,12,13,26,15,14,16][variant-1];
      const loop=frames.slice(start).concat(frames.slice(0,start));
      for (const [i,frame] of loop.entries()) {
        await writeFile(join(dir,String(i).padStart(3,'0')+'.png'),frame);
      }
      const night=turn-start, day=frames.length-start;
      const file='var-'+variant+'.webp';
      execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-filter_threads','1','-threads','1',
        '-framerate',String(fps),'-i',join(dir,'%03d.png'),
        '-vf',`format=bgra,setpts='PTS+30*gte(PTS,${night})+25*gte(PTS,${day})'`,'-fps_mode','passthrough',
        '-c:v','libwebp_anim','-quality','90','-compression_level','4',
        '-loop','0','-threads','1',join(dir,file)]);
      const webp=await readFile(join(dir,file));
      timeLastFrame(webp);
      await writeFile(join(dir,file),webp);
      await rename(join(dir,file),join(output,file));
      console.log(file,webp.length,'bytes');
    } finally {
      await page.close();
      await rm(dir,{recursive:true,force:true});
    }
  }
} finally {
  await browser.close();
}
