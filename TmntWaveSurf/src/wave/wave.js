// The wave. The game loop calls update(t, heightOnFace) once per frame and gets
// back the rider point, the riding rail, the curtain arc and the crest line.
//
// LOOK (2026-12-02, "painted wave"): the picture is ONE full-screen shader -- sky,
// city, wave face, pitching lip, tube, whitewater, spray. The old look rendered a
// 3D mesh twice and inked it in a post pass; the face came out as a flat wall with
// level streaks and the break as a thin hoop. Now the face has flow lines that climb
// and lean into the curl, the lip is a glassy sheet shredding into foam, and the
// broken wave behind it is a pile of whitewater. The 3D profile maths survives only
// to place the rider (same crest line, same rail, same curtain arc as before).
//
// History of the module, for the parts that are still the prototype's:
//
// SHAPE, BREAK, PALETTE AND TIMING ARE THE PROTOTYPE'S, line for line. What
// changed is plumbing only:
//   * layout(W, H) re-runs the camera fit and the per-column crest fit, so the
//     wave survives a resize (the prototype computed both once, at load).
//   * the Ooze Street palette is a runtime switch -- two post materials, one with
//     the OOZE define, swapped on the full-screen quad -- instead of a second page.
//   * meshes the prototype built but kept invisible (the 3D curtain ribbon, the
//     tumbling foam balls, the capsule rider) are gone; only the rider's position
//     was ever used, so it is kept as a point.
//   * the per-frame 1-pixel readPixels (a GPU sync used for timing) is gone.
//   * 2026-12-03: three.js is gone (it was ~90% of the bundle). All it still did was
//     draw one full-screen quad and project points through a perspective camera;
//     both are done directly below with the same maths and the same shader prefix,
//     and the frames were checked pixel-identical against the three.js build.

// ---------- the camera, as three.js's PerspectiveCamera did it (no zoom, no view offset) ----------
function createCamera(fov, aspect) {
  const cam = { fov, aspect, px: 0, py: 0, pz: 0, m: new Float64Array(12), sx: 1, sy: 1 };
  cam.update = () => { const t = Math.tan(D2R * 0.5 * cam.fov); cam.sy = 1 / t; cam.sx = 1 / (cam.aspect * t); };
  cam.lookAt = (ex, ey, ez, tx, ty, tz) => {   // eye, target; up = +y. Rows of the view rotation, then the eye.
    let zx = ex - tx, zy = ey - ty, zz = ez - tz; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;       // up x z
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;            // z x x
    cam.m.set([xx, xy, xz, yx, yy, yz, zx, zy, zz, ex, ey, ez]);
  };
  /** World point -> normalised device coords (x, y in -1..1), written into out. */
  cam.project = (x, y, z, out) => { const m = cam.m, dx = x - m[9], dy = y - m[10], dz = z - m[11];
    const vx = m[0] * dx + m[1] * dy + m[2] * dz, vy = m[3] * dx + m[4] * dy + m[5] * dz, vz = m[6] * dx + m[7] * dy + m[8] * dz;
    out.x = cam.sx * vx / -vz; out.y = cam.sy * vy / -vz; return out; };
  cam.update();
  return cam;
}
const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });

const NX = 200, NT = 96, XW = 64, X0 = -30;
const PEEL_X = -6;             // where the lip is fully pitching
const RIDER_X = PEEL_X + 2.0;
const SEA_DROP = 0.19;   // 2026-11-24: was 0.12 -- the whole sea sits lower, more sky for a bigger jump         // whole sea line sits this much lower than the ref11 profile
const PROFILE_S = 0.3;
// The shore foam along the bottom (and repainted over the rider). 2026-12-03: Elad is trying the
// game without it; flip back to true to restore it exactly as it was.
const SHORE_FOAM = false;
const ARCH_X = 0.205, ARCH_LIFT = 0.035;   // barrel break: apex x, and how far the lip rises above the shoulder

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t, D2R = Math.PI / 180;

function stageAt(x, time) {    // 0 = unbroken shoulder, 1 = pitching barrel, >1 = closed-out
  const wob = 0.8 * Math.sin(time * 1.0 + x * 0.2);
  return Math.max(0, Math.min(1.25, (PEEL_X + 34 + wob - x) / 34));
}

// ---------- reference crest (ref11), in screen fractions (xf from left, yf from top) ----------
function yTopDyn(xf, t) {   // live crest = reference mean + breathing shoulder + slow swells running right-to-left
  const bump = ss(0.17, 0.24, xf) * (1 - ss(0.27, 0.58, xf)); let y = 0.29 - 0.07 * bump * (1 + 0.18 * Math.sin(6.2832 * t / 4.6));
  y += (0.011 * Math.sin(6.2832 * (xf / 0.55 + t / 5.2)) + 0.007 * Math.sin(6.2832 * (xf / 0.31 + t / 3.6) + 1.3)) * ss(0.15, 0.22, xf);
  return y + (0.25 - y) * (1 - ss(0.15, 0.19, xf)) + SEA_DROP;
}
function yTopRef(xf) { const bump = ss(0.17, 0.24, xf) * (1 - ss(0.27, 0.58, xf)); const y = 0.29 - 0.07 * bump; return y + (0.25 - y) * (1 - ss(0.15, 0.19, xf)) + SEA_DROP; }

const ARCH = `
uniform vec2 uApex, uBase, uShoulder; uniform float uAsp;
const float SEN = 2.6;
// signed distance (height units, >0 = outside/above-left of the arch), arc param s (0 apex .. 1 foot), u (>0 left of apex)
void archSpace(vec2 f, out float d, out float s, out float u){
  float rxL=(uApex.x-uBase.x)*uAsp, rxR=0.15*uAsp, ry=uBase.y-uApex.y;
  float dx=(uApex.x-f.x)*uAsp, dy=uBase.y-f.y;
  float rx = dx>0. ? rxL : rxR;
  u = dx/rx;
  if(dx < 0.){   // right of the apex: hump from the apex down onto the shoulder crest
    float k = smoothstep(0., uShoulder.x*uAsp, -dx);
    float yR = mix(uApex.y, uShoulder.y, k);
    d = yR - f.y; s = 0.; u = -k; return;
  }
  float au=abs(u), av=max(dy/ry,1e-4);
  float r=pow(pow(au,SEN)+pow(av,SEN),1./SEN);
  vec2 g=vec2(pow(au,SEN-1.)/rx, pow(av,SEN-1.)/ry)*pow(r,1.-SEN);
  d=(r-1.)/max(length(g),1e-3);
  s=atan(max(u,0.),av)/1.5708;
}`;
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p*=2.03;a*=.5;}return s;}
// foam puffs: signed distance (cell units) to a field of pulsing circles on a jittered grid
float billow(vec2 p, float t){
  vec2 i=floor(p), f=fract(p); float d=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=vec2(float(x),float(y)); vec2 h=vec2(h21(i+g), h21(i+g+31.7));
    vec2 c=g+0.5+(h-0.5)*0.7;
    d=min(d, length(f-c)-(0.44+0.20*sin(t*(0.7+h.x)+h.y*6.2832)));
  }
  return d;
}
// a row of splash spikes: jagged teeth of uneven height that pump up and down (x in teeth, returns 0..1)
float teeth(float x, float t, float sd){
  float i=floor(x), f=fract(x), h=h21(vec2(i,sd));
  float a=0.30+0.70*abs(sin(t*(1.2+2.*h)+h*40.));
  float s=pow(max(1.-abs(f-0.5-0.25*(h-0.5))*2.2,0.),1.5)*a;
  float x2=x*2.3+3.1, i2=floor(x2), f2=fract(x2), h2=h21(vec2(i2,sd+3.));
  return max(s, 0.5*pow(max(1.-abs(f2-0.5)*2.,0.),1.3)*(0.4+0.6*abs(sin(t*2.+h2*30.))));
}`;

// ONE full-screen pass paints the whole picture: sky, city, the wave face, the pitching
// lip, the tube, the whitewater and the spray. There is no 3D mesh on screen any more
// (the profile maths below is still what places the rider). Everything is drawn in
// "design pixels" (720 tall), so the look is the same on a phone and on a desktop.
const PAINT_FRAG = (ooze, foamTop = false) => `
    ${ooze ? '#define OOZE' : ''}
    ${foamTop ? '#define FOAM_TOP' : ''}
    ${SHORE_FOAM ? '#define SHORE_FOAM' : ''}
    precision highp float;
    uniform vec2 uRes; uniform float uPx,uTime,uDay,uTrough; varying vec2 vUv; ${NOISE} ${ARCH}
    const float SEA_DROP = ${SEA_DROP.toFixed(3)};
    vec3 W0,W1,W2,W3,W4,W5,FW,FS,FD,INK; float DPX;
    float yTop(float xf){   // the live crest line, screen fraction from the top (same maths as yTopDyn in JS)
      float bump=smoothstep(0.17,0.24,xf)*(1.-smoothstep(0.27,0.58,xf));
      float y=0.29-0.07*bump*(1.+0.18*sin(6.2832*uTime/4.6));
      y+=(0.011*sin(6.2832*(xf/0.55+uTime/5.2))+0.007*sin(6.2832*(xf/0.31+uTime/3.6)+1.3))*smoothstep(0.15,0.22,xf);
      return y+(0.25-y)*(1.-smoothstep(0.15,0.19,xf))+SEA_DROP;
    }
    // comic halftone: dots on a 45 degree screen, amt 0..1 = ink coverage. q in design px.
    float dots(vec2 q, float amt, float cell){
      vec2 g=q/cell; g=vec2(g.x+g.y,g.x-g.y)*0.7071; vec2 c=fract(g)-0.5;
      float r=0.74*sqrt(clamp(amt,0.,1.)), aa=0.9/(cell*DPX);
      return smoothstep(r+aa,r-aa,length(c))*step(0.004,amt);
    }
    float yPf(float x){ return mix(yTop(0.10)+0.012, uApex.y+0.022, smoothstep(uApex.x-0.20, uApex.x-0.02, x)); }   // top of the whitewater behind the lip
    float yWf(float x){ return min(uTrough+0.075-0.18*exp(-max(x-0.015,0.)*6.5), 0.975); }                              // top of the foam where the lip lands / along the shore
    ${['yPf', 'yWf'].map((yf) => `
    float sc_${yf}(vec2 P, float fq, float t, float sx){   // a row of pulsing foam scallops sitting on the line
      float gx=(P.x+sx)*fq, i=floor(gx), d=9.;
      for(int n=-2;n<=2;n++){ float id=i+float(n), h=h21(vec2(id,fq));
        float cx=(id+0.5+(h-0.5)*0.6)/fq-sx, r=(0.50+0.26*sin(t*(0.8+h)+h*40.))/fq;
        d=min(d, length(P-vec2(cx, ${yf}(cx/uAsp)+r*0.30))-r); }
      return d; }`).join('')}
    vec3 foamFill(vec2 P, float y, float sx, float sy, float sc, float t, out float line){   // the inside of a foam mass: lit puffs, shaded gaps
      vec2 p=vec2((P.x+sx)*sc, (y+sy)*sc); float b=billow(p,t), b2=billow(p+vec2(0.16,0.20),t);
      line=smoothstep(0.030,0.012,abs(b))*step(-0.03,b2);
      return b<0. ? (b2>-0.03 ? FS : FW) : (b>0.24 ? FD : FS); }
    // The lip. rel: 0 = the edge facing the tube .. 1 = the edge facing the sky / the pile;
    // s: 0 at the apex .. 1 at the foot of the curtain; pc: flow coordinate (runs down the lip with time).
    // sheet = 1 for the pitching lip (shadowed underside, strands), 0 for the crest cap right of the apex.
    vec3 lipColor(float rel, float s, float pc, float extra, float sheet){
      // the cap: as before, light glass going pale at the top
      vec3 cap=mix(W2,W0,smoothstep(0.0,0.9,rel));
      cap=mix(cap, W0, smoothstep(0.60,0.68,vn(vec2(rel*6.+3., pc*1.6)))*0.85);
      cap=mix(cap, W3, smoothstep(0.32,0.26,vn(vec2(rel*7.+9., pc*1.9)))*0.55);
      // the sheet: dark underside -> clear water -> lit outer face, with strands running along the flow
      vec3 gl=mix(mix(W4,W3,0.35), W2, smoothstep(0.02,0.40,rel));
      gl=mix(gl, W1, smoothstep(0.40,0.80,rel));
      gl=mix(gl, W0, smoothstep(0.80,0.97,rel));
      float st=vn(vec2(rel*16.+3., pc*0.85)), st2=vn(vec2(rel*38.+11., pc*1.6));
      gl=mix(gl, W0, dots(gl_FragCoord.xy/DPX, smoothstep(0.62,0.80,st)*0.9, 4.));          // light strands (halftone)
      gl=mix(gl, mix(W4,W5,0.4), smoothstep(0.30,0.22,st2)*0.55*(1.-smoothstep(0.3,0.7,rel)));   // dark strands on the underside
      gl=mix(gl, FW, smoothstep(0.045,0.0,abs(rel-0.84))*0.95);                            // the sky catching the outer face
      gl=mix(gl, mix(W1,FW,0.5), smoothstep(0.10,0.03,rel)*0.85);                          // a thin wet rim on the very edge
      vec3 g=mix(cap, gl, sheet);
      // aeration: white streaks grow down the curtain, then it shreds into foam
      float aer=smoothstep(0.18,0.80, s+extra);
      float streak=smoothstep(0.66-0.30*aer, 0.70-0.30*aer, vn(vec2(rel*24.+5., pc*1.25)))*smoothstep(0.05,0.35,aer)*sheet;
      float fz=fbm(vec2(pc*5., rel*2.6)), f2=fbm(vec2(pc*8.+5., rel*3.));
      vec3 fo=mix(FW, FS, smoothstep(0.56,0.60,f2)); fo=mix(fo, FD, smoothstep(0.70,0.74,f2));
      g=mix(g, mix(FW,FS,0.25), streak);
      float foamy=smoothstep(0.70,0.75, fz*0.62 + s*(0.86-0.12*sheet) + rel*0.20 + extra);
      vec3 c=mix(g, fo, foamy);
      return mix(c, FW, smoothstep(0.15,0.09,rel)*0.9*(1.-sheet));                        // cap: bright wet rim, as before
    }
    // flat three-tone foam: white, a light shade on the under side, a deeper shade right at the edge
    vec3 foamCel(float rel, float c, float t){
      float w=0.10*(vn(vec2(c*2.2, t*0.6))-0.5), r=rel+w;
      vec3 col = r<0.16 ? FD : (r<0.40 ? FS : FW);
      if(r>=0.40 && rel<0.78 && vn(vec2(c*6., rel*5.+t*0.4))>0.80) col=FS;   // a few shade flecks in the white
      return col;
    }
    vec3 oozeWater(vec3 c){ return vec3(c.r*0.85, max(c.g,c.b), c.b*0.18 + 0.5*min(c.r,c.b)); }
    vec3 skyOoze(vec2 uv, vec2 q){
      float sc=uTime*9.;
      vec3 c=mix(vec3(0.10,0.05,0.20),vec3(0.40,0.18,0.57),smoothstep(1.0,0.4,uv.y));
      c=mix(c, vec3(0.91,0.0,0.65), dots(q, 0.07+0.30*smoothstep(0.30,1.0,uv.y), 16.));
      float fx2=floor(uv.x*22.+sc*0.24); float fh=0.58+0.16*h21(vec2(fx2,5.));
      if(uv.y<fh) c=vec3(0.24,0.12,0.30);
      float bx=floor(uv.x*14.+sc*0.30); float bh=0.50+0.18*h21(vec2(bx,3.));
      if(uv.y<bh){ c=mix(vec3(0.16,0.09,0.20), vec3(0.30,0.14,0.18), step(0.5,h21(vec2(bx,8.))));
        vec2 wc2=vec2(uv.x*120.+sc*2.57, uv.y*60.); vec2 wcell=fract(wc2);
        float lit=step(0.55,h21(floor(wc2)));
        if(wcell.x>0.25&&wcell.x<0.75&&wcell.y>0.3&&wcell.y<0.75) c = lit>0. ? mix(vec3(1.,0.83,0.),vec3(0.,0.79,1.),step(0.6,h21(floor(wc2)+1.))) : vec3(0.08,0.05,0.12);
        if(abs(uv.y-bh)<0.006) c=vec3(0.05,0.02,0.08);
      }
      return c;
    }
    // one row of buildings. returns coverage; col = its colour. dens = buildings per screen height, sp = scroll speed
    float cityRow(vec2 P, float y, float dens, float sp, float base, float amp, float seed, out float fr, out float id, out float top){
      float gx=P.x*dens+uTime*sp; id=floor(gx); fr=fract(gx);
      float h=base+amp*h21(vec2(id,seed)); float r=h21(vec2(id,seed+4.));
      float inset = r>0.45 ? 0.20+0.12*h21(vec2(id,seed+6.)) : 0.;            // stepped crown
      float crown = 0.035+0.05*h21(vec2(id,seed+7.));
      float hh = (fr<inset||fr>1.-inset) ? h-crown*step(0.45,r) : h;
      if(r>0.80 && abs(fr-0.5)<0.035) hh=h+0.045+0.03*h21(vec2(id,seed+9.)); // antenna
      if(r<0.16 && fr>0.25 && fr<0.55) hh=h+0.022;                            // water tank
      top=hh; return step(1.-y, hh);
    }
    vec3 sky(vec2 F, vec2 P, vec2 q){
      vec2 uv=vec2(F.x,1.-F.y);
#ifdef OOZE
      return skyOoze(uv,q);
#endif
      // evening (uDay 0) -> sunny day (uDay 1)
      vec3 eve=mix(vec3(0.98,0.42,0.50),vec3(0.22,0.11,0.42),smoothstep(0.42,1.0,uv.y));
      eve=mix(eve,vec3(1.0,0.78,0.38),smoothstep(0.66,0.44,uv.y)*0.75);
      vec3 day=mix(vec3(0.78,0.95,1.0),vec3(0.13,0.50,0.95),smoothstep(0.50,1.02,uv.y));
      day=mix(day, vec3(0.10,0.44,0.92), dots(q, smoothstep(0.70,1.05,uv.y)*0.38, 9.)*0.6);   // halftone falloff into the deep blue
      vec3 c=mix(eve,day,uDay);
      // sun: high and small by day, low and huge in the evening
      vec2 sp=mix(vec2(0.64*uAsp,0.43), vec2(0.82*uAsp,0.13), uDay); float sr=mix(0.17,0.050,uDay);
      float sd=length(P-sp);
      vec3 sunC=mix(mix(vec3(1.0,0.50,0.42),vec3(1.0,0.90,0.50),smoothstep(sr,-sr*0.2,P.y-sp.y)), vec3(1.0,0.98,0.82), uDay);
      c=mix(c, mix(vec3(1.0,0.72,0.45),vec3(1.0,1.0,0.90),uDay), dots(q, 0.60*smoothstep(sr*2.6,sr,sd), 8.)*0.45);
      c=mix(c, sunC, smoothstep(sr+1.5/uRes.y, sr-1.5/uRes.y, sd));
      // clouds: flat graphic shapes, two tones, drifting
      float cy=(F.y-mix(0.20,0.15,uDay)); 
      float cl=fbm(vec2(P.x*1.25+uTime*0.018, F.y*7.5))-abs(cy)*mix(3.4,2.6,step(0.,cy))-0.36;
      float cl2=fbm(vec2(P.x*1.25+uTime*0.018+0.05, F.y*7.5-0.22))-abs(cy-0.012)*mix(3.4,2.6,step(0.,cy))-0.36;
      vec3 cw=mix(vec3(1.0,0.80,0.72),vec3(1.0),uDay), cs=mix(vec3(0.86,0.50,0.66),vec3(0.80,0.92,1.0),uDay);
      float ce=1.2/uRes.y*8.;
      c=mix(c, mix(cs,cw,smoothstep(-ce,ce,cl2)), smoothstep(-ce,ce,cl)*0.95);
      // skyline: far hazy row, then a near row with a lit side, a shaded side and windows
      float fr,id,top; vec3 haze=mix(vec3(0.99,0.62,0.52),vec3(0.80,0.94,1.0),uDay);
      if(cityRow(P,F.y,9.,0.030,0.60,0.15,5.,fr,id,top)>0.5) c=mix(mix(vec3(0.62,0.30,0.52),vec3(0.60,0.76,0.93),uDay), haze, 0.25+0.35*smoothstep(0.16,0.,uv.y-0.50));
      if(cityRow(P,F.y,14.,0.075,0.545,0.14,3.,fr,id,top)>0.5){
        float tint=h21(vec2(id,8.));
        vec3 b=mix(mix(vec3(0.24,0.10,0.34),vec3(0.36,0.14,0.36),tint), mix(vec3(0.34,0.44,0.66),vec3(0.70,0.36,0.34),step(0.55,tint)), uDay);
        b*= fr<0.34 ? 1.18 : (fr>0.80 ? 0.84 : 1.0);                              // sun side / shade side
        vec2 wc=vec2(fr*5., uv.y*72.); vec2 wf=fract(wc); float wid=h21(floor(wc)+id*7.3);
        float win=step(0.22,wf.x)*step(wf.x,0.78)*step(0.25,wf.y)*step(wf.y,0.72)*step(uv.y, top-0.012);
        vec3 wl=mix(mix(vec3(1.0,0.84,0.30),vec3(0.35,0.86,1.0),step(0.72,wid)), vec3(0.80,0.94,1.0), uDay);
        b=mix(b, mix(b*0.72, wl, step(mix(0.62,0.50,uDay),wid)), win);
        if(top-uv.y<0.0045) b*=0.45;                                             // roof line
        c=mix(b, haze, 0.55*smoothstep(0.10,0.,uv.y-0.50));
      }
      return c;
    }
    void main(){
      vec2 F0=vec2(vUv.x,1.-vUv.y); DPX=uPx*uRes.y/720.; vec2 q=gl_FragCoord.xy/DPX;
      float boil=floor(uTime*8.);
      // hand-drawn boil: every edge shivers a design pixel or so, 8 times a second
      vec2 F=F0+(vec2(vn(F0*vec2(70.,40.)+boil*3.1),vn(F0*vec2(70.,40.)+boil*3.1+9.))-0.5)*vec2(0.0030/uAsp,0.0030);
      vec2 P=vec2(F.x*uAsp,F.y);
      float day=uDay;
#ifdef OOZE
      day=1.;
#endif
      W0=mix(vec3(1.00,0.88,0.66),vec3(0.76,1.00,0.90),day); W1=mix(vec3(0.99,0.62,0.60),vec3(0.33,0.91,0.88),day);
      W2=mix(vec3(0.70,0.38,0.70),vec3(0.06,0.73,0.85),day); W3=mix(vec3(0.40,0.25,0.64),vec3(0.02,0.54,0.78),day);
      W4=mix(vec3(0.20,0.14,0.46),vec3(0.03,0.35,0.63),day); W5=mix(vec3(0.09,0.05,0.26),vec3(0.04,0.14,0.38),day);
      FW=mix(vec3(1.0,0.97,0.93),vec3(1.0),day); FS=mix(vec3(0.93,0.74,0.86),vec3(0.72,0.91,0.98),day); FD=mix(vec3(0.68,0.48,0.80),vec3(0.42,0.69,0.92),day);
      INK=vec3(0.05,0.04,0.15);
      float lw=0.0032*mix(0.75,1.35,vn(F0*vec2(60.,34.)+boil*7.13));      // ink half-width (height units), wobbling
#ifdef FOAM_TOP
      // the layer ABOVE the rider: only the shore foam and its outline; everything else is see-through
      float eW0=min(yWf(F.x)-F.y, min(sc_yWf(P,10.,uTime*1.9,uTime*0.30), sc_yWf(P,19.,uTime*2.6,uTime*0.42)));
      if(eW0>lw){ gl_FragColor=vec4(0.); return; }
#endif
      float px=1./(uRes.y*uPx);
      float xa=uApex.x; bool left=F.x<xa;
      float aD,aS,aU; archSpace(F,aD,aS,aU);
      float k=smoothstep(0.,uShoulder.x,F.x-xa), yHump=mix(uApex.y,uShoulder.y,k), yT=yTop(F.x);
      float yc = left ? uApex.y : (k<1. ? min(yT,yHump) : yT);           // top of the water body
      float al = aS*1.9, pc = al*(1.+0.18*al) - uTime*0.42;                // flow coordinate down the lip
      // THE BREAK (3 Dec, after the reference): one thick band of white foam -- along the crest, over the
      // top and down the curtain -- with splash spikes thrown off its outer edge and drips on the tube side.
      float xr=(F.x-xa)/uShoulder.x;
      float lc=(left ? aS*6. : -xr*3.4) - uTime*1.1;                     // along the lip, continuous across the apex
      float th=mix(0.085,0.040,smoothstep(0.,0.9,aS));
      // the spikes lean: thrown back off the crest, flung up off the curtain (hn = height above the band)
      float hn=clamp((left ? aD-th : (yc-mix(0.085,0.010,smoothstep(0.,1.0,k)))-F.y)/0.085, 0., 1.6);
      float tk=teeth(lc+mix(-1.3,0.9,smoothstep(0.15,0.5,aS))*hn, uTime, 1.), tk2=teeth(lc*1.9+7., uTime*1.3, 5.);
      if(!left) pc = -k*0.45 - uTime*0.42;
      float outer=th+0.090*tk*(1.-0.5*smoothstep(0.5,1.,aS));
      float inner=-0.022*tk2*smoothstep(0.03,0.25,aS);
      float capT=mix(0.085,0.010,smoothstep(0.,1.0,k));
      float cap=capT+0.090*tk*(1.-smoothstep(0.15,1.3,xr))+0.010*tk2*smoothstep(0.5,1.3,xr);
      // behind the curtain: the back of the wave, lighter water under a jagged foam line
      float eP=yPf(F.x)-F.y-0.030*teeth(P.x*9.+uTime*0.9, uTime, 9.);   // <0 inside
      // ---- which part of the picture is this pixel? 0 sky, 1 water body, 2 lip sheet, 3 crest cap, 4 whitewater pile
      int part; float edge;   // edge = distance to the silhouette against the sky (for ink)
      if(left){ if(aD<inner) { part=1; edge=1.; } else if(aD<outer){ part=2; edge=outer-aD; } else if(eP<0.){ part=4; edge=min(-eP, aD-outer+0.02); } else { part=0; edge=min(eP, aD-outer); } }
      else { float e=(yc-cap)-F.y; if(e>0.){ part=0; edge=e; } else if(F.y<yc){ part=3; edge=-e; } else { part=1; edge=-e; } }
      vec3 col; float ink=0.;
      if(part==0){
        col=sky(F,P,q);
        // spray torn off the crest and the pile, drifting back in halftone
        float up=max(edge,0.);
        float mist=(1.-smoothstep(0.,0.085,up))*fbm(vec2(P.x*5.+uTime*0.9, F.y*9.+uTime*0.5))*(left?mix(2.1,1.6,smoothstep(0.,0.25,aS)):0.9+1.2*(1.-k));   // continuous across the apex
        col=mix(col, FW, dots(q, clamp(mist*1.25-0.22,0.,1.), 6.)*0.9);
      } else if(part==1){
        // ================= the water: face, tube and the flat sea in front =================
        float v=(F.y-yc)/max(uTrough-yc,0.05);                            // 0 crest .. 1 trough .. >1 flat sea
        float vv=min(v,1.);
        // flow lines: water climbs the face and leans into the curl. psi is constant along a line.
        float gx=0.50*P.x-0.42*exp(-(P.x-xa*uAsp)*2.2);
        float psi=gx-vv*vv - max(v-1.,0.)*1.1;
        float run=P.x+uTime*0.95;
        float gw=v+0.07*(vn(vec2(psi*3.2, run*0.7))-0.5)+0.03*(vn(vec2(psi*9., run*1.6))-0.5);
        vec3 c=W0;
        c=mix(c,W1,dots(q, smoothstep(0.02,0.10,gw), 6.));
        c=mix(c,W2,dots(q, smoothstep(0.17,0.31,gw), 6.));
        c=mix(c,W3,dots(q, smoothstep(0.42,0.58,gw), 6.));
        c=mix(c,W4,dots(q, smoothstep(0.74,0.96,gw), 6.));
        // brush strokes riding the flow: light ones high, dark ones low, thin fast ones at the bottom
        float s1=vn(vec2(psi*24., run*1.3)), s2=vn(vec2(psi*52.+7., (P.x+uTime*1.5)*2.0));
        float ea=0.03;
        c=mix(c, mix(c,W0,0.55), smoothstep(0.78,0.78+ea,s1)*smoothstep(0.02,0.12,v)*(1.-smoothstep(0.55,0.85,v)));
        c=mix(c, mix(c,W5,0.30), smoothstep(0.22,0.22-ea,s1)*smoothstep(0.25,0.5,v));
        c=mix(c, mix(c,FW,0.75), smoothstep(0.86,0.88,s2)*smoothstep(0.50,0.80,v)*(1.-smoothstep(1.0,1.25,v)));
        // foam lace low on the face and across the flat sea
        vec2 lp=vec2((P.x+uTime*1.25)*5.5, psi*17.); float lb=billow(lp, uTime*1.3);
        float laceA=smoothstep(0.62,0.98,v);
        c=mix(c, FW, smoothstep(0.045,0.02,abs(lb-0.05))*laceA*step(0.35,vn(lp*0.6+3.))*0.85);
        // sun sparkles high on the face
        vec2 sg=vec2((P.x+uTime*0.6)*13., F.y*13.); vec2 sf=fract(sg)-0.5; float sh=h21(floor(sg));
        float star=max(0.,1.-(abs(sf.x*sf.y)*70.+length(sf)*3.4))*step(0.90,sh)*max(0.,sin(uTime*5.+sh*50.));
        c=mix(c, FW, clamp(star*2.2,0.,1.)*smoothstep(0.03,0.10,v)*(1.-smoothstep(0.40,0.60,v)));
        // glints: short slanted streaks of light just under the crest (as in the reference)
        float gxs=(P.x+uTime*0.55)*26.+F.y*9., gh=h21(vec2(floor(gxs),2.7));
        float gli=step(abs(fract(gxs)-0.5),0.10+0.12*gh)*step(0.55,gh)*smoothstep(0.05,0.08,v)*(1.-smoothstep(0.10+0.16*gh,0.12+0.16*gh,v));
        c=mix(c, W0, gli*0.75*k);
        // ---- the tube: the face goes dark under the lip, in bands that follow the curl ----
        float dd = left ? -aD : F.y-yHump, wR = left ? 1. : pow(clamp(1.-k,0.,1.),1.6);
        if(k<1. && dd>0.){
          float ws=dd+0.022*(fbm(vec2(aS*6.-uTime*0.45, dd*12.+P.x*3.))-0.5);
          float fade=wR*(1.-0.75*smoothstep(0.55,1.0,aS));
          vec3 t=c;
          // flat bands with clean edges
          t=mix(t, mix(W3,W4,0.6), smoothstep(0.200,0.190,ws));
          t=mix(t, mix(W4,W5,0.55), smoothstep(0.125,0.117,ws));
          t=mix(t, W5, smoothstep(0.058,0.052,ws));
          c=mix(c,t,fade);
        }
        col=c;
      } else if(part==2){
        // ================= the pitching lip: a glassy sheet that shreds into foam as it falls =================
        col=foamCel(clamp((aD-inner)/max(th-inner,1e-3),0.,1.2), lc, uTime);
        ink=max(ink, smoothstep(lw*1.3, lw*0.6, aD-inner));                       // the tube mouth
      } else if(part==3){
        // ================= crest: the lip starting to throw, and the feathering further along =================
        col=foamCel(clamp((yc-F.y)/max(capT,1e-3),0.,1.2), lc, uTime);
      } else {
        // ================= whitewater: puffs with a shaded side =================
        float bd=-eP;
        col=mix(W1,W2,smoothstep(0.,0.35,bd));
        col=mix(col, FW, step(0.80, vn(vec2(P.x*4.+uTime*1.5, F.y*40.)))*0.8);   // streaks of foam sliding down the back
        if(bd<0.022) col=FW; else if(bd<0.034) col=FS;
      }
      // ---- ink on every silhouette against the sky ----
      if(part!=1 || (!left && cap<0.0005)) ink=max(ink, smoothstep(lw, lw*0.45, abs(edge)));
      // ---- where the lip lands: a mound of foam that washes out along the trough, and the shore foam ----
#ifdef SHORE_FOAM
      {
        float eW=min(yWf(F.x)-F.y, min(sc_yWf(P,10.,uTime*1.9,uTime*0.30), sc_yWf(P,19.,uTime*2.6,uTime*0.42)));
        if(eW<0.){
          float ln; col=foamFill(P, F.y, uTime*0.36, uTime*0.03, 15., uTime*2.4, ln);
          col=mix(col, mix(FD,INK,0.35), ln*0.6);
          ink=smoothstep(lw,lw*0.45,-eW); part=4;
        } else {
          ink=max(ink, smoothstep(lw,lw*0.45,eW)*step(0.5,float(part)));
          // mist boiling off the impact
          float md=length((P-vec2(uBase.x*uAsp+0.05,uTrough-0.10))*vec2(0.75,1.));
          float mist=(1.-smoothstep(0.04,0.27,md))*fbm(vec2(P.x*5.-uTime*0.4, F.y*6.+uTime*0.8));
          col=mix(col, FW, dots(q, clamp(mist*1.4-0.28,0.,1.), 6.)*0.8);
        }
      }
#else
      { // no foam: the curtain hits the trough and throws spray up inside the tube
        vec2 c0=vec2(uBase.x*uAsp+0.035, uTrough+0.01);
        vec2 d=P-c0;
        // a column of halftone spray boiling up from the impact, leaning into the tube
        float lean=d.x-0.35*max(-d.y,0.);
        float col_=(1.-smoothstep(0.02,0.10,abs(lean)))*smoothstep(0.01,-0.03,d.y)*(1.-smoothstep(0.10,0.34,-d.y));
        float rise=fbm(vec2(P.x*6.-uTime*0.3, F.y*7.+uTime*1.4));
        float spray=col_*rise*(0.85+0.15*sin(uTime*2.3));
        // and a low cloud of it rolling out along the trough
        float roll=(1.-smoothstep(0.0,0.16,length(d*vec2(0.55,1.6))))*fbm(vec2(P.x*5.-uTime*0.9, F.y*8.+uTime*0.6));
        col=mix(col, FW, dots(q, clamp(max(spray,roll)*1.9-0.45,0.,1.), 5.)*0.95);
        // streaks of water shot straight up out of the impact
        float sx=(P.x-c0.x)*90., sid=floor(sx), sh=h21(vec2(sid,4.2));
        float sy=-d.y/(0.06+0.16*sh), ph=fract(uTime*(0.7+0.6*sh)+sh*7.);
        float streak=step(abs(fract(sx)-0.5),0.12)*step(0.72,sh)*step(abs(sid),5.)*step(0.,sy)*step(sy,ph)*step(ph-0.35,sy);
        if(streak>0.5 && part!=0) col=FW;
      }
#endif
      // ---- spray: drops thrown off the lip and up from the impact ----
      if(F.x<0.62){
        vec2 Pa=vec2(F.x*uAsp,F.y);
        for(int i=0;i<24;i++){
          float fi=float(i), per=0.9+0.7*h21(vec2(fi,3.1)), o=h21(vec2(fi,7.3));
          float ph=fract(uTime/per+o), cyc=floor(uTime/per+o), sd=h21(vec2(fi,cyc));
          vec2 p0,v0;
          if(i<18){ p0=vec2((uApex.x+(-0.045+0.13*sd))*uAsp, uApex.y-0.02); v0=vec2(-0.05-0.24*h21(vec2(fi,cyc+3.)), -0.24-0.30*h21(vec2(fi,cyc+5.))); }
          else { p0=vec2((uBase.x+0.02+0.10*sd)*uAsp, uTrough-0.10); v0=vec2(0.04+0.30*h21(vec2(fi,cyc+3.)), -0.34-0.34*h21(vec2(fi,cyc+5.))); }
          float tt=ph*per*0.8; vec2 pp=p0+v0*tt+vec2(0.,0.85)*tt*tt*0.5;
          float rad=(0.0030+0.0075*h21(vec2(fi,cyc+9.)))*(1.-ph*0.6);
          float dq=length(Pa-pp);
          if(dq<rad){ col = (part==0 && dq>rad-lw*0.55) ? INK : mix(FW,FS,step(rad*0.35,(Pa-pp).x+(Pa-pp).y)); ink=0.; }
        }
      }
#ifdef OOZE
      if(part!=0) col=oozeWater(col);
#endif
      col=mix(col,INK,ink);
      // paper grain
      float g=h21(q+boil)*0.05+vn(q/3.)*0.045;
      col*=0.955+g;
#ifdef FOAM_TOP
      if(eW0>0.){ float a=smoothstep(lw,lw*0.45,eW0); gl_FragColor=vec4(INK*(0.955+g)*a,a); return; }   // the outline, over whatever is below
#endif
      gl_FragColor=vec4(col,1.);
    }`;

export const THEMES = ['toon', 'ooze'];

/**
 * @param {HTMLCanvasElement} canvas  the WebGL canvas (under the gameplay canvas)
 * @param {HTMLCanvasElement} [foamCanvas]  a canvas ABOVE the gameplay canvas: the shore foam is painted again there
 */
export function createWave(canvas, foamCanvas) {
  const camera = createCamera(24, 16 / 9);

  let _T = 0;
  const heightAt = (s, x = 0) => 6.0 + 1.6 * Math.min(s, 1) + 0.25 * Math.sin(x * 0.33 - _T * 1.2) + 0.1 * Math.sin(x * 0.85 + _T * 1.7);

  // profile: integrate heading angle phi along arc length; dir = (-cos phi, sin phi) in (z,y)
  function buildProfile(s, Hh, out) {
    const sc = Math.min(s, 1), L = Hh * mix(2.1, 2.7, sc), dl = L / (NT - 1);
    const phiF = mix(58, 82, sc) * D2R, C = mix(-70, 215 + 15 * Math.sin(_T * 1.3), Math.pow(sc, 0.8)) * D2R, pw = mix(1.0, 1.5, sc);
    let z = 7.5, y = 0;
    for (let i = 0; i < NT; i++) {
      const t = i / (NT - 1), u = Math.max(0, (t - 0.5) / 0.5);
      const phi = phiF * ss(0, 0.55, t) + C * Math.pow(u, pw);
      out.z[i] = z; out.y[i] = y; out.phi[i] = phi;
      z += -Math.cos(phi) * dl; y += Math.sin(phi) * dl;
    }
  }
  const newProf = () => ({ z: new Float32Array(NT), y: new Float32Array(NT), phi: new Float32Array(NT) });

  // ---------- camera: match the reference composition ----------
  // rider column at 23% width, crest at ~30% from top, trough near the bottom edge, sky above the crest
  function placeCam(dx, ly, fov) { camera.fov = fov; camera.update();
    camera.lookAt(9.0 + dx, 9.0 + (ly - 3.6) * 0.6, 44.0, -1.0 + dx, ly, 2.0); }
  function fitCamera() {
    const RX = PEEL_X + 2.0; const s0 = stageAt(RX, 0), H0 = heightAt(s0, RX); const P = newProf();
    buildProfile(s0, H0, P); let top = 0; for (let j = 0; j < NT; j++) if (P.y[j] > P.y[top]) top = j;
    const crest = v3(RX, P.y[top], P.z[top]), trough = v3(RX, 0, 7.5); const jm = Math.round(NT * 0.22), mid = v3(RX, P.y[jm], P.z[jm]);
    const o = v3(), sy = v => (1 - camera.project(v.x, v.y, v.z, o).y) / 2, sx = v => (camera.project(v.x, v.y, v.z, o).x + 1) / 2;
    let dx = 0, ly = 3.6, fov = 24;
    const bs = (f, lo, hi, set, inc) => { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; set(m); if ((f() > 0) === inc) hi = m; else lo = m; } set((lo + hi) / 2); };
    for (let k = 0; k < 8; k++) {
      bs(() => (sy(trough) - sy(crest)) - 0.60, 8, 70, m => { fov = m; placeCam(dx, ly, fov); }, false);
      bs(() => sy(crest) - 0.30, -20, 30, m => { ly = m; placeCam(dx, ly, fov); }, true);
      bs(() => sx(mid) - 0.24, -60, 60, m => { dx = m; placeCam(dx, ly, fov); }, false);
    }
  }

  const colH = new Float32Array(NX), colS = new Float32Array(NX), colYb = new Float32Array(NX), colSx = new Float32Array(NX), colHd = new Float32Array(NX);
  function fitColumns() { // fit each column's height so its silhouette top lands on the reference crest line (camera is fixed)
    const P = newProf(), pv = v3();
    for (let i = 0; i < NX; i++) {
      const x = X0 + (i / (NX - 1)) * XW; let H = 7, sxTop = 0;
      for (let it = 0; it < 8; it++) {
        buildProfile(PROFILE_S, H, P);
        let syTop = 1e9; for (let j = 0; j < NT; j++) { camera.project(x, P.y[j], P.z[j], pv); const yy = (1 - pv.y) / 2; if (yy < syTop) { syTop = yy; sxTop = (pv.x + 1) / 2; } }
        camera.project(x, 0, 7.5, pv); const yb = (1 - pv.y) / 2;
        H *= Math.max(0.3, Math.min(3, (yb - yTopRef(sxTop)) / Math.max(0.02, yb - syTop)));
      }
      colH[i] = H; colS[i] = sxTop < 0.185 ? 2.0 : PROFILE_S; colSx[i] = sxTop; { camera.project(x, 0, 7.5, pv); colYb[i] = (1 - pv.y) / 2; }   // left of the curl = churning tube interior
    }
  }
  function liveHeights(t) {   // screen height of a column scales ~linearly with its world height
    for (let i = 0; i < NX; i++) colHd[i] = colH[i] * (colYb[i] - yTopDyn(colSx[i], t)) / Math.max(0.02, colYb[i] - yTopRef(colSx[i]));
  }
  const colHAt = x => { const f = Math.min(NX - 1, Math.max(0, (x - X0) / XW * (NX - 1))), i0 = Math.floor(f), i1 = Math.min(NX - 1, i0 + 1); return colHd[i0] + (colHd[i1] - colHd[i0]) * (f - i0); };

  // ---------- the picture: one full-screen painted pass ----------
  const vec2 = (x, y) => ({ x, y, set(a, b) { this.x = a; this.y = b; return this; } });
  const uniforms = { uRes: { value: vec2(1, 1) }, uPx: { value: 1 }, uTime: { value: 0 }, uDay: { value: 0 }, uTrough: { value: 0.93 },
    uApex: { value: vec2(0.205, 0.27) }, uShoulder: { value: vec2(0.11, 0.30) }, uBase: { value: vec2(0.03, 0.975) }, uAsp: { value: 16 / 9 } };
  /** One WebGL2 canvas drawing the painted shader on a full-screen quad. */
  function createPass(cv, attrs, foamTop) {
    const gl = cv.getContext('webgl2', attrs);
    if (!gl) return null;
    // three.js's WebGL2 prefix for a ShaderMaterial (GLSL 1 style source), so the shader compiles to the same thing
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0 ? 'highp' : 'mediump';
    const PRE = `#version 300 es\nprecision ${hp} float;\nprecision ${hp} int;\n`;
    const vert = PRE + `#define attribute in\n#define varying out\nin vec2 position; varying vec2 vUv; void main(){vUv=position*0.5+0.5;gl_Position=vec4(position.xy,0.,1.);}`;
    const fragPre = PRE + `#define varying in\nlayout(location = 0) out highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\n#define texture2D texture\n`;
    const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    function program(frag) {
      const p = gl.createProgram(), fs = compile(gl.FRAGMENT_SHADER, fragPre + frag);
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vert)); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'position'); gl.linkProgram(p);
      return { p, fs, ready: false, loc: null };
    }
    // Link both looks now; check (and read uniform locations) on first use, so the GPU compiles them in parallel.
    function use(prog) {
      if (!prog.ready) {
        if (!gl.getProgramParameter(prog.p, gl.LINK_STATUS)) throw new Error('wave shader: ' + (gl.getShaderInfoLog(prog.fs) || gl.getProgramInfoLog(prog.p)));
        prog.loc = {}; for (const k in uniforms) prog.loc[k] = gl.getUniformLocation(prog.p, k);
        prog.ready = true;
      }
      gl.useProgram(prog.p); return prog;
    }
    const progs = { toon: program(PAINT_FRAG(false, foamTop)), ooze: program(PAINT_FRAG(true, foamTop)) };
    // the full-screen quad: three.js's PlaneGeometry(2, 2), same corners and same triangle order
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 1, -1, -1, 1, 1, -1, -1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    return {
      gl, precompile: () => { for (const k of THEMES) use(progs[k]); },
      /** Draw the current look; rows: [y0, y1) from the BOTTOM of the buffer, or null for all of it. */
      draw(rows) {
        const L = use(progs[theme]).loc, u = uniforms;
        gl.uniform2f(L.uRes, u.uRes.value.x, u.uRes.value.y); gl.uniform1f(L.uPx, u.uPx.value); gl.uniform1f(L.uTime, u.uTime.value);
        gl.uniform1f(L.uDay, u.uDay.value); gl.uniform1f(L.uTrough, u.uTrough.value); gl.uniform1f(L.uAsp, u.uAsp.value);
        gl.uniform2f(L.uApex, u.uApex.value.x, u.uApex.value.y); gl.uniform2f(L.uShoulder, u.uShoulder.value.x, u.uShoulder.value.y);
        gl.uniform2f(L.uBase, u.uBase.value.x, u.uBase.value.y);
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        gl.viewport(0, 0, w, h);
        if (rows) {
          gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.enable(gl.SCISSOR_TEST); gl.scissor(0, rows[0], w, Math.max(0, Math.min(h, rows[1]) - rows[0]));
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      },
    };
  }
  // The picture, under the gameplay canvas -- same context attributes three.js asked for.
  const base = createPass(canvas, { alpha: false, depth: true, stencil: true, antialias: false,
    premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'default' }, false);
  if (!base) throw new Error('WebGL2 unavailable');
  const gl = base.gl;
  // The shore foam again, ABOVE the gameplay canvas, so the rider rides into it (2026-12-03, Elad).
  // Optional: without the canvas (or a second context) the foam simply stays under him.
  const top = SHORE_FOAM && foamCanvas ? createPass(foamCanvas, { alpha: true, depth: false, stencil: false, antialias: false,
    premultipliedAlpha: true, preserveDrawingBuffer: false }, true) : null;
  let theme = 'toon';

  // ---------- the rider's place on the face (the only thing the 3D profile is still used for) ----------
  const tmpP = newProf();
  const riderPos = v3(), railW0 = v3(), railW1 = v3(), pv = v3();
  function updateWave(time, heightOnFace) {
    _T = time; liveHeights(time);
    const Hh = colHAt(RIDER_X); buildProfile(PROFILE_S, Hh, tmpP);
    // ride range: trough .. the visible crest (highest point on screen before the lip turns over)
    let vI = 0; { let best = 1e9;
      for (let j = 0; j < NT; j++) { if (tmpP.phi[j] > 1.9) break; camera.project(RIDER_X, tmpP.y[j], tmpP.z[j], pv); if (-pv.y < best) { best = -pv.y; vI = j; } } }
    const railPoint = (hh, out) => { const ff = 0.04 + hh * (vI / (NT - 1) - 0.04), jj = ff * (NT - 1), k0 = Math.floor(jj), k1 = Math.min(NT - 1, k0 + 1), aa = jj - k0;
      const zz = tmpP.z[k0] * (1 - aa) + tmpP.z[k1] * aa, yy = tmpP.y[k0] * (1 - aa) + tmpP.y[k1] * aa, pp = tmpP.phi[k0] * (1 - aa) + tmpP.phi[k1] * aa;
      out.x = RIDER_X; out.y = yy + Math.cos(pp) * 0.12; out.z = zz + Math.sin(pp) * 0.12; return out; };
    railPoint(heightOnFace, riderPos); railPoint(0, railW0); railPoint(1, railW1);
  }

  let W = 0, H = 0;
  /** Size everything to the viewport. The camera and the column fit both depend
   *  on the aspect ratio, so they are re-run here rather than once at load.
   *  W/H stay CSS pixels -- every screen position this module hands out is in CSS px --
   *  the drawing buffer is W*px x H*px (px = render scale, ~devicePixelRatio). */
  let PX = 1;
  function layout(w, h, px = 1) {
    W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h)); PX = px;
    for (const cv of top ? [canvas, foamCanvas] : [canvas]) {   // as three.js setPixelRatio + setSize did
      cv.width = Math.floor(W * PX); cv.height = Math.floor(H * PX); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    camera.aspect = W / H; camera.update();
    // buildProfile and heightAt both read the clock, so pin it to 0 for a refit.
    const keepT = _T; _T = 0; fitCamera(); fitColumns(); _T = keepT;
    uniforms.uRes.value.set(W, H); uniforms.uPx.value = PX; uniforms.uAsp.value = W / H;
  }

  const project = (v) => { camera.project(v.x, v.y, v.z, pv); return { x: (pv.x + 1) / 2 * W, y: (1 - pv.y) / 2 * H }; };

  /**
   * Advance the wave to time t, with the rider at heightOnFace (0 trough .. 1
   * crest), render it, and return the screen-space geometry the gameplay layer
   * draws against: the rider point, the riding rail, the curtain arc, the crest line.
   */
  function update(t, heightOnFace) {
    uniforms.uTime.value = t;
    uniforms.uApex.value.set(ARCH_X, yTopDyn(0.26, t) - ARCH_LIFT); uniforms.uShoulder.value.set(0.11, yTopDyn(ARCH_X + 0.11, t) + 0.004);   // lip apex rides above the live shoulder
    updateWave(t, heightOnFace);
    const riderScreen = project(riderPos);
    const r0 = project(railW0), r1 = project(railW1);
    const crestLine = []; for (let i = 0; i <= 40; i++) crestLine.push(yTopDyn(i / 40, _T) * H);
    const curtain = []; { const A = uniforms.uApex.value, B = uniforms.uBase.value, n = 2.6, ry = B.y - A.y;
      for (let k = 0; k <= 30; k++) { const th = k / 30 * Math.PI / 2, u = Math.pow(Math.sin(th), 2 / n), v = Math.pow(Math.cos(th), 2 / n);
        curtain.push([(A.x - u * (A.x - B.x)) * W, (B.y - v * ry) * H]); } }
    // top of the whitewater pile left of the lip (the shader's yPf, without its scallops): from the
    // left edge to the apex. Together with the curtain it outlines everything that hides what is behind the wave.
    const pileTop = []; { const A = uniforms.uApex.value, y0 = yTopDyn(0.10, _T) + 0.012, y1 = A.y + 0.022;
      for (let k = 0; k <= 12; k++) { const x = A.x * k / 12; pileTop.push([x * W, mix(y0, y1, ss(A.x - 0.20, A.x - 0.02, x)) * H]); } }
    const rail = { x0: r0.x, yTrough: r0.y, x1: r1.x, yCrest: r1.y };
    uniforms.uTrough.value = r0.y / H;
    base.draw(null);
    if (top) { const hb = top.gl.drawingBufferHeight;   // the foam never reaches above trough - 0.2 (scallops included)
      top.draw([0, Math.ceil((1 - (uniforms.uTrough.value - 0.20)) * hb) + 2]); }
    return { riderScreen, rail, curtain, crestLine, pileTop };
  }

  /** 'toon' (default) or 'ooze' (Ooze Street -- the future "double energy" mode). */
  function setTheme(name) {
    if (!THEMES.includes(name)) return;
    theme = name;
  }

  // Compile both looks up front, so the first switch to Ooze Street does not
  // stall a frame compiling a shader mid-run.
  function precompile() {
    base.precompile(); if (top) top.precompile();
  }

  /** Sky time of day: 1 = sunny day, 0 = evening. Pass fade seconds to blend instead of cutting. */
  let dayTarget = 0, dayFade = 0;
  function setDay(v, fadeS = 0) { dayTarget = v; dayFade = fadeS; if (!fadeS) uniforms.uDay.value = v; }
  function stepDay(dt) { const u = uniforms.uDay; if (u.value !== dayTarget) { const k = dayFade > 0 ? dt / dayFade : 1;
    u.value = u.value < dayTarget ? Math.min(dayTarget, u.value + k) : Math.max(dayTarget, u.value - k); } }
  return { layout, update, setTheme, getTheme: () => theme, precompile, renderer: { getContext: () => gl, domElement: canvas }, setDay, stepDay };
}
