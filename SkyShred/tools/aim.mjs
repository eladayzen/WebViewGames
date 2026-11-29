// aim check: autopilot to the first fight, then take shots while the glider is pushed to lane / height extremes
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu','--window-size=1280,720']});
const p = await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.evaluate(()=>{window.__game.G.s=800;});
await new Promise(r=>setTimeout(r,2500));
const shot=async(n)=>{await p.screenshot({path:`shots/hud/aim-${n}.jpg`}); console.log(n, JSON.stringify(await p.evaluate(()=>{const g=window.__game.G,r=document.getElementById('reticle');return{lat:+g.lat.toFixed(1),nudge:+g.nudge.toFixed(1),ret:[r.style.left,r.style.top,getComputedStyle(r).opacity]}})));};
await shot('idle');
await p.evaluate(()=>{window.__game.setAuto(false);});
for (const [n,k] of [['L','ArrowLeft'],['R','ArrowRight']]) { await p.keyboard.down(k); await new Promise(r=>setTimeout(r,2500)); await shot(n); await p.keyboard.up(k); }
await p.keyboard.down('KeyW'); await new Promise(r=>setTimeout(r,2500)); await shot('up'); await p.keyboard.up('KeyW');
await b.close();
