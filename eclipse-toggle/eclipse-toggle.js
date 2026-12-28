/**
 * Eclipse toggle • standalone Web Component
 * All artwork is drawn from gradients, seeded geometry and a rotating sphere.
 */
(() => {
  'use strict';
  if (customElements.get('eclipse-toggle')) return;

  const TAU = Math.PI * 2;
  const W = 912, H = 431, R = 189, TRAVEL = W - H;
  const X = H / 2, Y = H / 2, SUN = X + TRAVEL, SUN_R = 178;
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

  // The circular segments on either side of the shared chord give the
  // fraction of the solar disc hidden by the moon. Handle contact explicitly.
  function obscuration(p) {
    const d=(1-p)*TRAVEL;
    if (d>=R+SUN_R) return 0;
    if (d<=R-SUN_R) return 1;
    const a=(d*d+SUN_R*SUN_R-R*R)/(2*d);
    const area=SUN_R*SUN_R*Math.acos(Math.max(-1,Math.min(1,a/SUN_R)))+R*R*Math.acos(clamp((d-a)/R))
      -d*Math.sqrt(Math.max(0,SUN_R*SUN_R-a*a));
    return clamp(area/(Math.PI*SUN_R*SUN_R));
  }

  // Each row has a small star and a bright star with diffraction spikes.
  // Their curved exposures use the same colours as their white-hot cores.
  const TILE=80, TONES=25;
  const trailLight=[];
  let atlas;
  function makeStarAtlas() {
    const sheet=document.createElement('canvas');
    sheet.width=2*TILE;
    sheet.height=TONES*TILE;
    const c=sheet.getContext('2d');
    for (let i=0;i<TONES;i++) {
      const shift=2*i/(TONES-1)-1;
      const colour=shift>0 ? [79,155,255] : [255,114,84];
      const rgb=[232,240,255].map((v,j)=>Math.round(mix(v,colour[j],Math.abs(shift)))).join(',');
      const tint=a=>'rgba('+rgb+','+a+')';
      // One gradient per colour. The trail's own transform sets its length.
      trailLight.push(stops(c.createLinearGradient(0,0,1,0),[
        [0,tint(.98)],[.26,tint(.72)],[.66,tint(.29)],[1,tint(0)]]));
      const y=(i+.5)*TILE;
      for (const bright of [0,1]) {
        const x=(bright+.5)*TILE;
        radial(c,x,y,39,[[0,tint(.96)],[.11,tint(.53)],[.31,tint(.19)],
          [.56,tint(.064)],[1,tint(0)]]);
        if (bright) {
          c.save();
          c.translate(x,y);
          const ray=stops(c.createLinearGradient(-38,0,38,0),[
            [0,tint(0)],[.4,tint(.8)],[.5,'#fff'],[.6,tint(.8)],[1,tint(0)]]);
          c.fillStyle=ray;
          for (let j=0;j<2;j++) {
            c.fillRect(-38,-.82,76,1.64);
            c.rotate(Math.PI/2);
          }
          c.restore();
        }
        radial(c,x,y,bright?6.5:10,[[0,'#fff'],[.26,'#fff'],[.54,tint(.92)],[1,tint(0)]]);
      }
    }
    return sheet;
  }

  // A single catalogue supplies both the moving points and the night sky.
  // A projected parabolic orbit supplies radial distance and depth speed.
  // The switch position controls time, including pauses and reversals.
  const GRAVITY_SCALE=5550; // sqrt(mu / 2) in scene units per full slide
  const CAPTURE=SUN_R-8;
  const deflection=(r,focus,spread)=>1/(1+Math.exp((r-focus)/spread));
  function orbit(dx,dy,arrival,power,rand,depth) {
    const q=16+92*rand()**1.4; // periapsis inside the solar disc
    const sinI=(rand()<.73?1:-1)*(.09+.58*rand());
    const cosI=Math.sqrt(1-sinI*sinI);
    const radius=Math.hypot(dx,dy), nx=dx/radius, ny=dy/radius;
    const radius2=radius*radius/(q*q);
    const d=Math.sqrt((Math.sqrt(4*sinI*sinI+cosI*cosI*radius2)-1-sinI*sinI)/(cosI*cosI));
    // Faint, distant stars provide a slow reference for the nearer ones.
    // Anchor the projection at the final coordinates, even as depth varies.
    const parallax=arrival===1
      ? .036+(.71+.28*depth)*smooth(.16,1.08,power)**1.2
      : .43+.92*depth;
    const k=parallax*GRAVITY_SCALE/(q*Math.sqrt(q));
    // Mirror the curvature across both axes. Rays close to either axis
    // travel almost straight, so the field cannot drift towards one side.
    const diagonal=2*nx*ny;
    // Spread the turn over a different depth for each ray. The deflection
    // eases back into a radial path as the star passes behind the limb.
    const focus=SUN_R+21+39*Math.abs(sinI), spread=11+8*depth;
    const curl=2.36*spread/focus*diagonal*Math.abs(diagonal);
    return {q,sinI,cosI,nx,ny,curl,arrival,focus,spread,parallax,
      rest:deflection(radius,focus,spread),
      k,epoch:d+d*d*d/3+k*arrival,power,tint:(rand()-.42)*.41};
  }

  // A single distance-based curve from first light to the solar limb.
  // The inward velocity always dominates the sideways motion.
  function project(star,p) {
    const {q,cosI,nx,ny,curl,epoch,k,rest}=star;
    const d=2*Math.sinh(Math.asinh(1.5*(epoch-k*p))/3);
    const u=q*(1-d*d)*cosI, v=2*q*d;
    const r=Math.sqrt(u*u+v*v);
    const bend=deflection(r,star.focus,star.spread);
    const angle=curl*(bend-rest);
    const a=Math.cos(angle), b=Math.sin(angle);
    const slope=-r*curl*bend*(1-bend)/star.spread;
    return {x:r*(nx*a-ny*b),y:r*(ny*a+nx*b),r,d,slope,near:smooth(425,CAPTURE,r)};
  }

  // Average the distance travelled over a short exposure. Integrate each
  // linear segment by its duration so a late frame doesn't pulse the sky.
  const EXPOSURE_MS=112;
  class Shutter {
    samples=[];
    rate=0;
    travel(from,to) {
      const {p,now}=this.samples.at(-1);
      let area=0, age=0, distance=0;
      for(let i=this.samples.length-2;i>=0 && age<to;i--) {
        const sample=this.samples[i], nextAge=now-sample.now;
        const a=Math.max(age,from), b=Math.min(nextAge,to);
        if (b>a) {
          const middle=((a+b)/2-age)/(nextAge-age);
          area+=(b-a)*mix(distance,p-sample.p,middle);
        }
        distance=p-sample.p;
        age=nextAge;
      }
      // Before motion began, the star was still at the first sample.
      area+=Math.max(0,to-Math.max(from,age))*distance;
      return area/(to-from);
    }

    update(p,now,reduced) {
      const samples=this.samples, last=samples.at(-1);
      if (!last || reduced || p===0) {
        samples.length=0;
        samples.push({p,now});
        this.short=this.long=this.rate=0;
        return;
      }
      // A direct pointer update and a compositor frame may share a tick.
      now=Math.max(now,last.now);
      // Rounding the same animation time twice can mimic a reversal.
      if (Math.abs(p-last.p)<1e-10) p=last.p;
      if ((p-last.p)*this.rate<0 || now-last.now>EXPOSURE_MS) {
        samples.length=0;
        samples.push({p:last.p,now:Math.max(now-EXPOSURE_MS,last.now)});
      }
      samples.push({p,now});
      while (samples.length>2 && samples[1].now<=now-EXPOSURE_MS) samples.shift();
      // The two windows have mean ages of 32 and 68 milliseconds.
      this.short=this.travel(0,64);
      this.long=this.travel(24,EXPOSURE_MS);
      this.rate=Math.max(-2.5,Math.min(2.5,(this.short+this.long)/.1));
    }
  }

  function curvedTrail(field,star,head,phase,alpha,tone) {
    const {ctx:c,unit,shutter}=field;
    // A star can be behind the limb while its last light is still visible.
    const exposure=mix(shutter.short,shutter.long,head.near);
    const past=Math.min(star.arrival,clamp(phase-Math.max(-.14,Math.min(.14,exposure))));
    const end=Math.min(star.arrival,phase);
    if (past===end) return;
    const tail=project(star,past);
    const dx=(tail.x-head.x)*unit, dy=(tail.y-head.y)*unit;
    const length=Math.sqrt(dx*dx+dy*dy);
    if (length<.65) return;
    const mid=project(star,(end+past)/2);
    // Draw in a frame with the head at (0,0) and tail at (1,0). The
    // quadratic passes through the actual orbit halfway through exposure.
    const mx=2*(mid.x-head.x)*unit, my=2*(mid.y-head.y)*unit;
    const u=(mx*dx+my*dy)/(length*length)-.5;
    const v=(my*dx-mx*dy)/(length*length);
    const remaining=phase>end ? (end-past)/(phase-past) : 1;
    const intensity=alpha*remaining*smooth(.65,4,length)*smooth(SUN_R-5,SUN_R+21,mid.r);
    if (!intensity) return;
    const width=Math.max(.85,unit*(.64+1.65*star.power))/length;
    c.setTransform(dx,dy,-dy,dx,(field.cx+head.x)*unit,(field.cy+head.y)*unit);
    c.strokeStyle=c.fillStyle=trailLight[tone];
    c.beginPath();
    c.moveTo(0,0);
    c.quadraticCurveTo(u,v,1,0);
    c.lineWidth=width*2.75;
    c.globalAlpha=intensity*.18;
    c.stroke();
    // The narrow core fades to a point inside the softer halo.
    c.beginPath();
    c.moveTo(0,-width/2);
    c.quadraticCurveTo(u,v-width*.2,1,0);
    c.quadraticCurveTo(u,v+width*.2,0,width/2);
    c.globalAlpha=intensity;
    c.fill();
  }

  class StarField {
    constructor(layer) {
      this.canvas=layer.querySelector('canvas');
      this.ctx=this.canvas.getContext('2d');
      this.glints=layer.querySelector('.glints');
    }

    resize(width,height,cx,cy,scale,dpr,scene) {
      const pixel=Math.min(dpr,1650/width,1320/height);
      this.canvas.width=Math.max(1,Math.round(width*pixel));
      this.canvas.height=Math.max(1,Math.round(height*pixel));
      this.w=width/scale;
      this.h=height/scale;
      this.cx=cx;
      this.cy=cy;
      this.unit=this.canvas.width/this.w;
      this.scale=scale;
      this.scene=scene;
      this.shutter=new Shutter();
      this.paths=[];
      this.glints.replaceChildren();
      const rand=random(9098), distance=random(1581);
      const add=(x,y,arrival,power)=>{
        const star=orbit(x,y,arrival,power,rand,distance());
        if (power>.93) {
          const glint=document.createElement('i');
          const reach=Math.max(3,scale*17*power);
          box(glint,-reach,-reach,reach*2,reach*2);
          glint.style.animationDuration=(2.4+rand()*3.6)+'s';
          glint.style.animationDelay=(-rand()*6)+'s';
          this.glints.appendChild(glint);
          star.glint=glint;
        }
        this.paths.push(star);
      };
      // A few identifiable lights are kept in the same constellation at
      // totality. Their earlier positions follow the same orbits as the rest.
      const lights=[
        [343,-265,1.08],[-557,390,.96],[305,-421,.98],[-396,295,.9],
        [621,-435,.76],[-333,-402,.68],[665,155,.83],[-645,243,.8],
        [423,316,.79],[-443,-287,.68],[205,342,.62],[-143,-431,.56]
      ];
      for (const [x,y,power] of lights) add(x+this.w/2-cx,y+this.h/2-cy,1,power);
      // Distribute angle and arrival separately. A little jitter breaks up
      // regular spacing without allowing a burst to collect on one side.
      const near=Math.round(48+230*Math.min(1,this.unit*1.35));
      for (let i=0;i<near;i++) {
        const angle=TAU*(i*.754877666+.073*rand());
        const time=(i*.569840291+.085*rand()+.13)%1;
        add(CAPTURE*Math.cos(angle),CAPTURE*Math.sin(angle),1-.8*time**1.39,.32+.67*rand()**2);
      }
      const count=Math.min(1000,Math.round(this.w*this.h/6300*Math.min(1,scale*2)));
      for (let i=0;i<count;i++) {
        const x=rand()*this.w-cx, y=rand()*this.h-cy;
        const railX=Math.min(0,Math.max(-TRAVEL,x));
        if (Math.hypot(x-railX,y)<H/2+9) continue;
        add(x,y,1,.19+.62*rand()**3);
      }
    }

    paint(p,reduced,now) {
      this.shutter.update(p,now,reduced);
      this.rate=this.shutter.rate;
      const c=this.ctx, unit=this.unit, phase=reduced?1:p;
      c.clearRect(0,0,this.canvas.width,this.canvas.height);
      if (!p) return;
      atlas ??= makeStarAtlas();
      c.save();
      c.globalCompositeOperation='lighter';
      for (const star of this.paths) {
        const {q,sinI,k,power,glint}=star;
        if (phase-Math.max(0,this.shutter.long)>star.arrival) {
          if (glint) glint.style.visibility='hidden';
          continue;
        }
        const head=project(star,Math.min(phase,star.arrival));
        const {x,y,r,d,near}=head;
        const sx=this.cx+x, sy=this.cy+y;
        const edge=Math.min(sx,sy,this.w-sx,this.h-sy);
        const visible=edge>=-30 && r>SUN_R-6;
        const fade=this.scene?1:smooth(0,215,edge);
        const motion=smooth(0,1.75,Math.abs(this.rate)*star.parallax);
        const light=clamp(power*fade);
        const alpha=light*smooth(SUN_R-6,SUN_R+30,r);
        if (glint) {
          glint.style.visibility=visible?'visible':'hidden';
          glint.style.setProperty('--light',alpha*(1-.62*motion));
          glint.style.transform='translate3d('+sx*this.scale+'px,'+sy*this.scale+'px,0)';
        }
        if (edge< -30 || !light) continue;

        // Project the orbit's velocity into the sky plane and along the
        // line of sight. Positive z approaches the viewer (blue). The colour
        // shift is exaggerated so it remains legible at toolbar sizes.
        const a=2*q*k/(1+d*d);
        const vz=a*d*sinI;
        const shift=Math.tanh(.00145*vz*this.rate);
        const tone=Math.round((TONES-1)*clamp(.5+.5*(star.tint+shift)));
        const row=TILE*tone;
        const px=sx*unit, py=sy*unit;
        if (this.rate) curvedTrail(this,star,head,phase,light,tone);
        if (!visible || !alpha) continue;
        // Stretch the head along the derivative of the very same curve.
        const shear=near*motion;
        c.globalAlpha=alpha*(1-.19*motion);
        const bright=power>.74;
        const size=Math.max(bright?11:6,(bright?49:24)*power*unit);
        if (shear<.0001) {
          c.setTransform(1,0,0,1,0,0);
          c.drawImage(atlas,bright?TILE:0,row,TILE,TILE,px-size/2,py-size/2,size,size);
        } else {
          const {slope}=head;
          const norm=r*Math.sqrt(1+slope*slope);
          const tx=(x-y*slope)/norm, ty=(y+x*slope)/norm;
          const width=1-.21*shear, extra=1.08*shear;
          const cross=tx*ty*extra;
          c.setTransform(width+tx*tx*extra,cross,cross,width+ty*ty*extra,px,py);
          c.drawImage(atlas,bright?TILE:0,row,TILE,TILE,-size/2,-size/2,size,size);
        }
      }
      c.restore();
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
      @keyframes shimmer { from { opacity:calc(.15 * var(--light)) } to { opacity:calc(.88 * var(--light)) } }
      @media (prefers-reduced-motion:reduce) { .glints i { animation:none; opacity:calc(.4 * var(--light)) } }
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
      <div class="rail">
        <div class="bed">
          <div class="night-floor"></div><div class="light-floor"></div><div class="twilight-floor"></div>
        </div>
        <div class="bloom"></div>
        <div class="stars" aria-hidden="true"><canvas></canvas><div class="glints"></div></div>
        <div class="sun"><div class="noon"></div></div>
        <div class="glory"></div>
        <div class="moon" aria-hidden="true">
          <div class="shadow"></div>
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
    #el={}; #moon; #stars; #resize; #motion;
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
      this.#stars=new StarField(this.#el.stars);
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
        this.#animate(this.#velocity);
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
      const fieldX=(width-fieldW)/2-x, fieldY=(height-fieldH)/2-y;
      box(el.stars,fieldX,fieldY,fieldW,fieldH);
      el.world.style.overflowClipMargin=scene?'0px':Math.ceil(615*s)+'px';
      box(el.rail,x,y,W*s,H*s);
      el.rail.style.fontSize=W*s/100+'px';
      // The only writes to the disc dimensions happen here, on layout.
      box(el.moon,(X-R)*s,(Y-R)*s,2*R*s,2*R*s);
      box(el.sun,(SUN-SUN_R)*s,(Y-SUN_R)*s,2*SUN_R*s,2*SUN_R*s);
      box(el.bloom,(SUN-486)*s,(Y-486)*s,972*s,972*s);
      box(el.glory,(SUN-R*2.1)*s,(Y-R*2.1)*s,4.2*R*s,4.2*R*s);
      this.#moon.resize(2*R*s*dpr);
      this.#stars.resize(fieldW,fieldH,SUN-fieldX/s,Y-fieldY/s,s,dpr,scene);
      this.#paint();
    }

    #paint(now=performance.now()) {
      if (!this.#ready || !this.#scale) return;
      const p=this.#position, el=this.#el;
      const covered=obscuration(p);
      const night=.62*p+.38*covered;
      const dusk=4*night*(1-night);
      const eclipse=smooth(.79,1,covered);
      // The same position always has the same lighting and lunar longitude.
      if (!this.#run?.animation) el.moon.style.transform=this.#translate(p);
      this.#moon.paint(p,night,dusk);
      this.#stars.paint(p,this.#motion.matches || this.disabled,now);
      opacity(el.day,1-night);
      opacity(el.dusk,.57*dusk);
      opacity(el.stars,.58*smooth(.065,.39,p)+.42*smooth(.28,.92,p));
      opacity(el['night-floor'],smooth(0,.48,night));
      opacity(el['light-floor'],1-night);
      opacity(el['twilight-floor'],.47*dusk);
      opacity(el.shadow,1-smooth(.4,.93,p));
      opacity(el.sun,1-smooth(.97,1,covered));
      opacity(el.bloom,(1-covered)*(.47+.52*dusk));
      opacity(el.noon,1-smooth(.12,.94,p));
      opacity(el.glory,.65*eclipse);
      opacity(el.rim,.7*eclipse);
      opacity(el.flare,.86*smooth(.6,.936,covered)*(1-smooth(.936,1,covered)));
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
    #animate(velocity=0) {
      if (this.#motion.matches || this.disabled || !this.#scale) { this.#finish(); return; }
      this.#freeze();
      const from=this.#position, distance=+this.dark-from;
      if (this.#drag) { this.#consumeClick=this.#drag.active; this.#drag=null; }
      if (distance!==0) {
        const full=(this.#scene?810:500)*(this.dark?1:.88);
        const duration=Math.max(115,full*Math.sqrt(Math.abs(distance)));
        // Both control points stay in [0,1]. The slope at release can
        // match the finger, while the arrival speed is always zero.
        const slope=clamp(velocity*duration/(3*distance));
        const run=this.#run={from,distance,duration,slope,elapsed:0};
        // The compositor owns translation. Lighting samples its eased time.
        // A translation never changes the width, height or clipping circle.
        if (this.#el.moon.animate) {
          run.animation=this.#el.moon.animate([
            {transform:this.#translate(from)},{transform:this.#translate(+this.dark)}
          ],{duration,easing:'cubic-bezier(.33333333,'+slope+',.66666667,1)',fill:'both'});
        }
      }
      this.#last=performance.now();
      this.#schedule();
    }
    #schedule() {
      if (!this.#frame && (this.#run || this.#dirty || this.#stars.rate)) {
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
        if (progress>=1) {
          this.#position=+this.dark;
          this.#el.moon.style.transform=this.#translate(this.#position);
          run.animation?.cancel();
          this.#run=null;
        }
      }
      if (this.#dirty || run) {
        this.#paint(now);
        this.#dirty=false;
      } else if (this.#stars.rate) {
        this.#stars.paint(this.#position,this.#motion.matches,now);
      }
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
      this.#paint();
    };
  }

  customElements.define('eclipse-toggle',EclipseToggle);
})();
