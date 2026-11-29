window.__calls = { submit: [], back: 0, sens: [] };
window.GoBalance = { available: true,
  _runs: [{profileId:'p1',name:'Leo',avatarIndex:1,score:820},{profileId:'p2',name:'Donnie',avatarIndex:4,score:410},{profileId:'me',name:'Mikey',avatarIndex:0,score:150,isYou:true},{profileId:'p3',name:'Raph',avatarIndex:2,score:90}],
  submitScore(v){ window.__calls.submit.push(v); this._runs.push({profileId:'me',name:'Mikey',avatarIndex:0,score:Math.round(v),isYou:true}); return Promise.resolve(true); },
  getScoreboard(){ return Promise.resolve({complete:true, entries:this._runs.slice()}); },
  back(){ window.__calls.back++; }, setSensitivity(p){ window.__calls.sens.push(p); }, on(){}, };
