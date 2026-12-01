// gameplay frames with every DOM overlay hidden (canvas only), for UI design over real footage
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:'new',args:['--mute-audio','--use-angle=metal','--enable-gpu','--window-size=1480,740']});
const p = await b.newPage(); await p.setViewport({width:1480,height:740});
await p.goto('http://127.0.0.1:8141/?auto=1');
await p.waitForFunction(()=>window.__game&&window.__game.G.phase==='glide',{timeout:60000});
await p.addStyleTag({content:'#hud,#reticle,#brackets,#snap,#cloudwall,#banner,#skim,#mode-tag,#corner-btns,#gb-back,#flash,#title,#go,#pause-overlay,#mode-btn,#auto-btn{display:none !important}'});
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const go=async(name,s,ms,pre)=>{ await p.evaluate((s)=>{const g=window.__game.G; g.hold=false; g.s=s;},s); if(pre) await p.evaluate(pre); await wait(ms); await p.screenshot({path:`shots/clean/${name}.png`}); console.log(name, JSON.stringify(await p.evaluate(()=>{const g=window.__game.G;return{s:Math.round(g.s),sk:g.skate&&g.skate.state}}))); };
await go('a-glide',260,2500);
await go('b-fight',620,3500);
await go('c-plunge',1000,2500);
await go('d-ring',1250,2200);
await p.evaluate(()=>{window.__game.G.s=1290});
for(let i=0;i<40;i++){await wait(400); const st=await p.evaluate(()=>{const g=window.__game.G;return g.skate&&g.skate.state}); if(st==='ride'){await wait(2500);break;}}
await p.screenshot({path:'shots/clean/e-skate.png'});
await b.close();
