// skate mode run: autopilot to the first skate ring, ride the platform, launch back out; log + screenshots
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu','--window-size=1280,720']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.evaluate(()=>{window.__game.G.s=1230;});
const st=()=>p.evaluate(()=>{const g=window.__game.G;return{ph:g.phase,st:g.skate&&g.skate.state,s:+g.s.toFixed(0),pz:+g.pz.toFixed(0),px:+g.px.toFixed(1),score:Math.round(g.score),combo:g.skCombo,h:+g.pos.y.toFixed(0)}});
 const done=new Set(); let shots=0;
for (let i=0;i<120;i++){ await new Promise(r=>setTimeout(r,500)); const s=await st(); if(i%2==0) console.log(JSON.stringify(s));
  const key=s.st; if(s.st&&!done.has(key)&&shots<6){done.add(key);shots++;await p.screenshot({path:`shots/hud/skate-${key}.jpg`});}
  if (done.has('out') && !s.st) { console.log('back',JSON.stringify(s)); break; } }
console.log('errs',JSON.stringify(errs)); await b.close();
