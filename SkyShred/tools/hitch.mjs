import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu','--window-size=1280,720']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.evaluate(()=>{window.__game.G.s=1230; window.__hs=[]; let last=performance.now(); const f=()=>{const n=performance.now(); const g=window.__game; window.__hs.push([+(n-last).toFixed(0), g.G.skate?g.G.skate.state:'-', g.renderer.info.programs.length, g.renderer.info.memory.textures, g.renderer.info.memory.geometries]); last=n; requestAnimationFrame(f)}; requestAnimationFrame(f);});
await new Promise(r=>setTimeout(r,30000));
const hs=await p.evaluate(()=>window.__hs);
let prev=null; for(let i=0;i<hs.length;i++){const h=hs[i]; if(h[0]>24 || (prev&&(prev[2]!==h[2]||prev[3]!==h[3]))) console.log(i,JSON.stringify(h)); prev=h;}
const by={};for(const h of hs){(by[h[1]]=by[h[1]]||[]).push(h[0]);}for(const k in by){const a=by[k];console.log(k,a.length,'max',Math.max(...a),'avg',(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1));}console.log('frames',hs.length); await b.close();
