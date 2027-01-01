/* BWB league office: franchise swaps, and (later) the league's rules votes. Loaded after showdown.js.
   A swap is a real event from the league's history: a franchise leaves and another takes its place. */
(()=>{
/* the swaps, read off the league's division history. `y` is the season the new club plays its first year. */
const SWAPS=[
  {y:2016,out:'Brookside Squirrels',in:'Brentwood Braves'},
  {y:2017,out:'Brentwood Aces',in:'Glenwood Process'},
  {y:2018,out:'Brentwood Braves',in:'Harris Kings'},
  {y:2019,out:'Brentwood Mustangs',in:'Purchase PawSox'},
  {y:2021,out:'Beaver Brook Lavahogs',in:'Brentwood Gladiators'},
  {y:2021,out:'Purchase PawSox',in:'Purchase Dragons'},
  {y:2022,out:'Harris Kings',in:'Shelton Shock'},
  {y:2022,out:'Glenwood Process',in:'Brentwood Bananas'},
  {y:2024,out:'Purchase Dragons',in:'Brentwood Braves'},
  {y:2025,out:'Brentwood Bananas',in:'Silver Lake Snapping Turtles'},
  {y:2025,out:'Shelton Shock',in:'Downtown Titans'},
  {y:2026,out:'Brentwood Braves',in:'Harris Kings'},
  {y:2026,out:'Downtown Titans',in:'Shelton Shock'},
];
const $=s=>document.querySelector(s);
const lg=()=>G.lg||(G.lg={done:{},declined:{}});
const swapKey=s=>s.y+'|'+s.out;
/* things that keep their own history under the old name */
const KEEP=new Set(['players','history','career','log_','plog_','awards','news','wire','dyn','inbox','ann','lg','gate']);

/* the club keeps everything (roster, captains, chemistry, money) and takes a new name, colors and logo */
function renameTeam(a,b){
  const me=a===G.me;
  G.teams[b]=G.teams[a]; delete G.teams[a];
  G.cfg[b]=me?G.cfg[a]:{...G.cfg[a],...histStyle(b)}; delete G.cfg[a];
  for(const k of Object.keys(G)){ if(KEEP.has(k)||k==='teams'||k==='cfg') continue; const v=G[k];
    if(!v||typeof v!=='object'||Array.isArray(v)) continue;
    for(const key of Object.keys(v)){ if(key===a){ v[b]=v[a]; delete v[a]; } else if(key.includes(a)){ v[key.split(a).join(b)]=v[key]; delete v[key]; } } }
  if(G.lastClub) for(const n in G.lastClub) if(G.lastClub[n]===a) G.lastClub[n]=b;
  if((G.dead||[]).length) G.dead.forEach(d=>{ if(d.t===a) d.t=b; });
  Object.values(G.players).forEach(p=>{ if(p.home===a&&p.pers!=='loyal') p.home=b; });   /* the loyal ones stay loyal to the franchise they knew */
  if(G.me===a) G.me=b;
  if(G.champ===a) G.champ=b;
}
/* players who played for the incoming club that year and are not in the league yet. They reach free agency this winter whatever you decide. */
const debutants=s=>{ const set=new Set(); try{ ((SD_DATA[s.y]||{})[s.in]||[]).forEach(r=>set.add(r[0])); ((DATA.hf[s.in]||{})[s.y]||[]).forEach(n=>set.add(n)); }catch(e){}
  return [...set].filter(n=>!G.players[n]); };
const due=()=>SWAPS.filter(s=>s.y===G.year+1&&!lg().done[swapKey(s)]);

const loyalOn=t=>(G.teams[t]||[]).filter(n=>(P(n).pers||'')==='loyal');
const list=a=>a.length<=1?(a[0]||''):a.slice(0,-1).join(', ')+' and '+a.at(-1);
function doSwap(s){
  const out=s.out, inn=s.in, mine=out===G.me, inNick=(clubEra(inn,s.y)||{}).nick||nick(inn);
  renameTeam(out,inn); lg().done[swapKey(s)]=1;
  const txt=`The ${inNick} joined the league for ${s.y}, taking over the ${nick(out)} franchise${mine?'':`'s spot. Same players, new name`}.`;
  if(mine){ const up=loyalOn(inn); up.forEach(n=>{ try{ bump(n,-12); addRel(n,-8); }catch(e){} });
    if(up.length){ const t2=`${list(up)} ${up.length>1?'are':'is'} upset about the ${nick(out)} name disappearing. ${up.length>1?'They were':'He was'} loyal to the franchise, not the logo.`; G.news.unshift(`${G.year}: ${t2}`); try{ dlog(t2); announce('Loyalty hurt',t2,'dyn'); }catch(e){} } }
  G.news.unshift(`${G.year}: ${mine?`you rebranded the ${nick(out)} as the ${inNick}. Same players, new name, colors and logo.`:txt}`);
  wire(mine?`Your club is now the ${inNick}.`:txt);
  announce('League news',mine?`The ${nick(out)} are now the ${inNick}.`:txt,'home');
}
function skipSwap(s,why){ lg().done[swapKey(s)]=why||1; if(why==='declined') lg().declined[s.in]=1; }

const origOff=offseason;
offseason=function(){
  if(!G||G.showdown||G.gate) return G&&G.gate?render():origOff();
  if(G.era){
    for(const s of due()){
      if(!G.teams[s.out]||G.teams[s.in]){ skipSwap(s,'none'); continue; }       /* that slot is not there to replace (you turned down its club earlier) */
      if(s.out===G.me){ G.gate={k:'swap',s}; save(); scrollTo(0,0); return render(); }
      doSwap(s);
    }
  }
  return origOff();
};

/* ---------- the league meeting screen ---------- */
const css=document.createElement('style'); css.textContent=`
.lgs{max-width:760px;margin:0 auto;padding:18px 14px 40px;display:grid;gap:14px}
.lgs .hero{text-align:left}.lgs .hero small{letter-spacing:.09em;text-transform:uppercase;opacity:.7;font-size:11px}
.lgs .hero h2{margin:4px 0 8px;font-size:26px;text-wrap:balance}
.lgswap{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;text-align:center}
.lgswap>div{display:grid;gap:6px;justify-items:center;min-width:0}
.lgswap img{width:92px;height:92px;object-fit:contain;max-width:100%}
.lgswap b{font-size:15px}.lgswap small{opacity:.7}.lgswap .arr{font-size:28px;opacity:.6}
.lgs ul{margin:6px 0 0;padding-left:18px;display:grid;gap:6px}
.lgs .acts{display:grid;gap:10px;grid-template-columns:1fr 1fr}
.lgs .acts button{padding:14px 12px;text-align:center;line-height:1.3}
.lgs .acts button small{display:block;font-weight:400;opacity:.8;margin-top:3px}
@media(max-width:520px){.lgs .acts{grid-template-columns:1fr}.lgswap img{width:70px;height:70px}}
`; document.head.appendChild(css);
function swapHTML(s){
  const out=s.out, inn=s.in, rk=debutants(s), N=Object.keys(G.teams).length, lo=loyalOn(out);
  const ie=clubEra(inn,s.y)||{nick:DATA.meta[inn].nick,loc:inn.split(' ').slice(0,-1).join(' ')}, inNick=ie.nick, modern=DATA.meta[inn].nick;
  const later=inNick!==modern?` The franchise plays as the ${esc(ie.loc)} ${esc(inNick)} to start with, and becomes the ${esc(modern)} later.`:'';
  return `<div class="lgs"><div class="hero card"><small>League meeting · before the ${s.y} season</small>
    <h2>The ${esc(inNick)} are joining the league</h2>
    <p class="mute">The ${esc(inNick)} are taking a spot in the BWB for ${s.y}, and the league has a seat for them: yours. The owners would like the ${esc(nick(out))} to rebrand.${later}</p></div>
    <div class="card lgswap"><div>${logo(out,'')}<b>${esc(M(out).nick)}</b><small>your club now</small></div><span class="arr">→</span><div><img src="${IMG+(ie.logo||DATA.meta[inn].logo)}" alt=""><b>${esc(inNick)}</b><small>${esc(ie.loc)}</small></div></div>
    <div class="card"><b>If you say yes</b><ul>
      <li>Everyone stays. Your roster, captains, contracts and chemistry carry over. Only the name, colors and logo change.</li>
      ${lo.length?`<li><b>${esc(list(lo))}</b> ${lo.length>1?'are':'is'} loyal to the ${esc(nick(out))} and will be hurt to see the name go. Expect a hit to ${lo.length>1?'their':'his'} morale and trust in you.</li>`:`<li>Nobody on your roster is especially loyal to the ${esc(nick(out))} name, so the locker room should take it in stride.</li>`}</ul>
      <b style="display:block;margin-top:12px">If you say no</b><ul>
      <li>The ${esc(inNick)} never join the league. You stay the ${esc(nick(out))} and the league stays at ${N} teams.${lo.length?` ${esc(list(lo))} will appreciate it.`:''}</li></ul>
      ${rk.length?`<p class="mute" style="margin:12px 0 0">Either way, ${esc(list(rk.slice(0,6)))}${rk.length>6?` and ${rk.length-6} more`:''} ${rk.length===1?'has':'have'} come up through the ${esc(inNick)} and will be in this winter's free agent class.</p>`:''}</div>
    <div class="acts"><button class="pri" data-lg="swapyes">Become the ${esc(inNick)}<small>Rebrand the ${esc(nick(out))}</small></button><button data-lg="swapno">Stay the ${esc(nick(out))}<small>The ${esc(inNick)} do not join</small></button></div></div>`;
}
/* full names ("Brentwood Braves") show as they were in the season being played ("Brentwood Dashers") */
const yr=()=>{ try{ return G?G.year:(+setupEra||0); }catch(e){ return 0; } };
function relabel(root){
  const y=yr(); if(!root||!y||!DATA.eras) return; const map={};
  for(const t in DATA.eras){ const e=clubEra(t,y); if(e&&DATA.meta[t]){ const full=`${e.loc} ${e.nick}`; if(full!==t) map[t]=full; } }
  const keys=Object.keys(map); if(!keys.length) return;
  const re=new RegExp(keys.map(k=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT); const hits=[]; let n;
  while((n=w.nextNode())){ if(n.nodeValue.length>=8&&re.test(n.nodeValue)){ hits.push(n); } re.lastIndex=0; }
  hits.forEach(n=>{ n.nodeValue=n.nodeValue.replace(re,m=>map[m]); });
}
const origRender=render;
render=function(){
  origRender();
  try{ relabel($('#chrome')); relabel($('#app')); }catch(e){ console.error(e); }
  try{ if(G&&G.gate&&!G.showdown&&document.querySelector('#app')&&!document.querySelector('#app .hero .gm')){
    const g=G.gate; if(g.k==='swap') $('#app').innerHTML=swapHTML(g.s); } }catch(e){ console.error(e); }
};
document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-lg]'); if(!b||!G||!G.gate) return;
  const a=b.dataset.lg, g=G.gate;
  if(g.k==='swap'&&(a==='swapyes'||a==='swapno')){
    const s=g.s; G.gate=null;
    if(a==='swapyes') doSwap(s); else { skipSwap(s,'declined'); loyalOn(s.out).forEach(n=>{ try{ bump(n,4); addRel(n,3); }catch(e){} }); G.news.unshift(`${G.year}: you turned down the league's offer. The ${(clubEra(s.in,s.y)||{}).nick||nick(s.in)} never joined, and you stay the ${nick(s.out)}.`); wire(`The ${(clubEra(s.in,s.y)||{}).nick||nick(s.in)} will not join the league.`); }
    save(); return offseason();
  }
});
globalThis.bwbLeague={SWAPS,due,doSwap,renameTeam};
})();
