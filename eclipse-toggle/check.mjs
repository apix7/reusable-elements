// Interaction, layout and animation checks. The component and the examples
// must work offline. Playwright and Chromium are only used by this test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
const base=process.env.ECLIPSE_DEMO || '.';
const file=name=>pathToFileURL(resolve(base,name)).href;
const errors=[], requests=[], reports=[];
const shotDir='shots/motion';
await mkdir(shotDir,{recursive:true});

async function loadPage(pageName,width,height,options={}) {
  const page=await browser.newPage({viewport:{width,height},offline:true,...options});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{ if(!r.url().startsWith('file:')) requests.push(r.url()); });
  await page.addInitScript(()=>{
    const create=document.createElement.bind(document);
    document.createElement=(name,...args)=>{
      if (['video','audio','source','img'].includes(name)) throw Error('Unexpected media element');
      return create(name,...args);
    };
    window.changes=[];
    document.addEventListener('change',e=>{
      if (e.target.localName==='eclipse-toggle') changes.push(e.detail.theme);
    });
    window.part=selector=>document.querySelector('eclipse-toggle').shadowRoot.querySelector(selector);
    window.rect=selector=>{
      const {x,y,width,height}=part(selector).getBoundingClientRect();
      return [x,y,width,height];
    };
  });
  page.setDefaultTimeout(9000);
  await page.goto(file(pageName));
  return page;
}
async function open(pageName,width,height,options={}) {
  const page=await loadPage(pageName,width,height,options);
  await page.waitForFunction(()=>customElements.get('eclipse-toggle') && part('button').offsetWidth>0);
  return page;
}
const checked=async(page,dark)=>assert.equal(
  await page.getByRole('switch').first().getAttribute('aria-checked'),String(dark));
const idle=page=>page.waitForFunction(()=>!part('.moon').getAnimations().length);
const closeTo=(a,b,tol=.05)=>assert.ok(Math.abs(a-b)<=tol,a+' ≠ '+b);
const shot=(page,name)=>page.screenshot({path:shotDir+'/'+name+'.png'});

// Follow the same bright star in the rendered sky throughout a drag.
// The stars that miss the solar disc remain visible at totality.
const starRadius=page=>page.evaluate(async()=>{
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  if (!Number(part('.stars').style.opacity)) return 0;
  const [x,y,w,h]=rect('.glints i');
  const [sx,sy,sw,sh]=rect('.sun');
  return Math.hypot(x+w/2-sx-sw/2,y+h/2-sy-sh/2)*912/rect('button')[2];
});

async function checkStarlight(page) {
  // Sample the same frame in the two directions. Most of the inclined
  // paths approach the viewer on the way in. Their colours should swap.
  const rays=await page.evaluate(async()=>{
    const el=document.querySelector('eclipse-toggle'), frames=[];
    const canvas=part('.stars canvas');
    const frame=()=>new Promise(done=>requestAnimationFrame(done));
    for (const dark of [true,false]) {
      el.dark=dark;
      const anim=part('.moon').getAnimations()[0];
      anim.pause();
      anim.currentTime=anim.effect.getTiming().duration/2;
      await frame();
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let white=0,red=0,blue=0,light=0,balance=0;
      for(let i=0;i<data.length;i+=4) {
        if(data[i+3]<24) continue;
        if(Math.min(data[i],data[i+1],data[i+2])>220) white++;
        else if(data[i]-data[i+2]>25) red++;
        else if(data[i+2]-data[i]>25) blue++;
        light+=data[i+3];
        balance+=(data[i+2]-data[i])*data[i+3];
      }
      frames.push({white,red,blue,balance:balance/light,png:canvas.toDataURL()});
      anim.finish();
      await frame();
      await frame();
    }
    return frames;
  });
  for(const [i,ray] of rays.entries()) {
    await writeFile(shotDir+'/stars-'+(i?'out':'in')+'.png',Buffer.from(ray.png.split(',')[1],'base64'));
    delete ray.png;
    assert.ok(ray.white>0 && ray.blue+ray.red>0,'Expected white stars and tinted light');
  }
  assert.ok(rays[0].blue>rays[0].red && rays[1].red>rays[1].blue,'Doppler colour did not reverse');
  console.log('PASS white cores and reversed blue/red balance',rays);
  reports.push({starlight:rays});
}

async function checkWarp(page) {
  // Follow all the bright stars and sample every visible trail. A decreasing
  // radius alone would miss a star swinging from one side to the other.
  const report=await page.evaluate(async()=>{
    const el=document.querySelector('eclipse-toggle');
    const canvas=part('.stars canvas'), c=canvas.getContext('2d');
    const [x,y,w,h]=rect('.stars'), [sx,sy,sw,sh]=rect('.sun');
    const cx=(sx+sw/2-x)*canvas.width/w, cy=(sy+sh/2-y)*canvas.height/h;
    const frame=()=>new Promise(done=>requestAnimationFrame(done));
    const curve=c.quadraticCurveTo, stroke=c.stroke;
    let direction,stat,bend;
    const results=[];
    c.quadraticCurveTo=function(ax,ay,bx,by) {
      bend=Math.abs(ay);
      return curve.call(this,ax,ay,bx,by);
    };
    // Only the centreline is stroked. Its transformed x axis runs from
    // the star to the end of its trail, even when the drag reverses.
    c.stroke=function() {
      const m=this.getTransform(), rx=m.e-cx, ry=m.f-cy;
      const length=Math.hypot(m.a,m.b);
      if(length>1) {
        const alignment=direction*(rx*m.a+ry*m.b)/(Math.hypot(rx,ry)*length);
        stat.minAlignment=Math.min(stat.minAlignment,alignment);
        stat.trails++;
        if(bend*length>.5) stat.curved++;
      }
      return stroke.call(this);
    };
    try {
      for(direction of [1,-1]) {
        stat={trails:0,curved:0,minAlignment:1,sideways:0,tracked:0};
        el.dark=direction===1;
        const anim=part('.moon').getAnimations()[0];
        anim.pause();
        const last=new Map();
        for(let i=1;i<=24;i++) {
          anim.currentTime=anim.effect.getTiming().duration*i/25;
          await frame();
          for(const glint of part('.glints').children) {
            if(glint.style.visibility!=='visible') continue;
            const m=new DOMMatrix(glint.style.transform);
            const dx=m.e*canvas.width/w-cx,dy=m.f*canvas.height/h-cy;
            if(last.has(glint)) {
              const [px,py]=last.get(glint);
              if(direction*(Math.abs(dx)-Math.abs(px))>.05 ||
                 direction*(Math.abs(dy)-Math.abs(py))>.05 ||
                 dx*px<-.05 || dy*py<-.05) stat.sideways++;
              stat.tracked++;
            }
            last.set(glint,[dx,dy]);
          }
        }
        results.push(stat);
        anim.finish();
        await frame();
      }
    } finally { delete c.quadraticCurveTo; delete c.stroke; }
    return results;
  });
  for(const motion of report) {
    assert.ok(motion.tracked && motion.trails && motion.curved,'Expected visible stars and curved trails');
    assert.equal(motion.sideways,0,'Stars moved away from the common centre along one axis');
    assert.ok(motion.minAlignment>.8,'A trail swept sideways instead of pointing towards the centre');
  }
  reports.push({starFlow:report});
  console.log('PASS centred star motion and curved trails in both directions',report);
}

// Drive the same fraction of the real slide on different frame schedules.
// Compare the rendered light at the same position, including a missed frame.
async function checkExposure(page) {
  const report=await page.evaluate(()=>{
    const el=document.querySelector('eclipse-toggle');
    const canvas=part('.stars canvas'), c=canvas.getContext('2d');
    const light=()=>{
      const data=c.getImageData(0,0,canvas.width,canvas.height).data;
      let sum=0;
      for (let i=3;i<data.length;i+=4) sum+=data[i];
      return sum;
    };
    const raf=window.requestAnimationFrame;
    let render,now=performance.now()+200;
    window.requestAnimationFrame=cb=>{render=cb;return 1;};
    try {
      el.dark=true;
      const anim=part('.moon').getAnimations()[0];
      anim.pause();
      const duration=anim.effect.getTiming().duration;
      const step=(dt,t)=>{
        anim.currentTime=t;
        now+=dt;
        render(now);
      };
      const sample=(steps,speed=1)=>{
        const end=duration*.68;
        let t=end-steps.reduce((a,b)=>a+b)*speed;
        step(120,t);
        for (const dt of steps) step(dt,t+=dt*speed);
        return light();
      };
      const regular=[4,8,16].map(n=>sample(Array(n).fill(1000*4/30/n)));
      const uneven=sample([16,17,33,51,16]);
      step(45,duration*.68);
      const fading=light();
      const slow=sample(Array(8).fill(1000/60),.2);
      step(120,duration*.68);
      const held=light();
      step(200,duration*.68);
      const settled=light();
      step(120,duration);
      el.dark=false;
      part('.moon').getAnimations()[0].finish();
      render(performance.now());
      return {regular,uneven,fading,slow,held,settled};
    } finally { window.requestAnimationFrame=raf; }
  });
  const {regular,uneven,fading,slow,held,settled}=report;
  for(const value of [...regular,uneven]) closeTo(value/regular[1],1,.03);
  assert.ok(uneven>fading && fading>held,'Stopping should leave a fading exposure');
  assert.equal(held,settled,'The stars must settle completely during a pause');
  assert.ok(regular[1]>slow && slow>held,'Trails should soften on a slow drag and fade on hold');
  reports.push({exposure:report});
  console.log('PASS consistent starlight at 30, 60, 120 Hz and uneven intervals',report);
}

async function scrubStars(page,layout) {
  const [left,top,d]=await page.evaluate(()=>rect('.moon'));
  const travel=(await page.evaluate(()=>rect('button')[2]))*481/912;
  const x=left+d/2,y=top+d/2;
  const move=async(fraction,offset=0)=>{
    await page.mouse.move(x+travel*fraction+offset,y);
    return starRadius(page);
  };
  assert.equal(await starRadius(page),0);
  await page.mouse.move(x,y);
  await page.mouse.down();
  const radii=[];
  for (const p of [.24,.37,.5,.63,.74,.85,.95]) {
    const radius=await move(p);
    assert.ok(radius>0 && (!radii.length || radius<radii.at(-1)), 'Inward motion at '+p);
    radii.push(radius);
    if(layout==='scene' && (p===.37 || p===.85)) await shot(page,'drag-'+Math.round(p*100));
    if(p===.63 || p===.85) {
      if(p===.63) await shot(page,layout==='scene'?'trails':'header-trails');
      await page.waitForTimeout(350);
      assert.equal(await starRadius(page),radius,'Stars moved while the moon was still');
      const step=await move(p,1);
      assert.ok(step<radius && step>radius-12,'One-pixel drag did not move the stars smoothly');
      assert.equal(await move(p),radius,'Reversing one pixel changed the star path');
    }
  }
  assert.ok(radii[0]-radii.at(-1)>150);
  assert.ok((radii[5]-radii[6])/.1>(radii[0]-radii[1])/.13,'Star did not accelerate inward');
  const end=await move(1);
  assert.ok(end>0 && end<radii.at(-1),'The tracked star should stay in the night sky');
  if(layout==='scene') {
    const hidden=await page.evaluate(()=>[...part('.glints').children].filter(
      star=>star.style.visibility==='hidden').length);
    assert.ok(hidden>0,'Expected stars to cross behind the sun');
  }
  assert.equal(await move(.5),radii[2]);
  assert.equal(await move(0),0);
  await page.mouse.up();
  await checked(page,false);
  assert.deepEqual(await page.evaluate(()=>changes),[]);
  reports.push({layout,dragRadii:radii.map(Math.round)});
  console.log('PASS',layout,'inward drag, hold, one-pixel step and reversal',radii.map(Math.round));
}

async function sampleTravel(page,label,toDark) {
  const rows=await page.evaluate(async()=>{
    const rows=[];
    const sample=t=>{
      rows.push([t,...rect('.face'),...rect('button'),window.scrollX,window.scrollY,
        document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
    };
    sample(performance.now());
    part('button').click();
    do {
      await new Promise(resolve=>requestAnimationFrame(t=>{sample(t);resolve();}));
      if (rows.length>500) throw Error('Animation did not finish');
    } while(part('.moon').getAnimations().length);
    await new Promise(resolve=>requestAnimationFrame(t=>{sample(t);resolve();}));
    return rows;
  });
  assert.ok(rows.length>4);
  const first=rows[0],last=rows.at(-1), sign=toDark?1:-1;
  const travel=first[7]*481/912;
  closeTo(first[3],first[4]);
  closeTo(sign*(last[1]-first[1]),travel,.1);
  let worst=0;
  for(const [index,row] of rows.entries()){
    for(let i=2;i<row.length;i++){
      worst=Math.max(worst,Math.abs(row[i]-first[i]));
      closeTo(row[i],first[i]);
    }
    if(index) assert.ok((row[1]-rows[index-1][1])*sign>=-.02,'Unexpected reversal at '+index);
  }
  await checked(page,toDark);
  reports.push({layout:label,theme:toDark?'dark':'light',samples:rows.length,
    diameter:first[3],maxGeometryChange:Number(worst.toFixed(5))});
  console.log('PASS',label,toDark?'night':'day',rows.length,'samples, max geometry change',worst);
}

async function checkVersions() {
  const gallery=await loadPage('gallery.html',850,570,{reducedMotion:'reduce'});
  const play=gallery.getByRole('button',{name:'Play both'});
  const left=gallery.locator('article').first();
  const waitReady=()=>gallery.waitForFunction(()=>!document.querySelector('#play').disabled);
  const states=()=>gallery.evaluate(()=>Array.from(document.querySelectorAll('iframe'),frame=>{
    const el=frame.contentDocument.querySelector('eclipse-toggle');
    return [el.theme,el.hasAttribute('scene'),el.shadowRoot.querySelector('.moon').getAnimations().length];
  }));
  await waitReady();
  await gallery.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async html=>{ window.copied=html; }
    }});
  });
  for (let i=1;i<=7;i++) {
    const name=i===7?'eclipse-toggle.js':'var-'+i+'.js';
    const path=i===7?name:'variants/'+name;
    const page=await open('examples/var-'+i+'.html',640,416);
    assert.equal(await page.locator('script[src]').getAttribute('src'),'../'+path);
    const [start,mid,end]=await page.evaluate(async()=>{
      const el=document.querySelector('eclipse-toggle');
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      el.disabled=true; el.dark=false; el.disabled=false; // Cancel autoplay.
      const start=rect('.moon');
      el.dark=true;
      const motion=part('.moon').getAnimations()[0];
      motion.pause();
      motion.currentTime=motion.effect.getTiming().duration/2;
      await frame();
      const mid=rect('.moon');
      motion.finish();
      await frame();
      return [start,mid,rect('.moon')];
    });
    assert.ok(start[0]<mid[0] && mid[0]<end[0]);
    for (const index of [1,2,3]) {
      closeTo(start[index],mid[index]);
      closeTo(start[index],end[index]);
    }
    await page.getByRole('switch').press('ArrowLeft');
    await checked(page,false);
    await page.close();

    await left.getByRole('combobox').selectOption(String(i));
    await waitReady();
    const link=left.getByRole('link');
    assert.equal(await link.getAttribute('href'),'./'+path);
    assert.equal(await link.getAttribute('target'),'_blank');
    await left.getByRole('button').click();
    assert.equal(await gallery.evaluate(()=>window.copied),
      '<script defer src="./'+name+'"></script>\n<eclipse-toggle scene sync></eclipse-toggle>');
    await play.click();
    assert.deepEqual(await states(),[['dark',true,0],['dark',true,0]]);
    await play.click();
    assert.deepEqual(await states(),[['light',true,0],['light',true,0]]);
  }
  await gallery.setViewportSize({width:360,height:780});
  await gallery.getByRole('button',{name:'Compact'}).click();
  assert.deepEqual(await states(),[['light',false,0],['light',false,0]]);
  assert.equal(await gallery.evaluate(()=>document.documentElement.scrollWidth),360);
  await gallery.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await left.getByRole('button').click();
  assert.equal(await left.getByRole('textbox').inputValue(),
    '<script defer src="./eclipse-toggle.js"></script>\n<eclipse-toggle sync></eclipse-toggle>');
  await gallery.close();
  console.log('PASS all seven demos, gallery controls, script links, copy and offline fallback');
  if (process.env.ECLIPSE_GALLERY) {
    const packed=await loadPage(resolve(process.env.ECLIPSE_GALLERY),850,570,{reducedMotion:'reduce'});
    const first=packed.locator('article').first();
    for (let i=1;i<=7;i++) {
      await first.getByRole('combobox').selectOption(String(i));
      await packed.waitForFunction(()=>!document.querySelector('#play').disabled);
      const name=i===7?'eclipse-toggle.js':'var-'+i+'.js';
      const [download]=await Promise.all([
        packed.waitForEvent('download'),first.getByRole('link').click()
      ]);
      assert.equal(download.suggestedFilename(),name);
      const expected=await readFile(resolve(base,i===7?name:'variants/'+name));
      assert.deepEqual(await readFile(await download.path()),expected);
    }
    await packed.close();
    console.log('PASS all seven gallery downloads match their original scripts');
  }
}

try {
  const page=await open('index.html',960,720);
  const button=page.getByRole('switch',{name:'Dark mode'});
  assert.equal(await page.evaluate(()=>part('.world').querySelectorAll('img,video,audio,source').length),0);
  await page.mouse.click(30,28);
  await checked(page,false);
  await shot(page,'day');
  await scrubStars(page,'scene');
  await checkStarlight(page);
  await checkWarp(page);
  await checkExposure(page);
  await sampleTravel(page,'scene',true);
  await shot(page,'night');
  await sampleTravel(page,'scene',false);

  // Scrub the real CSS translation while the JS lighting reads its time.
  // Interrupt it in both directions and measure the before/after positions
  // in the same task so no elapsed animation time can hide a snap.
  const jump=await page.evaluate(async()=>{
    const el=document.querySelector('eclipse-toggle');
    let worst=0;
    for(const t of [.23,.45,.63,.84,.54,.78]){
      el.dark=!el.dark;
      const animation=part('.moon').getAnimations()[0];
      animation.pause();
      animation.currentTime=animation.effect.getTiming().duration*t;
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const before=rect('.moon');
      el.dark=!el.dark;
      const after=rect('.moon');
      worst=Math.max(worst,...before.map((value,i)=>Math.abs(value-after[i])));
      const back=part('.moon').getAnimations()[0];
      back.finish();
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    return worst;
  });
  assert.ok(jump<.09,'Reversal jumped '+jump+'px');
  console.log('PASS reversals, maximum handoff change',jump);
  await idle(page);
  await page.evaluate(()=>{window.changes=[];});
  const [left,top,diameter]=await page.evaluate(()=>rect('.moon'));
  const travel=(await button.boundingBox()).width*481/912;
  const x=left+diameter/2, y=top+diameter/2;
  const drag=async fraction=>{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+fraction*travel,y,{steps:7});
    const m=await page.evaluate(()=>rect('.moon'));
    closeTo(m[0],left+fraction*travel,.2);
    closeTo(m[1],top);
    closeTo(m[2],diameter);
    await page.mouse.up();
    const released=await page.evaluate(()=>rect('.moon'));
    closeTo(released[1],top);
    closeTo(released[2],diameter);
    await idle(page);
  };
  await drag(.28);
  await checked(page,false);
  assert.deepEqual(await page.evaluate(()=>changes),[]);
  await drag(.79);
  await checked(page,true);
  assert.deepEqual(await page.evaluate(()=>changes),['dark']);
  console.log('PASS partial drag, direct finger tracking and full drag');

  await page.evaluate(()=>{
    const el=document.querySelector('eclipse-toggle');
    el.dark=false;
    const anim=part('.moon').getAnimations()[0];
    anim.pause();
    anim.currentTime=anim.effect.getTiming().duration*.4;
  });
  const paused=await page.evaluate(()=>rect('.moon'));
  await page.mouse.move(paused[0]+diameter/2,y);
  await page.mouse.down();
  const grabbed=await page.evaluate(()=>rect('.moon'));
  closeTo(grabbed[0],paused[0]);
  await page.mouse.move(paused[0]+diameter/2-25,y);
  closeTo((await page.evaluate(()=>rect('.moon')))[0],paused[0]-25,.15);
  await page.mouse.up();
  await idle(page);
  await checked(page,true);
  console.log('PASS mid-slide grab and interrupted return');

  await page.emulateMedia({reducedMotion:'reduce'});
  const still=await starRadius(page);
  await page.mouse.move(x+travel,y);
  await page.mouse.down();
  await page.mouse.move(x+travel*.66,y);
  assert.equal(await starRadius(page),still);
  await page.mouse.up();
  await button.focus();
  for (const [key,on] of [['ArrowLeft',false],['Space',true],['Enter',false],['ArrowRight',true]]) {
    await page.keyboard.press(key);
    await checked(page,on);
    assert.equal(await page.evaluate(()=>part('.moon').getAnimations().length),0);
  }
  await page.locator('eclipse-toggle').evaluate(el=>el.disabled=true);
  await page.mouse.click(x,y);
  await checked(page,true);
  assert.equal(await button.isDisabled(),true);
  console.log('PASS keyboard, reduced motion and disabled state');
  await page.close();

  const compact=await open('compact.html',640,360);
  await shot(compact,'header');
  await scrubStars(compact,'header');
  await sampleTravel(compact,'header',true);
  assert.equal(await compact.evaluate(()=>document.documentElement.dataset.theme),'dark');
  await compact.reload();
  await checked(compact,true);
  await sampleTravel(compact,'header',false);
  await compact.evaluate(()=>{
    document.documentElement.dir='rtl';
    document.body.style='display:flex;justify-content:flex-start;align-items:center';
    document.body.innerHTML='<eclipse-toggle sync label="حالت تاریک"></eclipse-toggle><eclipse-toggle sync></eclipse-toggle>';
  });
  await compact.getByRole('switch',{name:'حالت تاریک'}).click();
  await idle(compact);
  assert.deepEqual(await compact.evaluate(()=>[...document.querySelectorAll('eclipse-toggle')].map(e=>e.theme)),['dark','dark']);
  assert.equal(await compact.evaluate(()=>document.documentElement.scrollWidth),640);
  console.log('PASS persistence, two synced switches, RTL label and clipped overflow');
  // Art can extend past the switch without enlarging its host page, even
  // in a toolbar that sits flush against the right side of the viewport.
  const overflow=await compact.evaluate(async()=>{
    document.documentElement.dir='ltr';
    document.body.style='display:block;min-height:1800px;margin:0';
    document.body.innerHTML='<header style="display:flex;justify-content:flex-end"><eclipse-toggle style="width:96px"></eclipse-toggle></header>';
    window.scrollTo(0,500);
    const el=document.querySelector('eclipse-toggle');
    const measure=()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,scrollX,scrollY];
    const start=measure();
    el.dark=true;
    for(let i=0;i<45;i++){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      if (measure().join()!==start.join()) throw Error('Page scrolled or resized at frame '+i);
    }
    return start;
  });
  assert.deepEqual(overflow,[640,1800,0,500]);
  console.log('PASS right-aligned switch leaves document size and scroll position unchanged');
  await compact.close();

  const mobile=await open('index.html',390,844,{deviceScaleFactor:2,hasTouch:true,isMobile:true});
  const touch=await mobile.context().newCDPSession(mobile);
  const [mx,my,md]=await mobile.evaluate(()=>rect('.moon'));
  const slide=(type,p)=>touch.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd' ? [] : [{x:mx+md/2+p*md*481/378,y:my+md/2}]});
  await slide('touchStart',0);
  await slide('touchMove',.33);
  const outer=await starRadius(mobile);
  await slide('touchMove',.69);
  const inner=await starRadius(mobile);
  assert.ok(inner>0 && outer>inner,'Touch drag did not draw stars inward');
  await slide('touchMove',0);
  await slide('touchEnd');
  await idle(mobile);
  await checked(mobile,false);
  assert.equal(await starRadius(mobile),0);
  await touch.detach();
  await mobile.getByRole('switch').tap();
  await checked(mobile,true);
  await idle(mobile);
  const {width,height}=await mobile.getByRole('switch').boundingBox();
  closeTo(width/height,912/431,.01);
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  await mobile.setViewportSize({width:844,height:390});
  await mobile.waitForFunction(()=>rect('button')[2]>300);
  const disc=await mobile.evaluate(()=>rect('.moon'));
  closeTo(disc[2],disc[3]);
  console.log('PASS mobile touch, high DPR and rotation');
  await mobile.close();

  const plain=await open('compact.html',480,320);
  await plain.evaluate(()=>{
    // A site can disable animation APIs or block storage.
    part('.moon').animate=undefined;
    Object.defineProperty(window,'localStorage',{get(){throw Error('Storage not available');}});
  });
  const start=await plain.evaluate(()=>rect('.moon'));
  await plain.getByRole('switch').click();
  await plain.waitForFunction(x=>rect('.moon')[0]>x+79,start[0]);
  await checked(plain,true);
  closeTo((await plain.evaluate(()=>rect('.moon')))[2],start[2]);
  await plain.close();
  console.log('PASS standalone fallback when the animation API and storage are unavailable');

  await checkVersions();
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  console.log('PASS no external requests or media');
  await writeFile(shotDir+'/motion.json',JSON.stringify({reports,reversalJump:jump},null,2));
} finally {
  await browser.close();
}
