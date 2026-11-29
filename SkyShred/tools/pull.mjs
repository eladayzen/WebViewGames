// leg hand-over: sample speed / height / pitch through the cloud exit and the pull-up
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu','--window-size=1280,720']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.evaluate(()=>{const g=window.__game;g.G.s=g.G.leg.L-3;});
for (let i=0;i<9;i++){ await new Promise(r=>setTimeout(r,500)); console.log(JSON.stringify(await p.evaluate(()=>{const g=window.__game.G;return{leg:g.legIdx,s:+g.s.toFixed(0),v:+g.v.toFixed(0),y:+g.pos.y.toFixed(0),pitch:+g.pitch.toFixed(2)}}))); if(i==5) await p.screenshot({path:'shots/hud/pull.jpg'}); }
await b.close();
