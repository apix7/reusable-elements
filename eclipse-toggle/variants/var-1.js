/**
 * Eclipse toggle • standalone Web Component
 * All artwork is drawn from gradients, seeded geometry and a rotating sphere.
 */
(() => {
  'use strict';
  if (customElements.get('eclipse-toggle')) return;

  const TAU = Math.PI * 2;
  const W = 912, H = 431, R = 189, TRAVEL = W - H;
  const X = H / 2, Y = H / 2, SUN = X + TRAVEL;
  const clamp = x => Math.min(1, Math.max(0, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  function random(seed) {
    return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  }
  function stops(g, list) {
    for (const [p, color] of list) g.addColorStop(p, color);
    return g;
  }
  function radial(c, x, y, r, colors) {
    c.fillStyle = stops(c.createRadialGradient(x,y,0,x,y,r), colors);
    c.fillRect(x-r,y-r,r*2,r*2);
  }
  function box(el, x, y, width, height) {
    Object.assign(el.style, {
      left:x+'px', top:y+'px', width:width+'px', height:height+'px'
    });
  }

  // A shared equirectangular height/colour map. Crater rims carry two slopes
  // so the walls catch the light independently as the sphere rolls.
  const TW = 1024, TH = 512;
  let terrain;
  function makeTerrain() {
    const tone = new Float32Array(TW * TH);
    const east = new Float32Array(TW * TH), south = new Float32Array(TW * TH);
    const rand = random(426);
    for (const [step, gain] of [[64,23],[32,15],[16,10],[8,6],[4,3],[2,1.5]]) {
      const nx = TW / step, ny = TH / step;
      const grid = Float32Array.from({length: nx * (ny + 1)}, () => (rand() - .5) * 2 * gain);
      for (let y = 0; y < TH; ++y) {
        const row = (y / step | 0) * nx, v = smooth(0, step, y % step);
        for (let x = 0; x < TW; ++x) {
          const i = x / step | 0, j = (i + 1) % nx, u = smooth(0, step, x % step);
          tone[y * TW + x] += mix(mix(grid[row+i], grid[row+j], u),
            mix(grid[row+nx+i], grid[row+nx+j], u), v);
        }
      }
    }
    // Longitude, latitude and radius in radians.
    function spot(lon, lat, size, depth) {
      const cx = TW * (.5 + lon / TAU), cy = TH * (.5 + lat / Math.PI);
      const ry = size * TW / TAU, rx = ry / Math.max(.18, Math.cos(lat));
      const soft = size > .06 ? .3 : .14;
      for (let y = Math.max(0, Math.floor(cy-ry*1.6)); y <= Math.min(TH-1, cy+ry*1.6); ++y) {
        for (let x = Math.floor(cx-rx*1.6); x <= cx+rx*1.6; ++x) {
          const dx = (x-cx)/rx, dy = (y-cy)/ry, d = Math.sqrt(dx*dx + dy*dy);
          if (d > 1.6) continue;
          const i = y*TW + (x & (TW-1));
          if (depth < 0) {
            tone[i] += depth * (1-smooth(.62,1.4,d));
            continue;
          }
          const wall = Math.exp(-(((d-.73)/soft)**2)) * depth;
          const rim = Math.exp(-(((d-1.07)/.23)**2)) * depth;
          tone[i] += (rim*4 - wall*5) - 8*depth*(1-smooth(.6,1.04,d));
          east[i] -= dx * (wall - .28*rim);
          south[i] += dy * (wall - .32*rim);
        }
      }
    }
    spot(-1.96,-.22,.34,-21);
    spot(-1.55,.62,.28,-16);
    spot(.45,.36,.21,-13);
    spot(-.02,.84,.17,-12);
    for (let i=0; i<425; i++) {
      const lon = rand()*TAU - Math.PI, lat = Math.asin(rand()*2-1);
      if (Math.abs(lon)<1.15 && Math.abs(lat)<1.12) continue;
      spot(lon,lat,.009+.062*rand()**4,.38+.62*rand());
    }
    // Crater centres on the initial visible hemisphere.
    const craters = [
      [397,538,14],[444,552,9],[433,640,15],[484,677,21],[438,686,12],[547,699,13],
      [459,444,5],[475,500,5],[362,519,6],[360,553,5],[324,552,7],[355,542,4],
      [417,614,5],[443,592,5],[490,548,5],[501,619,6],[565,561,5],[597,603,5],
      [603,592,7],[629,536,8],[589,470,18],[565,481,8],[573,493,6],[578,423,6],
      [627,652,8],[645,455,4],[516,368,5],[461,358,10],[370,431,6],[341,440,4],
      [388,664,6],[421,674,7],[438,664,5],[429,407,3],[316,506,7],[602,394,4]
    ];
    for (const [x,y,r] of craters) {
      const u=(x-494.5)/R, v=(y-533.5)/R;
      spot(Math.atan2(u,Math.sqrt(1-u*u-v*v)), Math.asin(v), r/R, r>11 ? .83 : 1.05);
    }
    // Bake the stationary rock relief once for all instances. During a turn
    // the renderer only interpolates neighboring longitudes of this surface.
    for (let i=0; i<tone.length; i++) {
      tone[i] = tone[i]*.72 + south[i]*30 - east[i]*6;
      east[i] *= 95;
    }
    return {tone,east};
  }

  class Moon {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', {alpha:false});
    }

    resize(size) {
      terrain ??= makeTerrain();
      const n = Math.max(96, Math.min(376, Math.ceil(size)));
      if (this.n === n) return;
      this.canvas.width = this.canvas.height = this.n = n;
      this.image = this.ctx.createImageData(n,n);
      this.packed = new Uint32Array(this.image.data.buffer);
      this.palette = new Uint8ClampedArray(256*4);
      this.colors = new Uint32Array(this.palette.buffer);
      this.longitude = new Float32Array(n*n);
      this.latitude = new Uint32Array(n*n);
      this.light = new Float32Array(n*n);
      this.limb = new Float32Array(n*n);
      this.start = new Uint32Array(n);
      this.end = new Uint32Array(n);
      // The outer circle is clipped once by CSS. Overdraw by two samples
      // so subpixel translation can never reveal a transparent seam.
      for (let j=0; j<n; j++) {
        const v = (j+.5)*2/n - 1;
        const arc = Math.sqrt(1-v*v);
        const row = Math.floor(TH*(.5+Math.asin(v)/Math.PI))*TW;
        this.start[j] = Math.max(0, Math.floor(n*(1-arc)/2)-2);
        this.end[j] = Math.min(n, n-this.start[j]);
        for (let i=this.start[j]; i<this.end[j]; i++) {
          const k=j*n+i, u=(i+.5)*2/n-1, d=u*u+v*v;
          const z=Math.sqrt(Math.max(0,1-d));
          this.latitude[k]=row;
          this.longitude[k]=TW*(1.5+Math.atan2(u,z)/TAU);
          this.light[k]=171+23*z-14*u-24*v-32*Math.max(0,v)-14*d*d;
          this.limb[k]=u+(z-.65)*.12;
        }
      }
    }

    paint(p, night, dusk) {
      const {tone,east}=terrain;
      const {n,image,start,end,longitude,latitude,light,limb}=this;
      const {packed,palette,colors}=this;
      const dst=image.data;
      const shift=TW*p*TRAVEL/(TAU*R);
      const edge=.34+.58*p, strength=1-smooth(.58,.99,p);
      const falloff=1/(.62-.32*p);
      const red=1-night*.884-dusk*.12;
      const green=1-night*.877-dusk*.087;
      const blue=1-night*.845-dusk*.027;
      // Most of the surface is diffusely lit. Use one pixel lookup there
      // and reserve the directional calculation for the illuminated limb.
      for (let i=0;i<256;i++) {
        const k=i*4;
        palette[k]=i*red;
        palette[k+1]=i*green;
        palette[k+2]=i*blue;
        palette[k+3]=255;
      }
      for (let j=0; j<n; j++) {
        const stop=j*n+end[j];
        for (let k=j*n+start[j]; k<stop; k++) {
          const col=longitude[k]-shift, left=col|0, t=col-left;
          const a=latitude[k]+(left & (TW-1)), b=latitude[k]+((left+1) & (TW-1));
          const relief=tone[a]+(tone[b]-tone[a])*t;
          const base=light[k]+relief;
          const incidence=limb[k]-edge+relief*.001;
          if (incidence<=-.118 || !strength) {
            packed[k]=colors[Math.min(255,Math.max(0,(base+.5)|0))];
            continue;
          }
          const l=clamp((incidence+.085)*falloff);
          const spec=strength*l*l*(3-2*l);
          const lit=strength*smooth(-.118,.2,incidence);
          const shine=spec*117+lit*(24+east[a]+(east[b]-east[a])*t);
          const i=k*4;
          dst[i]=base*red+shine*(1+.29*dusk);
          dst[i+1]=base*green+shine-lit*10;
          dst[i+2]=base*blue+shine*(1-.32*dusk)-lit*30;
          dst[i+3]=255;
        }
      }
      this.ctx.putImageData(image,0,0);
    }
  }

  // Keep the sky fixed in the scene. The same seed is used on resize.
  // Only the strongest points have a separate, slowly twinkling halo.
  function drawStars(layer, width, height, scale, dpr, scene) {
    const canvas=layer.querySelector('canvas');
    const c=canvas.getContext('2d');
    const pixel=Math.min(dpr,2400/width,1800/height);
    canvas.width=Math.max(1,Math.round(width*pixel));
    canvas.height=Math.max(1,Math.round(height*pixel));
    c.scale(canvas.width/width,canvas.height/height);
    const rand=random(9098);
    const fieldW=width/scale, fieldH=height/scale;
    const centerX=width*.5, centerY=height*.5;
    const flashes=layer.querySelector('.glints');
    flashes.replaceChildren();
    const lights=[
      [343,-265,1.08],[-557,390,.96],[305,-421,.98],[-396,295,.9],
      [621,-435,.76],[-333,-402,.68],[665,155,.83],[-645,243,.8],
      [423,316,.79],[-443,-287,.68],[205,342,.62],[-143,-431,.56]
    ];
    function dot(dx,dy,power,glint) {
      const x=centerX+dx*scale, y=centerY+dy*scale;
      const edge=Math.min(x,width-x,y,height-y);
      if (edge<0) return;
      const fade=scene ? 1 : smooth(0,230*scale,edge)*(1-smooth(.68,1,
        Math.hypot(dx/(fieldW/2),dy/(fieldH/2))));
      const light=power*fade;
      const tint=rand()>.74?'255,217,177':'190,217,255';
      const r=Math.max(.45/pixel,scale*(.58+power*1.46));
      const halo=Math.max(2.5/pixel,(glint?34:9)*power*scale);
      c.globalAlpha=clamp(light);
      if (glint || power>.28) {
        radial(c,x,y,halo,[[0,'rgba('+tint+',.62)'],[.16,'rgba('+tint+',.18)'],
          [.45,'rgba('+tint+',.045)'],[1,'rgba('+tint+',0)']]);
      }
      radial(c,x,y,r*1.86,[[0,'#fff'],[.29,'rgba('+tint+',.98)'],[1,'rgba('+tint+',0)']]);
      if (glint && power>.86 && fade>.6) {
        const star=document.createElement('i');
        const reach=Math.max(3,scale*(12+12*power));
        box(star,x-reach,y-reach,reach*2,reach*2);
        star.style.animationDuration=(2.4+rand()*3.6)+'s';
        star.style.animationDelay=(-rand()*6)+'s';
        flashes.appendChild(star);
      }
    }
    for (const pos of lights) dot(...pos,true);
    const count=Math.min(1300,Math.round(fieldW*fieldH/7200*Math.min(1,scale*2)));
    for (let i=0; i<count; i++) {
      const x=(rand()-.5)*fieldW, y=(rand()-.5)*fieldH;
      const bright=scene && (Math.abs(y)>543 || Math.abs(x)>727) && rand()<.038;
      dot(x,y,bright ? .67+rand()*.2 : .13+.39*rand()**3,bright);
    }
  }

  // A small atlas of tapered, luminous strokes. The tail is transparent
  // and the bright head follows the tangent of its own curved trajectory.
  let atlas;
  function makeBrushes() {
    const sheet=document.createElement('canvas');
    const palette=[[255,222,150],[255,147,64],[243,78,111],[182,124,250],[139,179,255]];
    sheet.width=80;
    sheet.height=32*16;
    const c=sheet.getContext('2d');
    for (let i=0; i<32; i++) {
      const t=i*4/31, k=Math.min(3,t|0);
      const color=palette[k].map((v,j)=>Math.round(mix(v,palette[k+1][j],t-k))).join(',');
      const y=i*16+8;
      const grad=stops(c.createLinearGradient(0,0,80,0),[
        [0,'rgba('+color+',0)'],[.67,'rgba('+color+',.72)'],[.91,'rgb('+color+')'],[1,'rgba('+color+',.1)']
      ]);
      c.fillStyle=grad;
      c.beginPath();
      c.moveTo(0,y);
      c.lineTo(73,y-2);
      c.quadraticCurveTo(84,y,73,y+2);
      c.fill();
      c.globalAlpha=.17;
      c.fillRect(2,y-4,76,8);
      c.globalAlpha=.55;
      c.fillStyle='#fff4d9';
      c.fillRect(64,y-.6,12,1.2);
      c.globalAlpha=1;
    }
    return sheet;
  }

  class Streamers {
    constructor(canvas) {
      this.canvas=canvas;
      this.ctx=canvas.getContext('2d');
      this.waves=[];
      const rand=random(236);
      this.paths=Array.from({length:920},()=>{
        const angle=rand()*TAU;
        const jet=.5+.5*Math.cos(angle*4+.4);
        return {
          angle,delay:rand()*.22,life:.58+rand()*.42,
          range:50+(225+jet*238)*rand()**.88,
          curl:.7+rand()*.46,weight:.46+rand()*.54,tint:rand()*.18
        };
      });
    }

    resize(scale,dpr) {
      const side=Math.ceil(1440*scale);
      const n=Math.min(900,Math.round(side*dpr));
      this.canvas.width=this.canvas.height=Math.max(1,n);
      this.unit=n/1440;
      this.count=Math.min(this.paths.length,Math.round(160+850*this.unit));
      box(this.canvas,SUN*scale-side/2,Y*scale-side/2,side,side);
    }

    emit(direction,scene) {
      atlas ??= makeBrushes();
      // Let the existing trails die away on a rapid reversal.
      for (const wave of this.waves) wave.fading=true;
      if (this.waves.length>=2) return;
      this.waves.push({age:0,direction,fade:1,duration:(scene?1180:810)*(direction>0?1:.8)});
    }

    clear() {
      this.waves.length=0;
      this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
    }

    paint(dt) {
      if (!this.waves.length) return;
      const c=this.ctx, unit=this.unit;
      c.clearRect(0,0,this.canvas.width,this.canvas.height);
      c.save();
      c.globalCompositeOperation='lighter';
      for (const wave of this.waves) {
        wave.age+=dt/wave.duration;
        if (wave.fading) wave.fade=Math.max(0,wave.fade-dt/240);
        const back=wave.direction<0;
        const count=back?Math.round(this.count*.55):this.count;
        for (let i=0;i<count;i++) {
          const path=this.paths[i];
          const u=(wave.age-path.delay)/path.life;
          if (u<=0 || u>=1) continue;
          const speed=(1-u)**2;
          const r=R+3+path.range*(1-(1-u)**3)*(back ? .73 : 1);
          const turn=path.curl*wave.direction;
          const angle=path.angle-turn*(u*(2.15-u)+.0026*(r-R));
          const dx=Math.cos(angle),dy=Math.sin(angle);
          const dr=3*path.range*speed*(back ? .73 : 1);
          const tangent=r*turn*(2.15-2*u+.0026*dr);
          const v=Math.sqrt(dr*dr+tangent*tangent);
          const a=(dx*dr+dy*tangent)/v, b=(dy*dr-dx*tangent)/v;
          const len=(6+Math.min(90,v*.065))*path.weight;
          const width=(2+2*path.weight)*Math.max(1,.37/unit);
          const row=Math.floor(31*clamp(u*1.12+path.tint-.11));
          c.globalAlpha=wave.fade*path.weight*smooth(0,.095,u)*(1-smooth(.36,1,u))*(back ? .75 : 1);
          c.setTransform(unit*a,unit*b,-unit*b,unit*a,(720+r*dx)*unit,(720+r*dy)*unit);
          c.drawImage(atlas,0,row*16,80,16,-len,-width*1.75,len,width*3.5);
        }
      }
      c.restore();
      this.waves=this.waves.filter(w=>w.age<1.22 && w.fade>0);
    }
  }

  const template=document.createElement('template');
  template.innerHTML=`
    <style>
      :host {
        display:inline-block; width:96px; aspect-ratio:912/431; position:relative;
        vertical-align:middle; isolation:isolate; -webkit-tap-highlight-color:transparent;
      }
      :host([scene]) { display:block; width:100%; aspect-ratio:4/3; overflow:hidden }
      :host([hidden]) { display:none }
      * { box-sizing:border-box }
      div,canvas,i,button { position:absolute; pointer-events:none }
      .world { inset:0; contain:layout; overflow:clip }
      @supports not (overflow-clip-margin:1px) {
        :host(:not([scene])) .world { overflow:visible }
      }
      .day, .dusk { display:none; inset:0 }
      :host([scene]) .world { background:#101116 }
      :host([scene]) .day {
        display:block;
        background:
          radial-gradient(ellipse 48% 30% at 2% 50%,#e0e0e1 20%,#e0e0e100 95%),
          radial-gradient(ellipse 63% 78% at 68% 49%,#fffef5 3%,#f9f3e9 24%,#eee9e3 64%,#e8e5e2);
      }
      :host([scene]) .dusk {
        display:block;
        background:radial-gradient(ellipse 76% 88% at 70% 53%,#e3a077,#696085 45%,#333e62);
      }
      .stars, .day, .dusk, .light-floor, .noon, .sun, .bloom, .glory, .rim, .flare, .shadow {
        will-change:opacity;
      }
      .stars > canvas, .glints { inset:0; width:100%; height:100% }
      .glints i {
        background:radial-gradient(closest-side,#fffc,#b7d5ff24 18%,transparent 94%);
        animation:shimmer 3s ease-in-out infinite alternate;
      }
      .glints i::before, .glints i::after {
        content:""; position:absolute; width:100%; height:1px; top:calc(50% - .5px);
        background:linear-gradient(90deg,transparent,#deedff9c,transparent)
      }
      .glints i::after { transform:rotate(90deg) }
      @keyframes shimmer { from { opacity:.15 } to { opacity:.88 } }
      @media (prefers-reduced-motion:reduce) { .glints i { animation:none; opacity:.4 } }
      .rail { border-radius:9999px }
      .bed, .light-floor, .night-floor, .twilight-floor { inset:0; border-radius:inherit }
      .night-floor {
        will-change:opacity;
        background:linear-gradient(172deg,#0b0b10 20%,#0e0e13 60%,#16171d);
        box-shadow:inset .32em .7em 1.1em #0005, inset 0 -.25em .48em #ffffff04;
      }
      .light-floor {
        background:
          radial-gradient(ellipse 62% 84% at 82% 52%,#fffff8 10%,#fff8e9 60%,#fff3e100),
          linear-gradient(112deg,#dedede 19%,#e6e3df 42%,#fffcf4 82%);
        box-shadow:
          inset .4em .8em .85em -.22em #5f504525,
          inset .7em 1.35em 2.4em -1em #604f3946,
          inset -.65em -1.3em 1em -.32em #ffffffbc,
          inset -.15em -.2em .36em #ffffff6b;
      }
      .twilight-floor {
        will-change:opacity;
        background:linear-gradient(108deg,#16182b 4%,#383956 44%,#cb8d6d 86%);
        box-shadow:inset .6em .9em 1.7em -.3em #10172b5c;
      }
      .bloom, .glory, .flare { border-radius:50% }
      .bloom {
        background:radial-gradient(closest-side,#fffdd5aa 18%,#ffd59240 36%,#ffba6513 58%,#ffac4600 100%);
      }
      .sun {
        border-radius:50%;
        background:radial-gradient(closest-side,#ffef9a 6%,#ffd872 53%,#ffad49 90%,#e9812e 99%);
        box-shadow:0 0 .52em .1em #ffde7370, 0 0 2.2em .2em #ffd87438;
      }
      .noon {
        inset:0; border-radius:inherit;
        background:radial-gradient(closest-side,#fffef5,#fffef1 55%,#fffec9 88%,#fff6a3 98%,#ffe078);
        box-shadow:0 0 1.5em .27em #fffadc, 0 0 4em .94em #fffce3c4;
      }
      .moon {
        border-radius:50%; will-change:transform; transform-origin:center;
      }
      .shadow {
        inset:-24%;
        background:radial-gradient(closest-side at 51% 53%,#21160654 56%,#38211540 66%,#61442c14 81%,transparent);
      }
      .glory {
        inset:-55%;
        background:radial-gradient(closest-side,
          #fffdee00 40%,#ffffe8 47.53%,#fffcedae 48.2%,#ffe9bf46 50%,
          #ffebcc21 54%,#ffe7cf0d 62%,#ffedd700 87%);
      }
      .face { will-change:transform; inset:0; width:100%; height:100%; border-radius:inherit }
      .rim {
        inset:0; border-radius:inherit;
        box-shadow:inset 0 0 .2em .07em #fffdebc9,inset 0 0 1.09em .26em #ffecce61;
      }
      .flare {
        width:85%; height:85%; left:57.5%; top:7.5%;
        background:radial-gradient(closest-side,#fff 0%,#fff5d6d4 5%,#ffd0956b 17%,#ff994130 35%,transparent 100%);
      }
      button {
        inset:0; width:100%; height:100%; border:0; padding:0; margin:0;
        appearance:none; border-radius:inherit; cursor:pointer; background:transparent;
        pointer-events:auto; touch-action:pan-y; user-select:none; -webkit-user-select:none;
        outline:none;
      }
      button:focus-visible { outline:3px solid #6293f5; outline-offset:5px }
      button:disabled { cursor:default }
      :host([disabled]) .rail { opacity:.62 }
      @media (forced-colors:active) {
        button { border:2px solid ButtonText }
        button:focus-visible { outline-color:Highlight }
        .moon { outline:2px solid ButtonText }
      }
    </style>
    <div class="world">
      <div class="day"></div><div class="dusk"></div>
      <div class="stars" aria-hidden="true"><canvas></canvas><div class="glints"></div></div>
      <div class="rail">
        <div class="bed">
          <div class="night-floor"></div><div class="light-floor"></div><div class="twilight-floor"></div>
        </div>
        <div class="bloom"></div>
        <div class="sun"><div class="noon"></div></div>
        <canvas class="dust" aria-hidden="true"></canvas>
        <div class="moon" aria-hidden="true">
          <div class="shadow"></div><div class="glory"></div>
          <canvas class="face"></canvas><div class="rim"></div><div class="flare"></div>
        </div>
        <button type="button" role="switch"></button>
      </div>
    </div>`;

  function opacity(el, value) {
    el.style.opacity=String(clamp(value));
  }

  // Multiple synced switches may have different widths and travel times.
  // Only the one being operated should animate the page's background.
  const skyOwner=new WeakMap();
  class EclipseToggle extends HTMLElement {
    static observedAttributes=['dark','disabled','label','scene','sync','sky'];
    #el={}; #moon; #dust; #resize; #motion;
    #ready=false; #scale=0; #position=0; #drag=null; #run=null;
    #frame=0; #last=0; #consumeClick=false; #demoTimer=0; #demoing=false;
    #velocity=0; #dirty=false; #layoutKey=''; #fromSync=false;

    constructor() {
      super();
      const root=this.attachShadow({mode:'open',delegatesFocus:true});
      root.appendChild(template.content.cloneNode(true));
      for (const node of root.querySelectorAll('[class]')) this.#el[node.className]=node;
      const b=this.#el.button=root.querySelector('button');
      this.#moon=new Moon(this.#el.face);
      this.#dust=new Streamers(this.#el.dust);
      this.#motion=matchMedia('(prefers-reduced-motion: reduce)');
      this.#resize=new ResizeObserver(entries=>{
        const {width,height}=entries[0].contentRect;
        this.#layout(width,height);
      });
      b.addEventListener('click', e=>{
        if (this.#consumeClick && e.detail) { this.#consumeClick=false; return; }
        this.#choose(!this.dark);
      });
      b.addEventListener('keydown', e=>{
        this.#consumeClick=false;
        if (e.key!=='ArrowRight' && e.key!=='ArrowLeft') return;
        e.preventDefault();
        this.#choose(e.key==='ArrowRight');
      });
      b.addEventListener('pointerdown', e=>{
        if (this.disabled || !e.isPrimary || e.button!==0 || this.#drag) return;
        this.#cancelDemo();
        this.#consumeClick=false;
        // The pointer owns the visible position immediately, even if the
        // thumb was still settling. Preserve where on the thumb it landed.
        this.#freeze();
        this.#drag={id:e.pointerId,x:e.clientX,from:this.#position,active:false,
          time:e.timeStamp,velocity:0,travel:b.getBoundingClientRect().width*TRAVEL/W};
        b.setPointerCapture(e.pointerId);
      });
      b.addEventListener('pointermove', e=>this.#move(e));
      b.addEventListener('pointerup', e=>this.#release(e,false));
      b.addEventListener('pointercancel', e=>this.#release(e,true));
      b.addEventListener('lostpointercapture', e=>this.#release(e,true));
    }

    get dark() { return this.hasAttribute('dark'); }
    set dark(value) { this.toggleAttribute('dark',Boolean(value)); }
    get disabled() { return this.hasAttribute('disabled'); }
    set disabled(value) { this.toggleAttribute('disabled',Boolean(value)); }
    get theme() { return this.dark?'dark':'light'; }
    get #scene() { return this.hasAttribute('scene'); }
    get #sync() { return this.hasAttribute('sync'); }

    connectedCallback() {
      if (this.#sync) this.#readTheme();
      this.#ready=true;
      this.#motion.addEventListener('change',this.#finish);
      this.#position=+this.dark;
      this.#buttonState();
      this.#measure();
      this.#resize.observe(this);
      if (this.#sync) this.#writeTheme(false);
      if (this.hasAttribute('demo') && !this.#sync && !this.disabled && !this.#motion.matches) {
        // The optional demo uses exactly the same transition as normal taps.
        const initial=this.dark;
        this.#demoTimer=setTimeout(()=>{
          this.#demoing=true;
          this.dark=!initial;
          this.#demoing=false;
          this.#demoTimer=setTimeout(()=>{
            this.#demoing=true;
            this.dark=initial;
            this.#demoing=false;
            this.#demoTimer=0;
          },2550);
        },620);
      }
    }
    disconnectedCallback() {
      this.#ready=false;
      if (skyOwner.get(this.ownerDocument)===this) skyOwner.delete(this.ownerDocument);
      this.#layoutKey='';
      this.#resize.disconnect();
      this.#motion.removeEventListener('change',this.#finish);
      this.#finish();
    }
    attributeChangedCallback(name,oldValue,value) {
      if (!this.#ready || oldValue===value) return;
      this.#buttonState();
      if (name==='dark') {
        if (!this.#demoing) this.#cancelDemo();
        if (this.#sync && !this.#fromSync) this.#writeTheme(true);
        this.#animate(this.#velocity,true);
      } else if (name==='sync') {
        this.#cancelDemo();
        if (this.#sync) { this.#readTheme(); this.#writeTheme(false); }
        this.#paint();
      } else if (name==='disabled') this.#finish();
      else if (name==='scene') this.#measure();
      else if (name==='sky') this.#paint();
    }
    #cancelDemo() {
      clearTimeout(this.#demoTimer);
      this.#demoTimer=0;
    }
    #buttonState() {
      this.#el.button.setAttribute('aria-label',this.getAttribute('label') || 'Dark mode');
      this.#el.button.setAttribute('aria-checked',String(this.dark));
      this.#el.button.disabled=this.disabled;
    }
    #readTheme() {
      let theme=this.ownerDocument.documentElement.dataset.theme;
      if (!theme) {
        try { theme=localStorage.getItem('eclipse-theme'); } catch {}
      }
      if (theme==='light' || theme==='dark') this.dark=theme==='dark';
      else if (!this.dark) this.dark=matchMedia('(prefers-color-scheme: dark)').matches;
    }
    #writeTheme(store) {
      const doc=this.ownerDocument;
      doc.documentElement.dataset.theme=this.theme;
      if (!store) return;
      if (this.hasAttribute('sky')) skyOwner.set(doc,this);
      try { localStorage.setItem('eclipse-theme',this.theme); } catch {}
      for (const peer of doc.querySelectorAll('eclipse-toggle[sync]')) {
        if (!(peer instanceof EclipseToggle) || peer.dark===this.dark) continue;
        peer.#fromSync=true;
        try { peer.dark=this.dark; } finally { peer.#fromSync=false; }
      }
    }
    #measure() {
      const style=getComputedStyle(this);
      this.#layout(parseFloat(style.width),parseFloat(style.height));
    }
    #layout(width,height) {
      if (!this.#ready || !width || !height) return;
      const el=this.#el, scene=this.#scene;
      const s=scene?Math.min(width/1440,height/1080):width/W;
      const dpr=Math.min(devicePixelRatio || 1, 3);
      const layoutKey=[width.toFixed(2),height.toFixed(2),dpr,scene].join(',');
      if (this.#layoutKey===layoutKey) return;
      this.#layoutKey=layoutKey;
      const x=scene?(width-1440*s)/2+279*s:0;
      const y=scene?(height-1080*s)/2+318*s:(height-H*s)/2;
      this.#scale=s;
      const fieldW=scene?width:1920*s, fieldH=scene?height:1560*s;
      box(el.stars,(width-fieldW)/2,(height-fieldH)/2,fieldW,fieldH);
      el.world.style.overflowClipMargin=scene?'0px':Math.ceil(615*s)+'px';
      box(el.rail,x,y,W*s,H*s);
      el.rail.style.fontSize=W*s/100+'px';
      // The only writes to the disc dimensions happen here, on layout.
      box(el.moon,(X-R)*s,(Y-R)*s,2*R*s,2*R*s);
      box(el.sun,(SUN-178)*s,(Y-178)*s,356*s,356*s);
      box(el.bloom,(SUN-486)*s,(Y-486)*s,972*s,972*s);
      this.#moon.resize(2*R*s*dpr);
      this.#dust.resize(s,dpr);
      drawStars(el.stars,fieldW,fieldH,s,dpr,scene);
      this.#paint();
      this.#dust.paint(0);
    }

    #paint() {
      if (!this.#ready || !this.#scale) return;
      const p=this.#position, el=this.#el;
      const night=.7*p+.3*smooth(0,1,p);
      const dusk=4*night*(1-night);
      const eclipse=smooth(.64,1,p);
      // Nothing between the two stops depends on direction or target theme.
      // The same position always has the same lighting and lunar longitude.
      if (!this.#run?.animation) el.moon.style.transform=this.#translate(p);
      this.#moon.paint(p,night,dusk);
      opacity(el.day,1-night);
      opacity(el.dusk,.57*dusk);
      opacity(el.stars,smooth(.26,.985,p));
      opacity(el['night-floor'],smooth(0,.48,night));
      opacity(el['light-floor'],1-night);
      opacity(el['twilight-floor'],.47*dusk);
      opacity(el.shadow,1-smooth(.4,.93,p));
      opacity(el.sun,1-smooth(.91,1,p));
      opacity(el.bloom,(1-smooth(.7,1,p))*(.47+.52*dusk));
      opacity(el.noon,1-smooth(.12,.94,p));
      opacity(el.glory,.65*eclipse);
      opacity(el.rim,.7*eclipse);
      opacity(el.flare,.86*smooth(.74,.935,p)*(1-smooth(.935,1,p)));
      if (this.#sync && this.hasAttribute('sky')) {
        const owner=skyOwner.get(this.ownerDocument);
        if (owner && owner!==this && owner.#sync && owner.hasAttribute('sky') && !this.#drag?.active) return;
        if (owner!==this) skyOwner.set(this.ownerDocument,this);
        const color=[224,224,224].map((v,i)=>Math.round(
          mix(mix(v,[16,17,22][i],night),[51,62,98][i],.57*dusk)));
        this.ownerDocument.documentElement.style.setProperty('--eclipse-sky','rgb('+color.join(',')+')');
      }
    }
    #move(e) {
      const d=this.#drag;
      if (!d || e.pointerId!==d.id || !d.travel) return;
      const dx=e.clientX-d.x;
      if (!d.active && Math.abs(dx)<Math.min(4,d.travel*.075)) return;
      d.active=true;
      const next=clamp(d.from+dx/d.travel);
      if (next===this.#position) return;
      const elapsed=Math.max(1,e.timeStamp-d.time);
      d.velocity=(next-this.#position)/elapsed;
      d.time=e.timeStamp;
      this.#position=next;
      this.#el.moon.style.transform=this.#translate(next);
      // Pointer devices can produce many samples between display refreshes.
      this.#dirty=true;
      this.#schedule();
    }
    #release(e,cancelled) {
      const d=this.#drag;
      if (!d || d.id!==e.pointerId) return;
      if (!cancelled) this.#move(e);
      this.#drag=null;
      if (cancelled) { this.#consumeClick=d.active; this.#animate(); return; }
      if (!d.active) return;
      this.#consumeClick=true;
      const velocity=e.timeStamp-d.time<72?d.velocity:0;
      this.#choose(this.#position>=.5,velocity);
    }
    #choose(dark,velocity=0) {
      if (this.disabled) return;
      this.#cancelDemo();
      if (this.dark===dark) { this.#animate(velocity); return; }
      this.#velocity=velocity;
      this.dark=dark;
      this.#velocity=0;
      this.dispatchEvent(new CustomEvent('change',{
        bubbles:true, composed:true, detail:{theme:this.theme,dark}
      }));
    }
    #translate(p) {
      // Percentages keep the relative centre stable during responsive resizes.
      return 'translate3d('+(p*100*TRAVEL/(2*R))+'%,0,0)';
    }
    #freeze() {
      const run=this.#run;
      if (!run) return;
      if (run.animation) {
        const progress=run.animation.effect.getComputedTiming().progress ?? 0;
        this.#position=clamp(run.from+run.distance*progress);
        this.#el.moon.style.transform=this.#translate(this.#position);
        run.animation.cancel();
      }
      this.#run=null;
      this.#paint();
    }
    #animate(velocity=0,changed=false) {
      if (this.#motion.matches || this.disabled || !this.#scale) { this.#finish(); return; }
      this.#freeze();
      const from=this.#position, distance=+this.dark-from;
      if (this.#drag) { this.#consumeClick=this.#drag.active; this.#drag=null; }
      for (const wave of this.#dust.waves) if ((wave.direction>0)!==this.dark) wave.fading=true;
      if (distance!==0) {
        const full=(this.#scene?810:500)*(this.dark?1:.88);
        const duration=Math.max(115,full*Math.sqrt(Math.abs(distance)));
        // Both control points stay in [0,1]. The slope at release can
        // match the finger, while the arrival speed is always zero.
        const slope=clamp(velocity*duration/(3*distance));
        const run=this.#run={from,distance,duration,slope,elapsed:0,emitted:!changed};
        // The compositor owns translation. Lighting samples its eased time.
        // A translation never changes the width, height or clipping circle.
        if (this.#el.moon.animate) {
          run.animation=this.#el.moon.animate([
            {transform:this.#translate(from)},{transform:this.#translate(+this.dark)}
          ],{duration,easing:'cubic-bezier(.33333333,'+slope+',.66666667,1)',fill:'both'});
        }
      }
      if (changed && (this.dark ? from>=.78 : from>.69)) {
        this.#dust.emit(this.dark?1:-1,this.#scene);
        if (this.#run) this.#run.emitted=true;
      }
      this.#last=performance.now();
      this.#schedule();
    }
    #schedule() {
      if (!this.#frame && (this.#run || this.#dirty || this.#dust.waves.length)) {
        this.#frame=requestAnimationFrame(this.#tick);
      }
    }
    #tick=now=>{
      this.#frame=0;
      const dt=Math.max(0,Math.min(40,now-this.#last));
      this.#last=now;
      const run=this.#run;
      if (run) {
        let progress;
        if (run.animation) {
          progress=run.animation.playState==='idle' ? 1 : run.animation.effect.getComputedTiming().progress ?? 0;
        } else {
          // Equivalent cubic on browsers without Element.animate.
          run.elapsed+=dt;
          const t=clamp(run.elapsed/run.duration);
          progress=t*t*(3-2*t)+3*run.slope*t*(1-t)**2;
        }
        this.#position=clamp(run.from+run.distance*progress);
        if (!run.emitted && run.distance>0 && this.#position>=.78) {
          this.#dust.emit(1,this.#scene);
          run.emitted=true;
        }
        if (progress>=1) {
          this.#position=+this.dark;
          this.#el.moon.style.transform=this.#translate(this.#position);
          run.animation?.cancel();
          this.#run=null;
        }
      }
      if (this.#dirty || run) {
        this.#paint();
        this.#dirty=false;
      }
      this.#dust.paint(dt);
      this.#schedule();
    };
    #finish=()=>{
      this.#cancelDemo();
      cancelAnimationFrame(this.#frame);
      this.#frame=0;
      this.#dirty=false;
      this.#run?.animation?.cancel();
      this.#run=this.#drag=null;
      this.#position=+this.dark;
      this.#dust.clear();
      this.#paint();
    };
  }

  customElements.define('eclipse-toggle',EclipseToggle);
})();
