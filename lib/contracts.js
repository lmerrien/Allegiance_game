// Vassal contracts and levies (rules B §4.4, §4.5; C §7). SRC is added to the engine's own code (lib/engine.js), so it reads and changes the engine's variables.
//
// LED.contracts[tid] = { c, a, since, next } binds the vassal title tid to its liege title (LED.titles[tid].parent). c = tribute in écus a turn, a = armies of the levy,
//   next = { c, a, from } = amended terms, carried out at the opening of turn `from`. No entry = terms of zero.
// On an army: levyReq = the liege who has designated it (not levied yet), levy = the liege who commands it now, levyT = the contract (vassal title), levyO = order of designation.
// The owner of a levied army stays its vassal player: he pays its upkeep and bears its loss.
'use strict';
const SRC = String.raw`
function ctGet(tid){ return (LED.contracts||{})[tid] || {c:0,a:0,since:0,next:null}; }
function ctMake(tid){ LED.contracts=LED.contracts||{}; return LED.contracts[tid]||(LED.contracts[tid]={c:0,a:0,since:turnNo,next:null}); }
function ctLiege(tid){ var l=liegeOf(tid); return l===null?null:T(l).holder; }
function ctCap(tid){ var c=ctGet(tid); return c.next?c.next.a:c.a; }                                       // how many armies may be designated: the last terms written
function ctArmies(tid){ return discs.filter(function(d){ return d.alive && d.levyT===String(tid) && (d.levy||d.levyReq); }); }
function ctCommander(d){ return d.levy||d.owner; }
function overlapping(a,b){ return Math.hypot(a.x-b.x,a.y-b.y)<2*R-0.5; }
function levyPile(d){                                         // the armies of the same player, under the same command and colour, that share ground with d
  var live=discs.filter(function(o){ return o.alive && o.owner===d.owner && (o.levy||null)===(d.levy||null) && shown(o)===shown(d); }), g=[d];
  for(var k=0;k<g.length;k++) live.forEach(function(o){ if(g.indexOf(o)<0 && overlapping(o,g[k])) g.push(o); });
  return g.sort(function(a,b){ return a.id-b.id; });
}
function endOrdersOf(d){                                      // as if its player had cancelled everything (a build is refunded)
  d.goto=null; d.ax=0; d.ay=0; d.ord=0; d.flagOrder=null; d.disband=false;
  claims=claims.filter(function(cl){ return cl.armyId!==d.id; }); if(LED.claim_prov) delete LED.claim_prov[d.name];
  if(buildOf(d)) cancelBuild(d);
}
function clearLevy(d){ d.levy=null; d.levyReq=null; d.levyT=null; d.levyO=0; }
function sendBack(list){ list.forEach(function(d){ endOrdersOf(d); clearLevy(d); }); }
function namesOf(l){ return l.map(function(a){ return a.name; }); }

function writeTerms(seat,tid,c,a){
  tid=String(tid); if(!T(tid)) return 'no such title'; if(ctLiege(tid)!==seat) return 'only the liege writes the terms';
  c=Math.round(+c); a=Math.round(+a); if(!(c>=0 && c<=9999 && a>=0 && a<=99)) return 'these terms are not valid';
  var k=ctMake(tid); k.next=(c===k.c && a===k.a) ? null : {c:c, a:a, from:turnNo+1, on:turnNo}; trimDesignated(tid); return null;
}
function revokeTerms(seat,tid){
  tid=String(tid); if(!T(tid)) return 'no such title'; if(ctLiege(tid)!==seat) return 'only the liege writes the terms';
  var k=ctGet(tid); if(!k.next) return 'no amendment is pending'; k.next=null; trimDesignated(tid); return null;
}
function trimDesignated(tid){                                 // fewer armies owed than designated: the last designated are let go
  var l=ctArmies(tid), cap=ctCap(tid), wait=l.filter(function(d){ return !d.levy; }).sort(function(a,b){ return b.levyO-a.levyO||b.id-a.id; }), n=l.length;
  while(n>cap && wait.length){ var o=wait[0].levyO, g=wait.filter(function(d){ return d.levyO===o; }); g.forEach(clearLevy); n-=g.length; wait=wait.filter(function(d){ return d.levyO!==o; }); }
}
function designate(seat,name,tid){
  var d=armyByName(name); if(!d) return 'no such army';
  if(d.levy||d.levyReq) return 'This army is already levied or designated.';
  var ts=tidList().filter(function(k){ return T(k).holder===d.owner && d.owner!==seat && ctLiege(k)===seat && (tid==null || k===String(tid)); });
  if(!ts.length) return 'This army does not serve a vassal of yours.';
  var g=levyPile(d); if(g.some(function(o){ return o.levyReq; })) return 'This army is already designated.';
  var room=0, t=null; ts.forEach(function(k){ var r=ctCap(k)-ctArmies(k).length; if(r>room){ room=r; } if(t===null && r>=g.length) t=k; });
  if(t===null) return room<=0 ? 'Every army owed is already designated.' : 'A pile is levied whole: '+g.length+' armies here, '+room+' still owed.';
  LED.levySeq=(LED.levySeq||0)+1; g.forEach(function(o){ o.levyReq=seat; o.levyT=t; o.levyO=LED.levySeq; });
  return null;
}
function undesignate(seat,name){
  var d=armyByName(name); if(!d || d.levy || d.levyReq!==seat) return 'This army is not designated.';
  var o=d.levyO, t=d.levyT; discs.forEach(function(q){ if(!q.levy && q.levyReq===seat && q.levyO===o && q.levyT===t) clearLevy(q); }); return null;
}
function releaseLevy(seat,name){
  var d=armyByName(name); if(!d || d.levy!==seat) return 'This army is not levied by you.';
  var g=levyPile(d); if(returnable(g).length<g.length) return 'Refused: an army of another colour stands on the same ground. Move clear of it first.';
  actLog(seat+' releases '+namesOf(g).join(', ')+' of '+d.owner); sendBack(g); return null;
}
function endContract(tid,x,L,keep){                           // the link is broken. keep = renounced: the liege keeps what he has levied; otherwise the armies go home
  tid=String(tid); var home=[];
  discs.forEach(function(d){
    if(d.levyT!==tid) return;
    if(!d.levy && d.owner===x) clearLevy(d);
    else if(d.owner===L) clearLevy(d);                          // already handed over by the engine's own renunciation
    else if(keep && d.levy===L){ d.owner=L; d.flag=null; d.flagOrder=null; d.acq=turnNo; clearLevy(d); }
    else home.push(d);
  });
  sendBack(returnable(home));                                   // those that cannot go home yet do so at the first opening that finds them clear
  if(LED.contracts) delete LED.contracts[tid];
}
var renounceTitle0=renounceTitle, usePledge0=usePledge, detachTitle0=detachTitle;
renounceTitle=function(tid,who){ var L=ctLiege(String(tid)), r=renounceTitle0(tid,who); if(!r) endContract(tid,who,L,true); return r; };
usePledge=function(id,target){
  var p=pledgeById(id), tid=p&&String(p.tid), L=p&&T(tid)?ctLiege(tid):null, r=usePledge0(id,target);
  if(!r){ if(L!==null) endContract(tid,T(tid).holder,L,true); else if(LED.contracts) delete LED.contracts[tid]; ctMake(tid); } return r; };
detachTitle=function(tid,who){
  var x=T(tid)&&T(tid).holder, mine=discs.filter(function(d){ return d.alive && d.levyT===String(tid) && d.levy===who; });
  if(returnable(mine).length<mine.length) return 'Refused: a levied army shares ground with an army of another colour and cannot go home. Move it clear first.';
  var r=detachTitle0(tid,who); if(!r) endContract(tid,x,who,false); return r; };

// The opening. skip = armies their owner disbands this turn (they are dismissed first); only = take armies for this liege alone (used to answer "what could I order?").
function levyOpening(log,skip,only){
  skip=skip||[]; var back=[];
  if(!only) Object.keys(LED.contracts||{}).forEach(function(tid){ var c=LED.contracts[tid];
    if(!T(tid) || liegeOf(tid)===null){ delete LED.contracts[tid]; return; }
    if(c.next && turnNo>=c.next.from){ c.c=c.next.c; c.a=c.next.a; c.next=null; } });
  if(!only) discs.forEach(function(d){
    if(!d.alive || !(d.levy||d.levyReq)) return;
    var t=d.levyT, L=t&&T(t)&&T(t).holder===d.owner ? ctLiege(t) : null;
    if(L===null || L===d.owner){ if(d.levy) back.push(d); else clearLevy(d); }
    else if(d.levy && d.levy!==L){ d.levyPass=L; }                // the liege title has changed hands
    else if(!d.levy && d.levyReq!==L) clearLevy(d);
  });
  if(!only) Object.keys(LED.contracts||{}).forEach(function(tid){
    var on=ctArmies(tid).filter(function(d){ return d.levy && back.indexOf(d)<0; }).sort(function(a,b){ return b.levyO-a.levyO||b.id-a.id; });
    while(on.length>LED.contracts[tid].a) back.push(on.shift()); });
  var home=returnable(back); if(home.length) log.push('Levied armies '+namesOf(home).join(', ')+' go back to their own lord'); sendBack(home);
  function free(g,L){ return g.every(function(d){ return !discs.some(function(o){ return o.alive && g.indexOf(o)<0 && overlapping(o,d) && shown(o)!==L; }); }); }
  var pass=discs.filter(function(d){ return d.alive && d.levyPass; });
  pass.forEach(function(d){ var L=d.levyPass; if(free(pass.filter(function(o){ return o.levyPass===L; }),L)){ endOrdersOf(d); d.levy=L; } }); pass.forEach(function(d){ delete d.levyPass; });
  var got=[]; tidList().forEach(function(tid){
    var L=ctLiege(tid); if(L===null || (only && L!==only)) return;
    var k=ctGet(tid), n0=only&&k.next&&turnNo>=k.next.from?k.next.a:k.a, all=ctArmies(tid), n=all.filter(function(d){ return d.levy; }).length, wait=all.filter(function(d){ return !d.levy && skip.indexOf(d.name)<0; }), os=[];
    wait.forEach(function(d){ if(os.indexOf(d.levyO)<0) os.push(d.levyO); });
    os.sort(function(a,b){ return a-b; }).forEach(function(o){
      var g=wait.filter(function(d){ return d.levyO===o; }); if(n+g.length>n0 || !free(g,L)) return;
      n+=g.length; g.forEach(function(d){ endOrdersOf(d); d.flag=null; d.levy=L; d.levyReq=null; got.push(d.name); });
      log.push(L+' levies '+namesOf(g).join(', ')+' of '+g[0].owner);
    });
  });
  return got;
}
applyLevies=function(log){                                    // inside the turn: already done by the server just before the orders were read (openLevies), else done now
  if(LED.levOpen && LED.levOpen.turn===turnNo) LED.levOpen.log.forEach(function(l){ log.push(l); }); else levyOpening(log);
  delete LED.levOpen;
  var h=LED.ctHold={}; Object.keys(LED.contracts||{}).forEach(function(tid){ if(T(tid)) h[tid]=T(tid).holder+ctLiege(tid); });
};
// Tribute: at the close, after income and before any payment or upkeep; up to what the chest holds, the oldest contract first. None on the turn either title changes hands.
var TRIB=[];
function payTribute(log){
  TRIB=[]; var h=LED.ctHold||{}; delete LED.ctHold;
  Object.keys(LED.contracts||{}).filter(function(tid){ return T(tid) && liegeOf(tid)!==null && LED.contracts[tid].c>0; })
    .sort(function(a,b){ return LED.contracts[a].since-LED.contracts[b].since||a-b; }).forEach(function(tid){
      var x=T(tid).holder, L=ctLiege(tid), due=LED.contracts[tid].c; if(x===L || h[tid]!==x+L) return;
      var pay=round1(Math.min(due,Math.max(0,LED.players[x].treasury)));
      LED.players[x].treasury=round1(LED.players[x].treasury-pay); LED.players[L].treasury=round1(LED.players[L].treasury+pay);
      TRIB.push({id:'t'+tid, tribute:true, from:x, to:L, due:due, paid:pay}); });
}
function tributesOf(seat){                                    // the forecast: what the next close will take or bring
  return Object.keys(LED.contracts||{}).filter(function(tid){ return T(tid) && liegeOf(tid)!==null; }).map(function(tid){
    var k=LED.contracts[tid], c=k.next&&turnNo>=k.next.from?k.next.c:k.c, x=T(tid).holder, L=ctLiege(tid);
    return {id:'t'+tid, tribute:true, other:x===seat?L:x, out:x===seat, amount:c, mine:x!==L&&(x===seat||L===seat)}; }).filter(function(d){ return d.mine && d.amount>0; });
}
var CT_API={
  terms:function(seat,b){ return writeTerms(seat,b.title,b.c,b.a); }, revoke:function(seat,b){ return revokeTerms(seat,b.title); },
  levy:function(seat,b){ return designate(seat,String(b.army),b.title); }, unlevy:function(seat,b){ return undesignate(seat,String(b.army)); }, release:function(seat,b){ return releaseLevy(seat,String(b.army)); },
  renounce:function(seat,b){ var t=String(b.title); return !T(t)?'no such title':renounceTitle(t,seat); }, detach:function(seat,b){ var t=String(b.title); return !T(t)?'no such title':detachTitle(t,seat); },
  openLevies:function(skip,only){ var log=[], got=levyOpening(log,skip,only); if(!only) LED.levOpen={turn:turnNo,log:log}; return got; }
};
`;

/** The contracts one seat may read: those of the titles it holds, as vassal or as liege, with their armies. next = armies that will be levied when the turn opens (for the liege). */
function view(state, seat, next) {
  const T = state.led.titles, out = [];
  for (const tid of Object.keys(T)) {
    const t = T[tid], p = t.parent != null ? T[t.parent] : null; if (!p || (t.holder !== seat && p.holder !== seat)) continue;
    const k = (state.led.contracts || {})[tid] || { c: 0, a: 0, since: 0, next: null }, of = f => state.discs.filter(d => d.levyT === tid && f(d)).map(d => d.name);
    out.push({ tid, liege: String(t.parent), vassal: t.holder, lord: p.holder, c: k.c, a: k.a, next: k.next || null, levied: of(d => d.levy), designated: of(d => !d.levy && d.levyReq) });
  }
  return { contracts: out, next: next || [] };
}
module.exports = { SRC, view };
