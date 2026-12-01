// real game with the new HUD, at phone-landscape sizes
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
for (const [w,h] of [[1480,740],[915,422],[740,360]]) {
  const p = await b.newPage(); await p.setViewport({width:w,height:h});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://127.0.0.1:8141/?auto=1');
  await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
  await p.addStyleTag({content:'#title,#go{display:none !important}'});
  for (const [n,s] of [['glide',260],['ring',1250]]) { await p.evaluate((s)=>{const g=window.__game.G; g.hold=false; g.s=s;},s); await wait(2500); await p.screenshot({path:`shots/hud2/${n}-${w}.png`}); }
  console.log(w,h,errs.join('|')||'no errors'); await p.close();
}
await b.close();
