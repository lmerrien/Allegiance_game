// Charge le moteur du Sandbox 2 (vendor/sandbox2.html) tel quel dans un contexte vm isolé, avec un faux DOM.
// On adapte son texte à la volée (taille du plateau, 52 clés, hooks). Les règles propres à Allégeance ajoutées au moteur (empilement de fin de tour, positions de départ du tour) vivent dans vendor/sandbox2.html.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { D } = require('./world');
const NAMES = require('./names'), CONTRACTS = require('./contracts');

function stub(over) {
  const store = {}, f = function () { return stub(); };
  return new Proxy(f, {
    get(_, k) { if (over && k in over) return over[k]; if (k === Symbol.toPrimitive) return () => 0; if (k in store) return store[k];
      if (k === 'children' || k === 'length' || k === 'childNodes') return []; if (k === 'then') return undefined; if (k === 'data') return new Uint8ClampedArray(4); return stub(); },
    set(_, k, v) { store[k] = v; return true; }, apply() { return stub(); },
  });
}
const ctx2d = () => stub({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), measureText: () => ({ width: 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) });
const el = () => stub({ getContext: () => ctx2d(), clientWidth: 1000, clientHeight: 800, parentElement: stub({ clientWidth: 1000, clientHeight: 800 }), style: stub(), classList: stub(), appendChild() {}, addEventListener() {} });

function adaptSource(html, { keys, BW, BH }) {
  html = html.replace(/\r\n/g, '\n'); // checkout Windows (CRLF): les motifs ci-dessous supposent des fins de ligne LF
  let src = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const rep = (a, b) => { if (!src.includes(a)) throw new Error('motif introuvable dans le moteur: ' + a.slice(0, 50)); src = src.replace(a, () => b); };
  rep('var W=53*D, H=50*D;', `var W=${BW}*D, H=${BH}*D;`);
  if (!/var PLAYERS=\[[\s\S]*?\n\];/.test(src)) throw new Error('liste PLAYERS introuvable dans le moteur');
  src = src.replace(/var PLAYERS=\[[\s\S]*?\n\];/, 'var PLAYERS=' + JSON.stringify(keys.split('').map(k => ({ key: k, name: k, cssVar: '--p' + k }))) + ';');
  rep("KEYS='ABCDEF'", "KEYS='" + keys + "'");
  rep('/^[A-L](\\d+)$/', '/^[A-Za-z](\\d+)$/');
  if (!/var PLACE_NAMES=\[[^\]]*\];/.test(src)) throw new Error('liste PLACE_NAMES introuvable dans le moteur');
  src = src.replace(/var PLACE_NAMES=\[[^\]]*\];/, () => 'var PLACE_NAMES=' + JSON.stringify(NAMES.ALL) + ';');   // new buildings take medieval region names (lib/names.js)
  const before = src.length;
  src = src.replace(/var INIT=\{[\s\S]*?\};\nvar MAP=.*\n/, 'var INIT=__INIT;\nvar MAP={coast:[],waves:[],ripples:[],deco:[]};\n');
  if (src.length === before || !src.includes('var INIT=__INIT;')) throw new Error('remplacement de INIT échoué dans le moteur');
  // Fast turns (server only, `fast: true`): the whole-map passes that tidy the land are skipped when the land is exactly what they left
  // last time (a fixed point: they would change nothing). They cost about 75 % of a turn; see FIX below and lib/router.js (state.fix).
  rep('function absorb(log){\n  for(var it=0; it<30; it++){', 'function absorbFull(log){\n  ABS_CONV=false;\n  for(var it=0; it<30; it++){');
  rep('    if(!changed) break;\n  }\n}\n\nfunction captureBuildings', '    if(!changed){ ABS_CONV=true; break; }\n  }\n}\n\nfunction captureBuildings');
  rep('function draw(){\n  if(ctxMenu) placeMenu();', 'function draw(){\n  if(__FAST){ if(terrDirty) renderTerr(); return; }   // no screen on the server: the painting (borders, names, overlay) was ~2.5 s at boot and again each turn\n  if(ctxMenu) placeMenu();');
  rep('function renderTerr(){\n  computeParts();', 'function renderTerr(){\n  computeParts(); if(__FAST){ terrDirty=false; return; }   // no screen on the server: only the logic, not the painting');
  rep('function absorbSlivers(){', 'function absorbSliversFull(){ SLV_CONV=false;');
  rep('    if(doomed<0) break;', '    if(doomed<0){ SLV_CONV=true; break; }');
  rep('function buildWall(){\n  var INF=1e9;', 'function buildWallFull(){\n  var INF=1e9;');
  src = src.replace(/\}\)\(\);\s*$/, `
var FAST=__FAST, FIX={}, ABS_CONV=false, SLV_CONV=false;
function hashArr(a){     // four bytes at a time (the land is 5.8 M cells)
  var im=Math.imul, n=a.byteLength>>2, w=new Int32Array(a.buffer,a.byteOffset,n), h=2166136261|0, i;
  for(i=0;i<n;i++) h=im(h^w[i],16777619);
  if(a.byteLength&3){ var u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength); for(i=n*4;i<u.length;i++) h=im(h^u[i],16777619); }
  return h>>>0; }
function hashStr(s){ var h=2166136261|0; for(var i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619); return h>>>0; }
// everything absorb() reads besides land and prov: the buildings (owner, kind, place) and the provinces (owner, building, name)
function landKey(){ return hashArr(land)+':'+hashArr(prov)+':'+hashStr(JSON.stringify(structures.map(function(b){ return [b.id,b.owner,b.kind,b.x,b.y]; }))+JSON.stringify(LED.provinces)); }
function hasMarch(){ for(var c=0;c<NCELL;c++) if(land[c]>0 && prov[c]===0) return true; return false; }   // a march is held by armies: then the result depends on where they stand
// absorbFull() scans the whole map once per province and once per part, ~13 s when land changes hands. Same steps, same order, same result, but
// the parts are labelled in one pass and only the few that need work go through the engine's own functions (scripts/test-absorb.js compares both).
function partsOf(val){                          // connected parts of equal val>=0: lab (part of each cell, -1 = none), and each part's value and box, in order of first cell
  var lab=new Int32Array(NCELL).fill(-1), v=[], box=[], st=new Int32Array(NCELL), sp;
  for(var i=0;i<NCELL;i++){
    if(val[i]<0||lab[i]>=0) continue;
    var id=v.length, w=val[i], x0=GW,x1=0,y0=GH,y1=0; lab[i]=id; st[0]=i; sp=1;
    while(sp){ var c=st[--sp], x=c%GW, y=(c-x)/GW; if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
      if(x>0&&lab[c-1]<0&&val[c-1]===w){ lab[c-1]=id; st[sp++]=c-1; } if(x<GW-1&&lab[c+1]<0&&val[c+1]===w){ lab[c+1]=id; st[sp++]=c+1; }
      if(y>0&&lab[c-GW]<0&&val[c-GW]===w){ lab[c-GW]=id; st[sp++]=c-GW; } if(y<GH-1&&lab[c+GW]<0&&val[c+GW]===w){ lab[c+GW]=id; st[sp++]=c+GW; } }
    v.push(w); box.push([x0,y0,x1,y1]);
  }
  return {lab:lab, v:v, box:box};
}
function roomy(P,id){                           // does a 9 x 9 square fit in the part? then its inscribed radius is over 4 cells (the test below asks for 4)
  var b=P.box[id], lab=P.lab;
  for(var y=b[1]+4;y<=b[3]-4;y+=2) for(var x=b[0]+4;x<=b[2]-4;x+=2){
    if(lab[y*GW+x]!==id) continue; var ok=true;
    for(var j=-4;j<=4&&ok;j++) for(var i=-4;i<=4;i++) if(lab[(y+j)*GW+x+i]!==id){ ok=false; break; }
    if(ok) return true;
  }
  return false;
}
function partMask(P,id){ var m=new Uint8Array(NCELL), b=P.box[id]; for(var y=b[1];y<=b[3];y++) for(var x=b[0],c=y*GW+x;x<=b[2];x++,c++) if(P.lab[c]===id) m[c]=1; return m; }
function absorbQuick(log){
  ABS_CONV=false;
  for(var it=0; it<30; it++){
    var changed=false, c, val=new Int32Array(NCELL);
    for(c=0;c<NCELL;c++) val[c]=prov[c]>0?prov[c]:-1;
    var P=partsOf(val), of={}; P.v.forEach(function(pid,id){ (of[pid]=of[pid]||[]).push(id); });
    Object.keys(LED.provinces).forEach(function(pidS){
      var ids=of[pidS]; if(!ids) return; var p=LED.provinces[pidS], b=bldById(p.building), ix=cellIx(b.x/D,b.y/D);
      ids.forEach(function(id){
        if(P.lab[ix]===id) return; var part=partMask(P,id), n=0;
        for(var q=0;q<NCELL;q++) if(part[q]){ prov[q]=0; n++; }
        changed=true; log.push('ground cut off from '+p.name+' ('+(n/64).toFixed(0)+' d²) becomes a march of '+p.owner);
      });
    });
    var vs={}; for(c=0;c<NCELL;c++) if(land[c]>0 && prov[c]===0) vs[land[c]]=1;
    Object.keys(vs).map(Number).sort(function(a,b){return a-b;}).forEach(function(v){
      var k=idxCol(v); for(var i=0;i<NCELL;i++) val[i]=(land[i]===v&&prov[i]===0)?1:-1;
      var M=partsOf(val);
      M.v.forEach(function(_,id){
        var part=partMask(M,id), dil=dilate(part,1), cnt={}, any=false;
        for(var q=0;q<NCELL;q++) if(dil[q] && !part[q] && land[q]===v && prov[q]>0){ cnt[prov[q]]=(cnt[prov[q]]||0)+1; any=true; }
        if(any){
          var pid=argmaxKey(cnt); for(var q3=0;q3<NCELL;q3++) if(part[q3]) prov[q3]=pid;
          changed=true; log.push(k+'’s march ('+(countOf(part)/64).toFixed(0)+' d²) joins '+LED.provinces[pid].name);
        } else if(!groundedPart(part,k)){ if(givePart(part,log,k+'’s unheld march')) changed=true; }
      });
    });
    for(c=0;c<NCELL;c++) val[c]= land[c]>0 ? (prov[c]>0 ? 1000+prov[c] : 2000+land[c]) : land[c];
    var K=partsOf(val), order=K.v.map(function(v,id){ return id; }).sort(function(a,b){ return K.v[a]-K.v[b]||a-b; });
    order.forEach(function(id){ if(roomy(K,id)) return; var part=partMask(K,id); if(maxInscribedSq(part) < 16){ if(givePart(part,log,null)) changed=true; } });
    if(!changed){ ABS_CONV=true; break; }
  }
}
function absorb(log){
  if(!FAST){ absorbFull(log); return; }
  if(FIX.a===landKey()) return;
  if(__SLOWABS) absorbFull(log); else absorbQuick(log);
  FIX.a = (ABS_CONV && !hasMarch()) ? landKey() : null;
}
function absorbSlivers(){
  if(!FAST){ absorbSliversFull(); return; }
  if(FIX.s===hashArr(land)){ computeParts(); return; }
  absorbSliversFull();
  FIX.s = SLV_CONV ? hashArr(land) : null;
}
function seaKey(){ var im=Math.imul, h=2166136261|0; for(var i=0;i<land.length;i++) h=im(h^(land[i]<0?1:0),16777619); return h>>>0; }
function buildWall(){                           // the wall only depends on where the sea is: built once per process, or read from data/wall.gz (tools/bake_wall.js)
  if(!FAST || !__WALLC){ buildWallFull(); return; }
  var h=seaKey();
  if(__WALLC.d && __WALLC.k===h){ wallD=__WALLC.d; return; }
  if(__WALLC.disk && __WALLC.disk.k===h){ wallD=__WALLC.d=__WALLC.disk.d; __WALLC.k=h; return; }
  buildWallFull(); __WALLC.d=wallD; __WALLC.k=h;
}
renderTerr=function(){ computeParts(); terrDirty=false; };   // no screen on the server: keep the logic, skip the painting (~2 s per claim order)
function autoShape(at){ return {kind:'auto', at:Array.isArray(at) ? [+at[0]*D, +at[1]*D] : null}; }   // at (in d): picks the ground when the army straddles several
// Agreed payments (lib/agreements.js): LED.deals = [{id, from, to, amount}] is set by the server before the turn. They are settled at the close,
// after income and before upkeep. A payer who cannot cover payment plus upkeep disbands armies first (newest batch first, as for upkeep); if even that
// is not enough, he pays what is left above his fixed upkeep. The payee gets what was actually paid. LED.paid keeps the outcome for the server.
function payAgreements(log){
  var deals=LED.deals||[]; LED.paid=[];
  if(!deals.length) return;
  var n=discs.length, credit={};
  KEYS.split('').forEach(function(k){
    var mine=deals.filter(function(d){ return d.from===k && d.amount>0 && LED.players[d.to]; }); if(!mine.length) return;
    var due=0; mine.forEach(function(d){ due+=d.amount; });
    var own=discs.filter(function(a){ return a.alive && a.owner===k; });
    var fixed=0; structures.forEach(function(b){ if(b.owner===k) fixed+=UPKEEP_B[b.kind]||0; });
    var P=LED.players[k];
    while(own.length && P.treasury < due+fixed+armyUpkeep(own.length)){
      var last=0; own.forEach(function(a){ if((a.acq||0)>last) last=a.acq||0; });
      var batch=own.filter(function(a){ return (a.acq||0)===last; });
      own=own.filter(function(a){ return (a.acq||0)!==last; });
      batch.forEach(function(gone){
        gone.alive=false; gone.goto=null; gone.ord=0;
        claims=claims.filter(function(cl){ return cl.armyId!==gone.id; }); delete LED.claim_prov[gone.name]; builds=builds.filter(function(b){ return b.armyId!==gone.id; });
      });
      log.push(k+' cannot pay: '+batch.map(function(a){ return a.name; }).join(', ')+' disbanded'+(batch.length>1?' together (acquired in the same turn)':''));
    }
    var pay=Math.min(due, Math.max(0, P.treasury-fixed-armyUpkeep(own.length)));
    P.treasury=round1(P.treasury-pay);
    mine.forEach(function(d){ var got=due>0?round1(pay*d.amount/due):0; credit[d.to]=(credit[d.to]||0)+got; LED.paid.push({id:d.id, from:k, to:d.to, due:d.amount, paid:got}); });
  });
  Object.keys(credit).forEach(function(k){ LED.players[k].treasury=round1(LED.players[k].treasury+credit[k]); });
  discs=discs.filter(function(a){ return a.alive; });
  if(discs.length!==n) snapshot();
}
var payUpkeepBase=payUpkeep;
payUpkeep=function(log){ payTribute(log); payAgreements(log); LED.paid=TRIB.concat(LED.paid||[]); payUpkeepBase(log); };
${CONTRACTS.SRC}
window.__E={
  wall:function(){ if(!wallD) buildWallFull(); return {k:seaKey(), d:wallD}; },
  fix:function(){ return JSON.parse(JSON.stringify(FIX)); }, setFix:function(f){ FIX=f||{}; }, prime:function(){ absorb([]); absorbSlivers(); return JSON.parse(JSON.stringify(FIX)); },
  load:function(s){ loadGame(s); },
  dump:function(){ return dumpGame(); },
  turn:function(){ runTurn(); var g=0, dt; while(playing && g++<4000){ dt=1/110; if(t+dt>=1) dt=1-t; lastClusters=simulate(dt); t+=dt; if(t>=0.9999){ endTurn(); break; } } return turnNo; },
  apply:function(seat,o){
    function army(n){ var d=armyByName(n); if(!d) return [null,'no such army '+n]; if(ctCommander(d)!==seat) return [null,d.levy?'levied by another lord':'not your army']; return [d,null]; }
    var r,d;
    switch(o.op){
      case 'move': r=army(o.army); if(r[1]) return r[1]; d=r[0]; d.goto=null; d.flagOrder=null; return orderMove(d,+o.x*D,+o.y*D)?'ok':'refused';   // a move cancels a banner order
      case 'claim': r=army(o.army); if(r[1]) return r[1]; d=r[0]; d.goto=null; d.ax=0; d.ay=0; d.ord=0;
        if(o.r) return SB.claim(o.army,+o.r)?'ok':'refused';   // circle of radius r (old table page)
        var sh=autoShape(o.at), cl0=issueClaim(d,sh,true); if(!cl0.ok) return cl0.why||'refused';
        var pk=claimProvFor(d,cl0.cells); if(pk) LED.claim_prov[d.name]=pk; return issueClaim(d,sh)?'ok':'refused';
      case 'build': r=army(o.army); if(r[1]) return r[1]; return issueBuild(r[0],o.kind)?'ok':'refused';
      case 'disband': r=army(o.army); if(r[1]) return r[1]; if(r[0].levy) return 'a levied army cannot be disbanded'; r[0].disband=o.on!==false; return 'ok';
      case 'flag': r=army(o.army); if(r[1]) return r[1]; d=r[0]; if(d.levy) return 'a levied army raises no banner'; d.flagOrder=o.color||null; d.goto=null; d.ax=0; d.ay=0; d.ord=0; return 'ok';   // the banner is an order of its own: the army stands still
      case 'raise': var st=bldById(+o.building); if(!st) return 'no such building'; if(st.owner!==seat) return 'not your building'; return issueRaise(st)?'ok':'refused';
      default: return 'unknown op';
    } },
  // The claim the game proposes, without ordering it: {ok, why, cells (grid indices), gw, target, cands (grounds that can be claimed from here)}.
  claimPreview:function(seat,name,at){
    var d=armyByName(name); if(!d||!d.alive||ctCommander(d)!==seat) return {ok:false, why:'No such army.'};
    if(busyOf(d)&&!claimOf(d)) return {ok:false, why:'This army is busy with another order.'};
    var r=issueClaim(d,autoShape(at),true); if(!r.ok) return {ok:false, why:r.why};
    return {ok:true, cells:Array.from(r.cells), gw:GW, target:r.target, cands:r.cands, need:r.need};
  },
  contract:function(act,seat,b){ return CT_API[act](seat,b); }, openLevies:function(skip,only){ return CT_API.openLevies(skip||[],only||null); },
  report:function(){ return REPORTS.length?REPORTS[0].lines:[]; },
  setDeals:function(list){ if(!list){ delete LED.deals; return; } LED.deals=(list||[]).map(function(d){ return {id:d.id, from:String(d.from), to:String(d.to), amount:+d.amount||0}; }); },
  paid:function(){ return JSON.parse(JSON.stringify(LED.paid||[])); },
  // Pledge acts (B §3). Each returns null on success or the reason for refusal; the caller then reads dump().
  pledge:function(seat,tid,to){ var t=T(tid); if(!t || t.holder!==seat) return 'you do not hold that title'; if(KEYS.indexOf(to)<0 || to.length!==1) return 'choose another realm'; return sendPledge(String(tid),to); },
  withdraw:function(seat,id){ return withdrawPledge(+id,seat); },
  accept:function(seat,id,target){ var p=pledgeById(+id); if(!p || p.to!==seat) return 'no such pledge'; return usePledge(+id,String(target)); },
  // The war chest of one seat, as the engine will settle it: everything is settled at the close, income first, then upkeep.
  // This is a forecast: the ground and the armies as they stand, plus this turn's raises and the buildings due to finish.
  // Call after applying the seat's pending orders, so one-off costs are already out of LED.players[seat].treasury.
  treasury:function(seat){
    var P=LED.players[seat]; if(!P) return null;
    var cnt=provCounts(), provinces=[], buildings=[], armies=0, leaving=0, income=0, fixed=0;
    Object.keys(LED.provinces).forEach(function(pid){ var p=LED.provinces[pid]; if(p.owner!==seat) return;
      var area=(cnt[pid]||0)/(CG*CG), b=bldById(p.building); income+=LAND_RATE*area;
      provinces.push({name:p.name||(b&&b.name)||String(pid), land:round1(area), income:round1(LAND_RATE*area)}); });
    structures.forEach(function(b){ if(b.owner!==seat) return; var u=UPKEEP_B[b.kind]||0; var wall=builds.some(function(w){ return w.owner===seat && w.kind==='walls' && w.structId===b.id && w.turns+1>=w.need; });
      var kind=wall?'castle':b.kind; if(wall) u=UPKEEP_B.castle; fixed+=u; buildings.push({name:b.name, kind:kind, upkeep:u}); });
    builds.forEach(function(w){ if(w.owner!==seat || w.kind==='walls' || w.turns+1<w.need) return; var d=byId(w.armyId); if(!d || d.disband) return;
      var u=UPKEEP_B[w.kind]||0; fixed+=u; buildings.push({name:d.name, kind:w.kind, upkeep:u, building:true}); });
    discs.forEach(function(a){ if(!a.alive||a.owner!==seat) return; if(a.disband) leaving++; else armies++; });
    var raising=raises.filter(function(r){ return r.owner===seat; }).length; armies+=raising;
    // Marches that will join a province when the turn runs: the march step of the engine's absorb(), for this seat's ground only
    // (absorb() itself covers the whole world and takes ~20 s). A march joins the province of the same realm it borders most.
    var v=KEYS.indexOf(seat)+1, seen=new Uint8Array(NCELL), gain={}, stack=[];
    for(var c=0;c<NCELL;c++){ if(land[c]!==v || prov[c]!==0 || seen[c]) continue;
      var n=0, touch={}; seen[c]=1; stack.push(c);
      while(stack.length){ var q=stack.pop(), x=q%GW; n++;
        var nb=[x>0?q-1:-1, x<GW-1?q+1:-1, q-GW, q+GW];
        for(var i=0;i<4;i++){ var r=nb[i]; if(r<0||r>=NCELL||land[r]!==v) continue;
          if(prov[r]===0){ if(!seen[r]){ seen[r]=1; stack.push(r); } } else touch[prov[r]]=(touch[prov[r]]||0)+1; } }
      if(Object.keys(touch).length){ var pid=argmaxKey(touch); gain[pid]=(gain[pid]||0)+n; } }
    var joining=[]; Object.keys(gain).forEach(function(pid){ var area=gain[pid]/(CG*CG), p=LED.provinces[pid];
      if(area>=0.5) joining.push({name:p.name||String(pid), land:round1(area), income:round1(LAND_RATE*area)}); });
    var deals=(LED.deals||[]).filter(function(d){ return d.from===seat || d.to===seat; }).map(function(d){ return {id:d.id, other:d.from===seat?d.to:d.from, out:d.from===seat, amount:d.amount}; }).concat(tributesOf(seat));
    return {chest:P.treasury, deals:deals, joining:joining, provinces:provinces, buildings:buildings, income:round1(income),
      armies:armies, raising:raising, leaving:leaving, armyUpkeep:armyUpkeep(armies), nextArmy:armyUpkeep(armies+1)-armyUpkeep(armies), upkeep:fixed+armyUpkeep(armies)};
  },
  // Which of the four orders (banner, claim, build, disband) this army could be given now, given the orders already applied (own pending move, etc.).
  // Each entry: {on, ok, why}. on = this order is the one currently given; ok = may be given (or cancelled, when on); why = reason when not ok.
  avail:function(seat,name){
    var d=armyByName(name); if(!d||!d.alive||ctCommander(d)!==seat) return null;
    var cur=claimOf(d)?'claim':buildOf(d)?'build':d.disband?'disband':d.flagOrder!=null?'banner':null;
    var names={claim:'a claim',build:'a build',disband:'disbanding',banner:'a banner change'};
    function entry(k,okFn){
      if(cur===k) return {on:true, ok:true, why:null};
      if(cur) return {on:false, ok:false, why:'Already ordered: '+names[cur]+'. Cancel it first.'};
      var r=okFn(); return {on:false, ok:r.ok, why:r.ok?null:r.why};
    }
    var out={};
    out.banner=entry('banner',function(){
      if(d.levy) return {ok:false, why:'A levied army keeps its lord\u2019s banner.'};
      return {ok:true}; });
    out.claim=entry('claim',function(){ var c=claimable(d); return c.ok?{ok:true}:{ok:false, why:c.why||'Nothing to claim here.'}; });
    out.build=entry('build',function(){
      var first=null, kinds=[]; Object.keys(BUILD).forEach(function(k){ var c=buildCheck(d,k); if(c.ok) kinds.push(k); else if(!first) first=c.why; });
      out.buildKinds=kinds; return kinds.length?{ok:true}:{ok:false, why:first||'Cannot build here.'}; });
    out.disband=entry('disband',function(){ return d.levy ? {ok:false, why:'A levied army cannot be disbanded. Release it instead.'} : {ok:true}; });
    out.moving=d.ord>0; out.flag=d.flag||null;
    return out;
  },
  // Raising an army at a building (A §3): {on, ok, why} for one garrison or castle of this seat, given the orders already applied.
  // on = an army is ordered here this turn (tap again to cancel); ok = may be ordered (or cancelled, when on); why = reason when not.
  availRaise:function(seat,id){
    var st=bldById(+id); if(!st) return null;
    if(st.owner!==seat) return {on:false, ok:false, why:'Not your building.'};
    if(raiseOf(st)) return {on:true, ok:true, why:null};
    var ck=raiseCheck(st); return {on:false, ok:!!ck.ok, why:ck.ok?null:(ck.why||'Cannot raise an army here.')};
  }
};
})();`);
  return src;
}

const wallCache = {};
// data/wall.gz: the board wall precomputed (gzip of: 4 bytes key of the sea, then the Float32 distances). Saves the ~2-4 s the first turn of each cold instance spent building it.
function loadWall() {
  try {
    const buf = require('zlib').gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'data', 'wall.gz')));
    const ab = buf.buffer.slice(buf.byteOffset + 4, buf.byteOffset + buf.byteLength);
    return { k: buf.readUInt32LE(0), d: new Float32Array(ab) };
  } catch (e) { return null; }
}   // process-wide: the wall of the board never changes
function createEngine({ keys, BW, BH, state, fast }) {
  if (fast && wallCache.disk === undefined) wallCache.disk = loadWall();
  const html = fs.readFileSync(path.join(__dirname, '..', 'vendor', 'sandbox2.html'), 'utf8');
  const sandbox = { __INIT: state, __FAST: !!fast, __SLOWABS: !!process.env.SLOW_ABSORB, __WALLC: fast ? wallCache : null, console, Math, JSON, Set, Map, Array, Object, Uint8Array, Int8Array, Int16Array, Int32Array, Float32Array, Uint8ClampedArray,
    document: stub({ getElementById: () => el(), createElement: () => el(), documentElement: stub(), addEventListener() {}, createTextNode: () => stub() }),
    getComputedStyle: () => ({ getPropertyValue: () => '#888' }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, devicePixelRatio: 1, addEventListener() {} };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  // Global names in a vm context go through a slow interceptor on every lookup (Math.imul in a loop over 5.8 M cells: 1.4 s, against 5 ms with Math held locally).
  // Passing the built-ins in as parameters turns them into closure variables for the whole engine.
  const LOCALS = ['Math', 'JSON', 'Set', 'Map', 'Array', 'Object', 'Uint8Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Float32Array', 'Uint8ClampedArray', 'Date', 'Number', 'String', 'isNaN', 'parseInt', 'parseFloat', 'Infinity', 'NaN'];
  const body = adaptSource(html, { keys, BW, BH });
  vm.runInContext(process.env.LOCAL_GLOBALS === '0' ? body : '(function(' + LOCALS.join(',') + '){\n' + body + '\n}).call(this,' + LOCALS.join(',') + ');', sandbox, { filename: 'sandbox2-engine.js' });
  return sandbox.__E;
}
module.exports = { createEngine };
