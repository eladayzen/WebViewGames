import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--window-size=1280,720']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.evaluate(()=>{const g=window.__game; g.setAuto(false); g.G.hold=false; g.G.s=1230; g.G.lat=25; g.G.latV=6;});
const st=()=>p.evaluate(()=>{const g=window.__game.G;return{st:g.skate&&g.skate.state,s:+g.s.toFixed(0),lat:+g.lat.toFixed(1)}});
for(let i=0;i<24;i++){await new Promise(r=>setTimeout(r,500)); const s=await st(); console.log(JSON.stringify(s)); if(s.st==='ride')break;}
console.log('errs',JSON.stringify(errs)); await b.close();
