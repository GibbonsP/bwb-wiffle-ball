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
  { const vy=lg().votedYear!==undefined?lg().votedYear:(lg().voted?2027:0); if(G.year>=2027&&(G.year-2027)%5===0&&vy<G.year&&startVote()) return; }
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

.lgs .acts.one{grid-template-columns:1fr}
.lgpoll{display:grid;gap:8px}
.lgp{display:grid;grid-template-columns:150px 110px 1fr auto;gap:10px;align-items:center;padding:8px 0;border-top:1px solid rgba(255,255,255,.08)}
.lgp:first-child{border-top:0}
.lgp.me{background:rgba(255,255,255,.04);border-radius:8px;padding:8px}
.lgt{display:flex;align-items:center;gap:8px;min-width:0}.lgt img{width:28px;height:28px;object-fit:contain}.lgt b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lgp em{font-style:normal;opacity:.78;font-size:13px;min-width:0}
.lgp button{padding:6px 12px}
.chip{display:inline-block;text-align:center;padding:4px 8px;border-radius:999px;font-size:12px;font-weight:700;background:rgba(255,255,255,.1)}
.chip.y{background:#1f7a3f;color:#fff}.chip.n{background:#9a2a2a;color:#fff}.chip.u{background:#6b6b73;color:#fff}
.lgver{display:grid;gap:8px;margin-top:8px}.lgver button{text-align:left;padding:10px 12px}.lgver button.on{outline:2px solid var(--tm2,#d9a441)}
.lgcands{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.lgc{display:grid;gap:4px;justify-items:center;padding:12px 8px;text-align:center;cursor:pointer}.lgc img{width:64px;height:64px;object-fit:contain}.lgc small{opacity:.7}
.lgc.on{outline:3px solid var(--tm2,#d9a441)}
@media(max-width:620px){.lgp{grid-template-columns:1fr auto;grid-template-areas:'t c' 'e e' 'b b'}.lgp .lgt{grid-area:t}.lgp .chip{grid-area:c}.lgp em{grid-area:e}.lgp button{grid-area:b}}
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
    const g=G.gate; if(g.k==='swap') $('#app').innerHTML=swapHTML(g.s); else if(g.k==='vote') $('#app').innerHTML=voteHTML(); } }catch(e){ console.error(e); }
};
document.addEventListener('click',e=>{
  const vb=e.target.closest&&e.target.closest('[data-lg]'); if(vb&&G&&G.gate&&G.gate.k==='vote'){ const g=G.gate, a=vb.dataset.lg;
    if(a==='lobby'){ const t=vb.dataset.t; if(g.lob<1) return; g.lob--; if(Math.random()<.7){ g.bias[t]=(g.bias[t]||0)+.3; g.note[t]='Fair point. You have my vote.'; } else { g.bias[t]=(g.bias[t]||0)-.08; g.note[t]='I do not like being pressured.'; } save(); return render(); }
    if(a==='ver'){ g.ver=vb.dataset.v; save(); return render(); }
    if(a==='vote') return castVote(vb.dataset.v==='1');
    if(a==='cand'){ const t=vb.dataset.t; g.sel=g.sel||[]; const i=g.sel.indexOf(t); if(i>=0) g.sel.splice(i,1); else if(g.sel.length<2) g.sel.push(t); save(); return render(); }
    if(a==='ballot') return castPick();
    if(a==='next') return goStep(nextVoteStep());
    if(a==='close'){ lg().voted=1; lg().votedYear=G.year; G.gate=null; try{ applyRules(); }catch(e){ console.error(e); } save(); return offseason(); }
    return; }

  const b=e.target.closest&&e.target.closest('[data-lg]'); if(!b||!G||!G.gate) return;
  const a=b.dataset.lg, g=G.gate;
  if(g.k==='swap'&&(a==='swapyes'||a==='swapno')){
    const s=g.s; G.gate=null;
    if(a==='swapyes') doSwap(s); else { skipSwap(s,'declined'); loyalOn(s.out).forEach(n=>{ try{ bump(n,4); addRel(n,3); }catch(e){} }); G.news.unshift(`${G.year}: you turned down the league's offer. The ${(clubEra(s.in,s.y)||{}).nick||nick(s.in)} never joined, and you stay the ${nick(s.out)}.`); wire(`The ${(clubEra(s.in,s.y)||{}).nick||nick(s.in)} will not join the league.`); }
    save(); return offseason();
  }
});

/* ---------- the league rules meeting (after the 2027 postseason, then every fifth season: 2032, 2037...) ---------- */
const defaultRules=()=>({expand:false,newClubs:[],divs:false,games:3,post:4,len:{wc:3,semi:3,fin:3},seed:'fixed',home:null});
const noise=(s,k,amp)=>((hsh(s,k)%1000)/1000-.5)*2*amp;
const pickq=(a,s)=>a[hsh(s,5)%a.length];
const stren=t=>{ const r=G.teams[t].map(ovr).sort((a,b)=>b-a).slice(0,5); return r.reduce((a,b)=>a+b,0)/Math.max(1,r.length); };
const R=()=>lg().rules||{};
const clubsNow=()=>Object.keys(G.teams).length+((R().expand&&!lg().expanded)?2:0);
const LENS={A:{wc:3,semi:3,fin:5},B:{wc:3,semi:5,fin:5},C:{wc:3,semi:5,fin:7},D:{wc:5,semi:7,fin:7}};
const needFor=n=>Math.ceil(n*5/6);
const totalG=k=>(clubsNow()-1)*k;
const VALL={
  games:()=>[['A',`25 games: 5 against every opponent${clubsNow()>6?` (${totalG(5)} with ${clubsNow()} clubs)`:''}`],['B',`40 games: 8 against every opponent${clubsNow()>6?` (${totalG(8)} with ${clubsNow()} clubs)`:''}`]],
  post:()=>[['A','5 clubs qualify: the top three seeds get a bye, 4 plays 5']].concat(clubsNow()>=8?[['B','6 clubs qualify: the top two seeds get a bye, 3 plays 6 and 4 plays 5']]:[]),
  series:()=>[['A','Semifinals best of 3, World Series best of 5'],['B','Semifinals best of 5, World Series best of 5'],['C','Semifinals best of 5, World Series best of 7'],['D','Everything best of 7 (Wild Card best of 5)']],
  home:()=>[['A','The higher seed hosts in every round, World Series included'],['B','The club with the better record against that opponent hosts in every round']],
};
/* only the versions that would change something are offered */
const DEFLEN={wc:3,semi:3,fin:3};
const sameLen=(a,b)=>a&&b&&a.wc===b.wc&&a.semi===b.semi&&a.fin===b.fin;
const VERS={
  games:()=>VALL.games().filter(([k])=>(k==='A'?5:8)>R().games).concat(R().games>3?[['R',`Go back to 3 games against every opponent (${(clubsNow()-1)*3} games)`]]:[]),
  post:()=>VALL.post().filter(([k])=>(k==='A'?5:6)>R().post).concat(R().post>4?[['R','Go back to four clubs in the postseason']]:[]),
  series:()=>VALL.series().filter(([k])=>!sameLen(LENS[k],R().len)).concat(sameLen(R().len,DEFLEN)?[]:[['R','Go back to best of 3 in every round']]),
  home:()=>VALL.home().filter(([k])=>(k==='A'?'seed':'h2h')!==R().home).concat(R().home?[['R','Go back to the original rule: the higher seed hosts until the World Series, then the better head-to-head record']]:[]),
};
const isRep=g=>!!g&&(g.ver==='R'||(g.s==='divs'&&!!R().divs)||(g.s==='seed'&&R().seed==='reseed'));
const REPTITLE={divs:'Go back to one division',games:'Go back to the shorter season',post:'Go back to a four-team postseason',series:'Go back to best-of-three series',seed:'Go back to a fixed bracket',home:'Go back to the original home-field rule'};
const stepTitle=(s,rp)=>rp&&REPTITLE[s]?REPTITLE[s]:STEP_TITLE[s];
const firstVer=s=>{ const a=VERS[s]&&VERS[s](); return a&&a.length?a[0][0]:'A'; };
/* which rules can still be voted on this year */
const ELIG={
  expand:()=>!lg().expanded&&!R().expand&&Object.keys(G.teams).length===6&&candidates().length>=2,
  pick:()=>!!R().expand&&!lg().expanded,
  divs:()=>true,
  games:()=>VERS.games().length>0,
  post:()=>VERS.post().length>0,
  series:()=>VERS.series().length>0,
  seed:()=>R().post>4,
  home:()=>VERS.home().length>0,
};
const ORDER=['expand','pick','divs','games','post','series','seed','home'];
const STEP_TITLE={expand:'Expand to eight teams',pick:'Choose the two new clubs',divs:'Split into two divisions',games:'A longer regular season',post:'Expanded postseason',series:'Postseason series lengths',seed:'Postseason seeding',home:'Home-field advantage'};
const VOTED=['expand','divs','games','post','series','seed','home'];
const QUOTES={
  expand:[['More clubs means more rivals. Let them in.','We have the room. Bring them in.','A bigger league is a healthier league.'],['Two more clubs thins out free agency for everybody.','I like this league the size it is.','We are short on players as it is.'],['I like the idea. I worry about the player pool.','Depends on who comes in.','Ask me again after I see the numbers.']],
  divs:[['Two divisions give everybody something to play for.','A division banner is worth having.','Rivalries need a home. Give them one.'],['One table is honest. Everybody plays everybody.','We do not need another banner to hang.','Nobody asked for this. Why fix it?'],['A banner is nice, but I do not want a weaker schedule.','I could go either way.','Show me how the divisions would split.']],
  games:[['A longer schedule lets the best clubs rise to the top.','I would play more wiffle ball for a full season.','More games, more chances to prove it.'],['Everybody has jobs. Nobody has the time.','More games means more sore arms and more excuses.','The short season is what makes every game count.'],['I want more games, but my roster is thin.','Fine by me if my guys can handle it.','Depends on who is healthy in August.']],
  post:[['More teams in the postseason means more postseason.','Nobody should be done by week five.','The fans would rather watch more games that matter.'],['If everyone makes it, nobody earns it.','Four teams is a postseason. More is a participation trophy.','Win the regular season, then we will talk.'],['It helps the clubs on the bubble. I am not one of them.','I like it, as long as the top seeds get rewarded.','Show me how the bracket works first.']],
  series:[['A longer series means the better club wins.','Best of three is a coin flip with extra steps.','Make them earn it.'],['Nobody wants to play a seven-game series in the cold.','Best of three is what made this league.','Every extra game is another cancelled weeknight.'],['Longer is fairer, but I do not want to lose a whole weekend.','I would take five, not seven.','My pitchers are my concern.']],
  seed:[['Reward the regular season. The best seed should play the worst.','A fixed bracket lets a lucky seed dodge the best team.','Reseed it and make the top seed count.'],['A bracket is a bracket. Everybody knows their path.','Reseeding is a scheduling headache.','Leave the bracket alone.'],['Reseeding is fair, but I like knowing the bracket.','I will go with whatever the majority wants.','Ask me after the standings are final.']],
  home:[['Home field should mean something. Earn it.','Give the better club the last at-bat. Simple.','I like a rule a kid could explain.'],['Our head-to-head record ought to count for something.','Beat them all year, host them in the postseason.','The record against the opponent tells the truth.'],['Both ways make sense to me.','I could see it going either way.','Whatever keeps the arguments short.']],
};
Object.values(QUOTES).forEach(q=>{ q[2].push('I have not made up my mind.','Let me talk it over with my roster.'); q[0].push('You have my vote.'); q[1].push('Not this time.'); });
function leanAdopt(step,t,v){
  const st=standings(), r=st.indexOf(t), N=st.length, size=G.teams[t].length; let p;
  if(step==='expand') p=.62+(r>=N-3?.08:0)-(t===G.champ?.14:0);
  else if(step==='divs') p=.6+(t===G.champ?.1:0)+(r>=N-2?-.04:.04);
  else if(step==='games'){ p=.64+(size>=8?.1:size<=5?-.2:0)+(v==='B'?-.12:0); }
  else if(step==='post'){ p=.5+(r>=4?.34:r===3?.2:0)-(r<=1?.16:0)+(v==='B'?.04:0); }
  else if(step==='series'){ const L={A:1,B:2,C:3,D:4}[v]||1; p=.7+(r<=1?.05*L:r>=4?-.13-.05*L:-.03*L); }
  else if(step==='seed'){ p=.58+(r<=1?.2:r>=4?-.18:0); }
  else { p=v==='A'?.62+(r<=2?.12:-.1):.6+(r>=3?.08:-.04); }
  return p;
}
const activeVer=s=>{ const r=R(); return s==='games'?(r.games>=8?'B':'A'):s==='post'?(r.post>=6?'B':'A'):s==='series'?(Object.keys(LENS).find(k=>sameLen(LENS[k],r.len))||'A'):s==='home'?(r.home==='h2h'?'B':'A'):'A'; };
function leanP(step,t){
  const g=G.gate, v=g.ver||'A', rp=isRep(g);
  let p=rp?1.05-leanAdopt(step,t,activeVer(step)):leanAdopt(step,t,v);
  return clamp(p+noise(t+step+G.year,7,.2)+((g.bias||{})[t]||0),.04,.96);
}
const leanLabel=p=>p>=.74?['Leaning yes','y']:p<=.42?['Leaning no','n']:['Undecided','u'];
const startVote=()=>{ lg().rules=lg().rules||defaultRules(); const live=ORDER.filter(x=>x!=='pick'&&ELIG[x]()); if(!live.length){ lg().votedYear=G.year; return false; }
  G.gate={k:'vote',s:live[0],lob:2,ver:firstVer(live[0]),bias:{},note:{},sel:[],n:1,tot:live.length,log:[]}; save(); scrollTo(0,0); render(); return true; };
const nextVoteStep=()=>{ const i=ORDER.indexOf(G.gate.s); for(let j=i+1;j<ORDER.length;j++) if(ELIG[ORDER[j]]()) return ORDER[j]; return 'final'; };
function goStep(s){ const g=G.gate, n=(g.n||1)+((s==='pick'||s==='final')?0:1); G.gate={k:'vote',s,lob:g.lob,ver:firstVer(s),bias:g.bias||{},note:{},sel:[],n,tot:Math.max(g.tot||n,n),log:g.log||[]}; if(s==='pick') G.gate.cands=candidates(); save(); scrollTo(0,0); render(); }
const candidates=()=>Object.keys(DATA.meta).filter(t=>!G.teams[t]&&DATA.eras&&DATA.eras[t]);
const titlesOf=t=>(DATA.champs||[]).filter(c=>c.full===t||c.tm===t).length;
const activeOf=t=>{ if(DATA.meta[t].nw) return [2020,2028]; const e=DATA.eras[t]; return [Math.min(...e.map(x=>x.from)),Math.max(...e.map(x=>x.to))]; };
const candBlurb=t=>{ if(DATA.meta[t].nw) return 'New franchise'; const [a,b]=activeOf(t), n=titlesOf(t); return `${a===b?a:a+'–'+b} · ${n?n+(n>1?' titles':' title'):'no titles'}`; };
/* which clubs would sit in each division: today's alignment, and new clubs go where their town is, or to the smaller side */
function divPlan(){ const all=[...new Set(Object.keys(G.teams).concat(R().newClubs||[]))], d={}; const cnt=[0,0];
  all.forEach(t=>{ const x=(G.teams[t]?divOf(t):null); if(x!==null&&x!==undefined&&(DATA.div&&DATA.div[t]!==undefined||lg().div&&lg().div[t]!==undefined)){ d[t]=x; cnt[x]++; } });
  all.filter(t=>d[t]===undefined).forEach(t=>{ const loc=t.split(' ')[0]; let x=loc==='Brookside'?0:loc==='Brentwood'?1:(cnt[0]<=cnt[1]?0:1); if(cnt[x]>=all.length/2) x=1-x; d[t]=x; cnt[x]++; }); return d; }
const divNames=()=>['Brookside','Brentwood'];
function ruleInfo(step){
  const r=R(), st=standings(), me=st.indexOf(G.me)+1, N=clubsNow(), v=G.gate.ver||'A';
  if(step==='expand') return {text:`Add two clubs for ${G.year+1}, taking the league from ${Object.keys(G.teams).length} teams to ${Object.keys(G.teams).length+2}. The new clubs come from the league's former franchises, picked in a second vote. They stock their rosters from free agency.`,
    pts:[`Every club plays every other club the same number of times, so the season gets one series longer per new club: ${Object.keys(G.teams).length+1} series instead of ${Object.keys(G.teams).length-1}.`,`The new clubs sign from the same free agent pool you do, so the market gets thinner.`,`Eight clubs does not split into divisions on its own. That is a separate vote.`]};
  if(step==='divs'){ const p=divPlan(), side=x=>Object.keys(p).filter(t=>p[t]===x).map(t=>DATA.meta[t]?DATA.meta[t].nick:t);
    return {text:`Split the league into the Brookside Division and the Brentwood Division instead of one table.`,pts:[`Brookside: ${side(0).join(', ')}.`,`Brentwood: ${side(1).join(', ')}.`,`Everyone still plays everyone the same number of times. A division title is a banner and a morale boost for the whole clubhouse.`]}; }
  if(step==='games'){ const k=v==='B'?8:5; return {text:`Lengthen the regular season. Every club plays every other club the same number of times, in longer series.`,pts:[`${k} games against each opponent, ${totalG(k)} games with ${N} clubs. Today it is ${R().games} against each, ${(Object.keys(G.teams).length-1)*R().games} games with ${Object.keys(G.teams).length} clubs.`,`Deep rosters matter more over a long season. Thin clubs get worn down.`,`The trade deadline and the All-Star break move with the calendar.`]}; }
  if(step==='post'){ const n=N>=8?(v==='B'?6:5):5; return {text:`${n} of ${N} clubs make the postseason, up from ${R().post===4?'four':R().post}. ${n===6?'The top two seeds get a bye. Seeds 3 to 6 play a Wild Card round first.':'The top three seeds get a bye. Seeds 4 and 5 play a Wild Card round first.'}`,
    pts:[me<=4?`You finished ${ordinal(me)}, so you are in under either format.`:me<=n?`You finished ${ordinal(me)}. Under this format you would have been in.`:`You finished ${ordinal(me)}. You would still have missed out.`,`A bye lets a top seed skip a round of best-of-three risk.`]}; }
  if(step==='series') return {text:`Lengthen the postseason. Choose the version you want to put to the league.`,pts:[`Longer series favor the deeper roster. The better club wins more often, and a hot pitcher matters less.`,`The Wild Card round, if there is one, stays best of three.`]};
  if(step==='seed') return {text:`After the Wild Card round, the best surviving seed plays the worst, instead of a fixed bracket.`,pts:[`A fixed bracket has seed 1 playing the winner of 4 versus 5 no matter who wins. Reseeding rewards the top seeds and punishes a run from the bottom.`]};
  return {text:`Decide who hosts the first, second and last games of a series. Choose the version you want to put to the league.`,pts:[R().home==='seed'?`Today the higher seed hosts in every round.`:R().home==='h2h'?`Today the club with the better head-to-head record hosts in every round.`:`Today the higher seed hosts until the World Series, where the club with the better head-to-head record does.`,`Ties go to the higher seed.`]};
}
function repInfo(step){
  const r=R(), y=G.year+1;
  if(step==='divs') return {text:'Scrap the Brookside and Brentwood Divisions and go back to one standings table.',pts:[`From ${y} everyone is in one table again and there are no division titles.`,'The schedule does not change. Everyone still plays everyone the same number of times.']};
  if(step==='games') return {text:`Shorten the regular season back to 3 games against every opponent. Today it is ${r.games}.`,pts:[`${(clubsNow()-1)*3} games with ${clubsNow()} clubs instead of ${(clubsNow()-1)*r.games}.`,'Thin rosters get a break. Deep rosters lose some of their edge.']};
  if(step==='post') return {text:`Cut the postseason back to four clubs. Today ${r.post} clubs qualify.`,pts:['The Wild Card round goes away and the top seeds lose their byes.','Clubs on the bubble lose their way in.']};
  if(step==='series') return {text:'Go back to best of 3 in every round.',pts:['Shorter series mean more upsets and fewer cancelled weeknights.']};
  if(step==='seed') return {text:'Go back to a fixed bracket instead of reseeding after every round.',pts:['Seed 1 plays the winner of 4 versus 5 no matter who wins.']};
  return {text:'Go back to the original rule: the higher seed hosts until the World Series, where the better head-to-head record hosts.',pts:['It is the rule the league used before the vote.']};
}
function ballotHTML(){
  const g=G.gate, s=g.s, rp=isRep(g), info=rp?repInfo(s):ruleInfo(s), N=Object.keys(G.teams).length, need=needFor(N), ais=Object.keys(G.teams).filter(t=>t!==G.me);
  const vs=VERS[s]&&VERS[s](); const idx=g.n||1, tot=Math.max(g.tot||idx,idx);
  const usedQ={}; const poll=ais.map(t=>{ const p=leanP(s,t), [lab,c]=leanLabel(p), pi=lab==='Leaning yes'?0:lab==='Leaning no'?1:2, pool=QUOTES[s][rp&&pi<2?1-pi:pi]; let k=hsh(t+s,5)%pool.length; const u=usedQ[pi]=usedQ[pi]||[]; for(let i=0;i<pool.length&&u.includes(k);i++) k=(k+1)%pool.length; u.push(k); const q=g.note[t]||pool[k];
    return `<div class="lgp"><span class="lgt">${logo(t,'')}<b>${esc(nick(t))}</b></span><span class="chip ${c}">${lab}</span><em>“${esc(q)}”</em><button data-lg="lobby" data-t="${esc(t)}" ${g.lob<1?'disabled':''}>Lobby</button></div>`; }).join('');
  return `<div class="lgs"><div class="hero card"><small>League meeting · ${G.year} · Vote ${idx} of ${tot}</small><h2>${esc(stepTitle(s,rp))}</h2><p class="mute">${esc(info.text)}</p></div>
    ${vs?`<div class="card"><b>The version you are proposing</b><div class="seg lgver">${vs.map(([k,l])=>`<button data-lg="ver" data-v="${k}" class="${(g.ver||'A')===k?'on':''}">${esc(l)}</button>`).join('')}</div></div>`:''}
    <div class="card">${g.s==='divs'?`<div class="lgswap" style="margin-bottom:10px"><div>${dvLogo('Brookside','lg')}<b>Brookside</b></div><span class="arr">·</span><div>${dvLogo('Brentwood','lg')}<b>Brentwood</b></div></div>`:''}<b>What it means</b><ul>${info.pts.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><p class="mute" style="margin:10px 0 0">A rule needs <b>${need} of ${N}</b> votes to pass. Your vote counts as one.</p></div>
    <div class="card"><b>Where the other owners stand</b><p class="mute" style="margin:2px 0 8px">Not every owner will agree with you. You have <b>${g.lob}</b> ${g.lob===1?'chance':'chances'} left to lobby one before the vote. It usually helps, but it is no guarantee.</p><div class="lgpoll">${poll}</div></div>
    <div class="acts"><button class="pri" data-lg="vote" data-v="1">Vote yes</button><button data-lg="vote" data-v="0">Vote no</button></div></div>`;
}
const verLabel=(s,v)=>((VALL[s]&&VALL[s]()||[]).find(x=>x[0]===v)||[])[1]||'';
function effectText(s,v,rp){
  const r=R(), y=G.year+1;
  if(rp) return {divs:`The league goes back to one table from ${y}.`,games:`From ${y}: back to 3 games against every opponent.`,post:`From ${y}, four clubs make the postseason.`,series:`From ${y}: every round is best of 3.`,seed:`From ${y} the bracket is fixed again.`,home:`From ${y}: the higher seed hosts until the World Series.`}[s];
  return {expand:`Two clubs will join for ${y}. Next, the owners choose which.`,divs:`The Brookside and Brentwood Divisions start in ${y}.`,games:`From ${y}: ${verLabel('games',v).toLowerCase()}.`,post:`From ${y}, ${r.post} clubs make the postseason.`,series:`From ${y}: ${verLabel('series',v).toLowerCase()}.`,seed:`From ${y} the bracket is reseeded after every round.`,home:`From ${y}: ${verLabel('home',v).toLowerCase()}.`}[s];
}
function resultHTML(){
  const g=G.gate, r=g.res, ais=Object.keys(r.votes);
  const rows=[`<div class="lgp me"><span class="lgt">${logo(G.me,'')}<b>${esc(nick(G.me))}</b> <small>(you)</small></span><span class="chip ${r.mine?'y':'n'}">${r.mine?'Yes':'No'}</span><em></em></div>`].concat(ais.map(t=>`<div class="lgp"><span class="lgt">${logo(t,'')}<b>${esc(nick(t))}</b></span><span class="chip ${r.votes[t]?'y':'n'}">${r.votes[t]?'Yes':'No'}</span><em>“${esc(pickq(QUOTES[g.s][(r.votes[t]?0:1)^(r.rep?1:0)],t+g.s+'r'))}”</em></div>`)).join('');
  return `<div class="lgs"><div class="hero card"><small>League meeting · ${G.year}</small><h2>${esc(stepTitle(g.s,r.rep))}: ${r.pass?'passed':'failed'}</h2><p class="mute"><b>${r.yes} yes, ${r.total-r.yes} no.</b> ${r.pass?esc(effectText(g.s,g.ver||'A',r.rep)):`It needed ${r.need}. Nothing changes.`}</p></div>
    <div class="card"><div class="lgpoll">${rows}</div></div><div class="acts one"><button class="pri" data-lg="next">Continue</button></div></div>`;
}
function pickHTML(){
  const g=G.gate, sel=g.sel||[];
  return `<div class="lgs"><div class="hero card"><small>League meeting · ${G.year}</small><h2>${STEP_TITLE.pick}</h2><p class="mute">Each club approves two of the league's former franchises. The two with the most approvals join in ${G.year+1}. Choose yours.</p></div>
    <div class="lgcands">${g.cands.map(t=>`<button class="card lgc ${sel.includes(t)?'on':''}" data-lg="cand" data-t="${esc(t)}"><img src="${IMG+DATA.meta[t].logo}" alt=""><b>${esc(DATA.meta[t].nick)}</b><small>${esc(t.split(' ').slice(0,-1).join(' '))}</small><small>${esc(candBlurb(t))}</small></button>`).join('')}</div>
    <div class="acts one"><button class="pri" data-lg="ballot" ${sel.length===2?'':'disabled'}>${sel.length===2?'Cast your approvals':'Pick '+(2-sel.length)+' more'}</button></div></div>`;
}
function pickResultHTML(){
  const g=G.gate, r=g.res, rows=r.tally.map(([t,n],i)=>`<div class="lgp ${i<2?'in':''}"><span class="lgt"><img class="logo" src="${IMG+DATA.meta[t].logo}" alt=""><b>${esc(DATA.meta[t].nick)}</b></span><span class="chip ${i<2?'y':'u'}">${n} approval${n===1?'':'s'}</span><em>${i<2?'Joins the league':''}</em></div>`).join('');
  return `<div class="lgs"><div class="hero card"><small>League meeting · ${G.year}</small><h2>The ${esc(DATA.meta[r.tally[0][0]].nick)} and ${esc(DATA.meta[r.tally[1][0]].nick)} are in</h2><p class="mute">The new clubs start in ${G.year+1} and stock their rosters from free agency.</p></div><div class="card"><div class="lgpoll">${rows}</div></div><div class="acts one"><button class="pri" data-lg="next">Continue</button></div></div>`;
}
function finalHTML(){
  const items=G.gate.log||[];
  return `<div class="lgs"><div class="hero card"><small>League meeting · ${G.year}</small><h2>${items.length?'New rules for '+(G.year+1):'No changes for '+(G.year+1)}</h2><p class="mute">${items.length?'These take effect when the next season opens.':'The owners could not agree on anything. The league plays on as it is.'}</p></div>
    ${items.length?`<div class="card"><ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}<div class="acts one"><button class="pri" data-lg="close">Close the meeting, start the offseason</button></div></div>`;
}
const voteHTML=()=>{ const g=G.gate; return g.s==='final'?finalHTML():g.s==='pick'?(g.res?pickResultHTML():pickHTML()):(g.res?resultHTML():ballotHTML()); };
function castVote(yes){
  const g=G.gate, s=g.s, v=g.ver||'A', rp=isRep(g), ais=Object.keys(G.teams).filter(t=>t!==G.me), votes={}; ais.forEach(t=>votes[t]=rnd()<leanP(s,t));
  const total=ais.length+1, need=needFor(total), n=ais.filter(t=>votes[t]).length+(yes?1:0), pass=n>=need, r=R();
  g.res={votes,mine:yes,yes:n,total,need,pass,rep:rp};
  if(pass){
    if(s==='expand') r.expand=true;
    if(s==='divs'){ r.divs=!rp; if(rp) lg().divSet=0; }
    if(s==='games') r.games=v==='R'?3:v==='B'?8:5;
    if(s==='post'){ if(v==='R') r.seed='fixed'; } if(s==='post') r.post=v==='R'?4:(clubsNow()>=8&&v==='B'?6:5);
    if(s==='series') r.len=v==='R'?{...DEFLEN}:{...LENS[v]};
    if(s==='seed') r.seed=rp?'fixed':'reseed';
    if(s==='home') r.home=v==='R'?null:v==='B'?'h2h':'seed';
    (g.log=g.log||[]).push(effectText(s,v,rp));
  }
  const txt=`League meeting: ${stepTitle(s,rp).toLowerCase()} ${pass?'passed':'failed'}, ${n} to ${total-n}.`; G.news.unshift(`${G.year}: ${txt}`); wire(txt); save(); render();
}
function castPick(){
  const g=G.gate, ais=Object.keys(G.teams).filter(t=>t!==G.me), tally={}; g.cands.forEach(t=>tally[t]=0);
  g.sel.forEach(t=>tally[t]++);
  ais.forEach(t=>{ const sc=g.cands.map(c=>[c,titlesOf(c)*1.6+(activeOf(c)[1]-activeOf(c)[0])*.3+noise(t+c,11,1.6)]).sort((a,b)=>b[1]-a[1]); sc.slice(0,2).forEach(([c])=>tally[c]++); });
  const list=Object.entries(tally).sort((a,b)=>b[1]-a[1]||titlesOf(b[0])-titlesOf(a[0])||hsh(a[0],1)-hsh(b[0],1));
  g.res={tally:list}; R().newClubs=[list[0][0],list[1][0]]; (g.log=g.log||[]).push(`The ${DATA.meta[list[0][0]].nick} and ${DATA.meta[list[1][0]].nick} join the league for ${G.year+1}.`);
  const txt=`League meeting: the ${DATA.meta[list[0][0]].nick} and ${DATA.meta[list[1][0]].nick} were chosen to join the league in ${G.year+1}.`; G.news.unshift(`${G.year}: ${txt}`); wire(txt); save(); render();
}
/* league news goes to the front of the alert queue, so a busy offseason cannot push it out */
const announceFirst=(title,text,to)=>{ G.ann=[{title,text,to,keep:1},...(G.ann||[])]; while(G.ann.length>8){ const i=G.ann.findIndex(a=>!a.keep); G.ann.splice(i<0?G.ann.length-1:i,1); } };
/* opening day of the first season with the new clubs */
const origStart=startSeason;
startSeason=function(...a){ const r=origStart.apply(this,a);
  try{ const e=lg().expYear; if(e&&e===G.year&&!lg().expOpen&&(R().newClubs||[]).every(t=>G.teams[t])){ lg().expOpen=1; const txt=`Opening day: the ${R().newClubs.map(t=>nick(t)).join(' and ')} play their first season in the BWB, joining the ${Object.keys(G.teams).length-R().newClubs.length} existing clubs.`; G.news.unshift(`${G.year}: ${txt}`); wire(txt); announceFirst('New clubs',txt,'standings'); save(); } }catch(err){ console.error(err); }
  return r; };
/* ---- what the passed rules do when the meeting closes ---- */
function applyRules(){
  const r=R();
  if(r.expand&&r.newClubs.length&&!lg().expanded){ lg().expanded=1; if(lg().divSet) lg().divNeed=1;
    r.newClubs.forEach(t=>{ G.teams[t]=[]; G.cfg[t]={lineup:[],rot:[],of:[],...histStyle(t)}; G.rec&&(G.rec[t]={w:0,l:0,rf:0,ra:0}); G.sal&&0; });
    for(let k=0;k<6;k++) for(const t of r.newClubs){ const n=bestFree(t); if(n) take(t,n); }
    const txt=`The ${r.newClubs.map(t=>nick(t)).join(' and ')} join the league for ${G.year+1}, stocked from free agency.`; G.news.unshift(`${G.year}: ${txt}`); wire(txt); lg().expYear=G.year+1; announceFirst('Expansion',txt,'teams'); }
  if(r.divs&&(!lg().divSet||lg().divNeed)){ lg().divSet=1; lg().divNeed=0; lg().div=divPlan(); }
}
/* division winners at the end of the regular season, and the standings line */
globalThis.bwbDivTitles=()=>{ if(!R().divs) return; const st=standings(), won=[0,1].map(d=>st.find(t=>divOf(t)===d)).filter(Boolean);
  (lg().dw=lg().dw||{})[G.year]=won; won.forEach(t=>{ G.teams[t].forEach(n=>{ try{ bump(n,5); }catch(e){} }); wire(`The ${nick(t)} won the ${divName(t)} Division.`); if(t===G.me){ G.news.unshift(`${G.year}: you won the ${divName(t)} Division.`); try{ announce('Division champions',`The ${nick(t)} won the ${divName(t)} Division.`,'standings'); }catch(e){} } }); };
globalThis.bwbDivLine=()=>{ if(!R().divs) return ''; const st=standings(); return `<p class="mute legend">Division leaders: ${[0,1].map(d=>{ const t=st.find(x=>divOf(x)===d); return t?`${dvLogo(divNames()[d])}<b>${esc(divNames()[d])}</b> ${esc(nick(t))}`:''; }).filter(Boolean).join(' · ')}</p>`; };
globalThis.bwbLeague={SWAPS,due,doSwap,renameTeam,leanP};
})();
