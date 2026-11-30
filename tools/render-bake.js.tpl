const WORLD = __WORLD__;
const Q = new URLSearchParams(location.search);
const BOARD = 1000, PAD = 0, SHEET = BOARD - 2*PAD, WD = WORLD.size[0];
const [BS,TX,TY,BW,BH] = Q.get('bake').split(',').map(Number);
let S = BS, X0 = 0, Y0 = 0; const NK = 3.1/S;
const P = (x,y) => [x*S, y*S];
const f1 = v => v.toFixed(1);
const PALT = {sheet:'#C6D5D3', land:'#F0E4C1', ripple:'#6F93AB', ink:'#2E2112', coast:'#2E4A63', panel:'#F4EAD0'};
function rng(seed){ return function(){ seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

// ---- coast: simplify (RDP) the 1/8 d staircase, keep sharp corners
function rdp(pts, eps){
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length-1]; let dm = 0, im = 0;
  const dx = b[0]-a[0], dy = b[1]-a[1], L = Math.hypot(dx,dy);
  for (let i=1;i<pts.length-1;i++){
    const d = L ? Math.abs((pts[i][0]-a[0])*dy - (pts[i][1]-a[1])*dx)/L : Math.hypot(pts[i][0]-a[0], pts[i][1]-a[1]);
    if (d > dm) { dm = d; im = i; }
  }
  if (dm > eps) { const l = rdp(pts.slice(0,im+1), eps), r = rdp(pts.slice(im), eps); return l.slice(0,-1).concat(r); }
  return [a,b];
}
function simplifyRing(r, eps){
  let pts = r.slice(); if (pts[0][0]===pts[pts.length-1][0] && pts[0][1]===pts[pts.length-1][1]) pts.pop();
  let k = 0, dm = -1; pts.forEach((p,i)=>{ const d = Math.hypot(p[0]-pts[0][0], p[1]-pts[0][1]); if (d>dm){dm=d;k=i;} });
  const A = rdp(pts.slice(0,k+1), eps), B = rdp(pts.slice(k).concat([pts[0]]), eps);
  return A.slice(0,-1).concat(B.slice(0,-1));
}
const EPS = 0.22;
const rings = WORLD.coast.map(r => simplifyRing(r, EPS));
const onEdge = (a,b) => { const e=0.06, W=WD; return (a[0]<e&&b[0]<e)||(a[0]>W-e&&b[0]>W-e)||(a[1]<e&&b[1]<e)||(a[1]>W-e&&b[1]>W-e); };
// runs of ring segments that are real coast (not the world's edge)
function coastRuns(ring){
  const n = ring.length, seg = []; for (let i=0;i<n;i++) seg.push(!onEdge(ring[i], ring[(i+1)%n]));
  if (seg.every(Boolean)) return [ring.concat([ring[0]])];
  let s0 = seg.findIndex(v=>!v); // rotate so we start at an edge segment
  const runs = []; let cur = null;
  for (let t=1;t<=n;t++){ const i=(s0+t)%n; if (seg[i]) { if(!cur) cur=[ring[i]]; cur.push(ring[(i+1)%n]); } else if (cur){ runs.push(cur); cur=null; } }
  if (cur) runs.push(cur);
  return runs;
}
const runs = rings.flatMap(coastRuns);
const dRing = r => 'M'+r.map(p=>P(p[0],p[1]).map(f1).join(' ')).join('L')+'Z';
const dRun  = r => 'M'+r.map(p=>P(p[0],p[1]).map(f1).join(' ')).join('L');
const landD = rings.map(dRing).join(' ');
const coastD = runs.map(dRun).join(' ');

// ---- ripples
const gap = 2.3*S; let ripples = '';
for (let k=6;k>=1;k--){ const w=2*k*gap, op=0.95-0.11*(k-1);
  ripples += `<path d="${coastD}" fill="none" stroke="${PALT.ripple}" stroke-width="${w.toFixed(1)}" stroke-linejoin="miter" stroke-miterlimit="3" opacity="${op.toFixed(2)}"/>`;
  ripples += `<path d="${coastD}" fill="none" stroke="${PALT.sheet}" stroke-width="${(w-2.4).toFixed(1)}" stroke-linejoin="miter" stroke-miterlimit="3"/>`; }

// ---- mountains: pictorial peaks along each chain (drawn back to front, north first)
const rnd = rng(50); let mfoot = '', mt = '';
function dens(pl, step){ const out=[]; for (let i=0;i<pl.length-1;i++){ const [x1,y1,w1]=pl[i],[x2,y2,w2]=pl[i+1]; const d=Math.hypot(x2-x1,y2-y1), n=Math.max(1,Math.floor(d/step)), tx=(x2-x1)/(d||1), ty=(y2-y1)/(d||1);
  for (let j=0;j<n;j++){ const u=j/n; out.push([x1+(x2-x1)*u,y1+(y2-y1)*u,w1+(w2-w1)*u,tx,ty]); } }
  const l=pl[pl.length-1]; out.push([l[0],l[1],l[2],out[out.length-1][3],out[out.length-1][4]]); return out; }
// footprint = union of chain buffers (same shape the slowdown rule should use): trapezoids + discs, painted twice (ink-expanded, then fill) to get one merged outline
let fp1='', fp2='';
for (const ch of WORLD.chains){
  const pl = ch.pts.map((p,i)=>[p[0],p[1],(ch.ws[i]!==undefined?ch.ws[i]:ch.w)/2]); if (pl.length<2) continue;
  for (let i=0;i<pl.length;i++){ const [x,y,r]=pl[i], [cx,cy]=P(x,y); const c=`<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r*S)}"`; fp1+=c+'/>'; fp2+=c+'/>'; }
  for (let i=0;i<pl.length-1;i++){ const [x1,y1,r1]=pl[i],[x2,y2,r2]=pl[i+1]; const d=Math.hypot(x2-x1,y2-y1)||1, nx=-(y2-y1)/d, ny=(x2-x1)/d;
    const q=[[x1+nx*r1,y1+ny*r1],[x2+nx*r2,y2+ny*r2],[x2-nx*r2,y2-ny*r2],[x1-nx*r1,y1-ny*r1]].map(p=>P(p[0],p[1]).map(f1).join(' ')).join('L'); const s=`<path d="M${q}Z"/>`; fp1+=s; fp2+=s; }
}
mfoot = `<mask id="mfm" maskUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" fill="#fff"/><g fill="#000">${fp2}</g></mask><g fill="#8B7650" opacity="0.13">${fp2}</g><g mask="url(#mfm)" fill="none" stroke="#4A3A24" stroke-width="2" stroke-dasharray="1.6 3.2" stroke-linecap="round" opacity="0.55">${fp1}</g>`;
const peaks=[];
for (const ch of WORLD.chains){
  const pl = ch.pts.map((p,i)=>[p[0],p[1],ch.ws[i]!==undefined?ch.ws[i]:ch.w]); if (pl.length<2) continue;
  const ds = dens(pl, 0.2); let acc=0, next=0;
  for (let i=0;i<ds.length;i++){ const [x,y,w,tx,ty]=ds[i]; if (i>0) acc+=Math.hypot(x-ds[i-1][0],y-ds[i-1][1]);
    if (acc>=next){ const b=Math.max(0.9,Math.min(1.5,w*0.5))*(0.88+rnd()*0.24), rows=Math.max(1,Math.round(w/(b*0.9))), span=Math.max(0,w/2-b*0.35);
      for (let r=0;r<rows;r++){ const lat=rows==1?(rnd()-0.5)*span*0.6:(-span+2*span*r/(rows-1));
        peaks.push({x:x-ty*lat+(rnd()-0.5)*0.15, y:y+tx*lat+(rnd()-0.5)*0.15, b:b*(0.9+rnd()*0.2), s:rnd()}); }
      next = acc + b*0.7; } }
}
peaks.sort((a,b)=>a.y-b.y);
for (const p of peaks){
  const [cx,cy]=P(p.x,p.y), bw=p.b*S, h=bw*0.82, a=(p.s-0.5)*0.22*bw;
  const Lx=cx-bw/2, Rx=cx+bw/2, Ax=cx+a, Ay=cy-h, kx=cx-bw*0.2+a*0.4, ky=cy-h*(0.52+p.s*0.12);
  mt += `<path d="M${f1(Lx)} ${f1(cy)}L${f1(kx)} ${f1(ky)}L${f1(Ax)} ${f1(Ay)}L${f1(Rx)} ${f1(cy)}Q${f1(cx)} ${f1(cy+bw*0.07)} ${f1(Lx)} ${f1(cy)}Z" fill="#F1E7C8" stroke="#4A3A24" stroke-width="0.9" stroke-linejoin="round"/>`;
  mt += `<path d="M${f1(Ax)} ${f1(Ay)}L${f1(Rx)} ${f1(cy)}Q${f1(cx+bw*0.2)} ${f1(cy+bw*0.05)} ${f1(Ax+bw*0.04)} ${f1(cy-h*0.05)}Z" fill="#4A3A24" opacity="0.2"/>`;
  let hs=''; const nh=Math.max(2,Math.min(6,Math.round(bw/5)));
  for (let k=1;k<=nh;k++){ const u=k/(nh+1), ex=Ax+(Rx-Ax)*u, ey=Ay+(cy-Ay)*u; hs+=`M${f1(ex)} ${f1(ey)}L${f1(ex-bw*0.14*(1-u*0.4))} ${f1(ey+h*0.34*(1-u*0.5))}`; }
  mt += `<path d="${hs}" fill="none" stroke="#4A3A24" stroke-width="0.7" stroke-linecap="round" opacity="0.65"/>`;
}

// ---- rivers: smoothed, tapering sketched ink line over a pale wash (first point = mouth on the coast)
function chaikin(pts,n){ for(let k=0;k<n;k++){ const o=[pts[0]]; for(let i=0;i<pts.length-1;i++){ const a=pts[i],b=pts[i+1]; o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]); } o.push(pts[pts.length-1]); pts=o; } return pts; }
function river(rv){
  const pl = chaikin(rv.pts,2), fords = rv.fords||[]; const p2 = [];
  for (let i=0;i<pl.length-1;i++){ const [x1,y1]=pl[i],[x2,y2]=pl[i+1]; const d=Math.hypot(x2-x1,y2-y1), n=Math.max(1,Math.floor(d/0.4)); for (let j=0;j<n;j++) p2.push([x1+(x2-x1)*j/n, y1+(y2-y1)*j/n]); }
  p2.push(pl[pl.length-1]);
  const arc=[0]; for (let i=1;i<p2.length;i++) arc.push(arc[i-1]+Math.hypot(p2[i][0]-p2[i-1][0], p2[i][1]-p2[i-1][1]));
  const tot=arc[arc.length-1]; const near = (fx,fy)=>{ let b=0,bd=1e18; p2.forEach((p,i)=>{const d=(p[0]-fx)**2+(p[1]-fy)**2; if(d<bd){bd=d;b=i;}}); return b; };
  const fs = fords.map(f=>arc[near(f[0],f[1])]);
  const wash = s => 1.15*(1-0.6*Math.max(0,s/Math.max(1,tot)));          // wash width, d
  const ink  = s => (2.2*(1-0.7*Math.max(0,s/Math.max(1,tot)))+0.5)/S;   // ink line width, px -> d
  const cuts = fs.map(s=>[s-0.625,s+0.625]).sort((a,b)=>a[0]-b[0]); const pieces=[]; let cur=0; for (const [a,b] of cuts){ pieces.push([cur,a]); cur=b; } pieces.push([cur,tot+1]);
  let out='';
  const tan = i => { const i0=Math.max(0,i-1), i1=Math.min(p2.length-1,i+1); let tx=p2[i1][0]-p2[i0][0], ty=p2[i1][1]-p2[i0][1]; const d=Math.hypot(tx,ty)||1; return [tx/d,ty/d]; };
  const poly = (idx,wf)=>{ const Lp=[],Rp=[]; for (const i of idx){ const [tx,ty]=tan(i), h=wf(arc[i])/2, [x,y]=p2[i]; Lp.push(P(x-ty*h,y+tx*h)); Rp.push(P(x+ty*h,y-tx*h)); } return 'M'+Lp.concat(Rp.reverse()).map(q=>q.map(f1).join(' ')).join('L')+'Z'; };
  for (const [a,b] of pieces){ const idx=[]; for (let i=0;i<p2.length;i++) if (arc[i]>=a && arc[i]<=b) idx.push(i); if (idx.length<2) continue;
    out += `<path d="${poly(idx,wash)}" fill="#A9C8D8" opacity="0.6"/>`;
    out += `<path d="${poly(idx,ink)}" fill="#2F6A9A" stroke="#2F6A9A" stroke-width="0.4" stroke-linejoin="round"/>`; }
  fs.forEach(s=>{ let j=0,bd=1e18; arc.forEach((v,i)=>{ if(Math.abs(v-s)<bd){bd=Math.abs(v-s);j=i;} }); const [tx,ty]=tan(j), h=wash(s)/2+0.3, [x,y]=p2[j]; const A=P(x-ty*h,y+tx*h), B=P(x+ty*h,y-tx*h);
    out += `<path d="M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}" stroke="#2F6A9A" stroke-width="1" stroke-dasharray="2 2.2" opacity="0.9"/>`; });
  return out;
}
const rivers = WORLD.rivers.map(river).join('');

// ---- seats -> realms (letters in the order the server hands them out)
const KEYS='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function pickSeats(geo,n){ const cx=geo.size[0]/2, cy=geo.size[1]/2, inner=p=>Math.max(Math.abs(p[0]-cx),Math.abs(p[1]-cy))<=95?0:1;
  return geo.seats.map((s,k)=>({p:[s.x,s.y],k})).sort((a,b)=>inner(a.p)-inner(b.p)||(inner(a.p)?Math.hypot(a.p[0]-cx,a.p[1]-cy)-Math.hypot(b.p[0]-cx,b.p[1]-cy):a.k-b.k)).slice(0,n).map(o=>o.p); }
const seats = pickSeats(WORLD, Q.get('n')?+Q.get('n'):52);
function hsl2hex(h,s,l){ const a=s*Math.min(l,1-l), f=n=>{const k=(n+h*12)%12; return l-a*Math.max(-1,Math.min(k-3,9-k,1));}; return '#'+[f(0),f(8),f(4)].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join(''); }
const hex=(x,y,r)=>'M'+[0,1,2,3,4,5].map(i=>f1(x+r*Math.cos(Math.PI/3*i))+' '+f1(y+r*Math.sin(Math.PI/3*i))).join('L')+'Z';
let terr='', marks='', letters='';
seats.forEach((s,i)=>{ const hue = hsl2hex((i*0.61803398875)%1, 0.55, 0.47); const [cx,cy]=P(s[0],s[1]);
  terr += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(5.9*S)}" fill="${hue}" fill-opacity="0.34" filter="url(#raise)"/>`;
  terr += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(5.9*S-2.5)}" fill="none" stroke="${hue}" stroke-width="5" opacity="0.30" filter="url(#blur3)"/>`;
  terr += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(5.9*S)}" fill="none" stroke="${hue}" stroke-width="1.3" opacity="0.75"/>`;
  const ink=PALT.ink, x=cx, y=cy;
  const d=`M ${x-7} ${y+6} V ${y-3} H ${x-4.5} V ${y-7} H ${x-1.8} V ${y-3} H ${x+1.8} V ${y-7} H ${x+4.5} V ${y-3} H ${x+7} V ${y+6} Z`;
  marks += `<path d="${hex(x,y,15.6)}" fill="none" stroke="${ink}" stroke-width="0.9" opacity="0.5"/><path d="${d}" fill="${PALT.panel}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`;
  marks += `<g transform="translate(${f1(x-6.5)} ${f1(y-39)}) scale(0.406)"><path d="M 2 2 H 30 V 16 C 30 27 22 34 16 37 C 10 34 2 27 2 16 Z" fill="${hue}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M 16 11 L 17.8 17 L 23.5 17 L 18.9 20.6 L 20.6 26.5 L 16 23 L 11.4 26.5 L 13.1 20.6 L 8.5 17 L 14.2 17 Z" fill="${PALT.panel}"/></g>`;
  letters += `<text x="${f1(x)}" y="${f1(y+28)}" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="11" font-weight="700" letter-spacing="1.1" fill="#1E2229" opacity="0.8">${KEYS[i]}</text>`; });

terr=''; marks=''; letters='';

const SHEETD = (function(){ const r=rng(7), pts=[], x0=PAD,y0=PAD,x1=PAD+SHEET,y1=PAD+SHEET, st=2.4;
  // deckled edge: slow swell + mid wobble + fine tooth + rare nicks
  const ph=[[1,2.3,4.1],[2,0.7,5.2],[3,3.1,1.4],[4,5.0,2.2]];
  const nicks={}; for(let s=1;s<=4;s++){ nicks[s]=[]; for(let k=0;k<9;k++) nicks[s].push([r()*SHEET, 3+r()*5, 4+r()*10]); }
  const lf=(t,s)=>{ const p=ph[s-1]; let v=Math.sin(t*0.021+p[1])*3.2+Math.sin(t*0.0065+p[2])*3.4+Math.sin(t*0.055+p[1]*2)*1.4+Math.sin(t*0.16+p[2]*3)*0.5;
    for(const [c,d,w] of nicks[s]){ const u=(t-c)/w; if (Math.abs(u)<1) v-=d*(1-Math.abs(u))*(1-Math.abs(u)); } return v; };
  const side=(ax,ay,bx,by,nx,ny,s)=>{ const L=Math.hypot(bx-ax,by-ay), n=Math.floor(L/st); for(let i=0;i<n;i++){ const t=i/n; const o=lf(i*st,s)+(r()-0.5)*1.6+2.5; pts.push([ax+(bx-ax)*t+nx*o, ay+(by-ay)*t+ny*o]); } };
  side(x0,y0,x1,y0,0,1,1); side(x1,y0,x1,y1,-1,0,2); side(x1,y1,x0,y1,0,-1,3); side(x0,y1,x0,y0,1,0,4);
  return 'M'+pts.map(p=>f1(p[0])+' '+f1(p[1])).join('L')+'Z'; })();
const fx = P(150,0)[0], fy = P(0,150)[1], FB = 34;
const SX=PAD, SY=PAD, SW=SHEET;
const stain = (cx,cy,rx,ry,op,rot)=>`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#7A5420" opacity="${op}" filter="url(#blur14)" transform="rotate(${rot} ${cx} ${cy})"/>`;
const ring = (cx,cy,r,op)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#6B4818" stroke-width="2.2" opacity="${op}" filter="url(#blur1)"/><circle cx="${cx}" cy="${cy}" r="${r-4}" fill="#7A5420" opacity="${op*0.18}" filter="url(#blur6)"/>`;
// engraved-style sea creatures & ships (original designs, Renaissance sea-chart manner). Local units = d, y down.
const INK='#2B1D10', CR_='#B5503A', OL='#8F9A62', OC='#C7A15A', GR='#8497A0', CM='#EFE4C4', BR='#946238', BL='#3E6E90';
const f2=v=>(Math.round(v*100)/100);
function crs(P,n){ const o=[]; for(let i=0;i<P.length-1;i++){ const p0=P[Math.max(i-1,0)],p1=P[i],p2=P[i+1],p3=P[Math.min(i+2,P.length-1)];
  for(let j=0;j<n;j++){ const t=j/n,t2=t*t,t3=t2*t; o.push([0,1].map(k=>0.5*((2*p1[k])+(-p0[k]+p2[k])*t+(2*p0[k]-5*p1[k]+4*p2[k]-p3[k])*t2+(-p0[k]+3*p1[k]-3*p2[k]+p3[k])*t3))); } }
  o.push(P[P.length-1]); return o; }
const ln=(pts)=>'M'+pts.map(p=>f2(p[0])+' '+f2(p[1])).join('L');
const pth=(d,fill,sw,op)=>`<path d="${d}" fill="${fill||'none'}"${op?` fill-opacity="${op}"`:''} stroke="${INK}" stroke-width="${sw||0.12}" stroke-linejoin="round" stroke-linecap="round"/>`;
// tapered body along a spine; returns {svg, sp, L, R}
function body(P,wf,col,o){ o=o||{}; const sp=crs(P,o.n||8), N=sp.length, L=[],R=[],W=[];
  for(let i=0;i<N;i++){ const a=sp[Math.max(i-1,0)],b=sp[Math.min(i+1,N-1)]; let tx=b[0]-a[0],ty=b[1]-a[1]; const d=Math.hypot(tx,ty)||1; tx/=d;ty/=d; const t=i/(N-1), w=wf(t)/2, nx=ty, ny=-tx;
    L.push([sp[i][0]+nx*w,sp[i][1]+ny*w]); R.push([sp[i][0]-nx*w,sp[i][1]-ny*w]); W.push([nx,ny,w]); }
  let s=pth(ln(L)+'L'+ln(R.slice().reverse()).slice(1)+'Z',col,o.sw||0.13);
  // belly shading hatches (from R edge inward) and scales
  let h=''; for(let i=2;i<N-2;i+=(o.hs||2)){ const [nx,ny,w]=W[i], t=i/(N-1); const len=w*(o.hl||0.9);
    h+=`M${f2(R[i][0])} ${f2(R[i][1])}L${f2(R[i][0]+nx*len*0.9+ (L[i][0]-L[i-1][0])*0.6)} ${f2(R[i][1]+ny*len*0.9+(L[i][1]-L[i-1][1])*0.6)}`; }
  s+=`<path d="${h}" fill="none" stroke="${INK}" stroke-width="0.06" opacity="0.65" stroke-linecap="round"/>`;
  if(o.scales){ let c=''; for(let i=3;i<N-3;i+=3){ const [nx,ny,w]=W[i]; for(const r of [0.28,-0.02,-0.3]){ const x=sp[i][0]+nx*w*r*(i%6?1:0.85), y=sp[i][1]+ny*w*r; c+=`M${f2(x-0.13)} ${f2(y-0.04)}q0.13 0.2 0.26 0`; } }
    s+=`<path d="${c}" fill="none" stroke="${INK}" stroke-width="0.06" opacity="0.6" stroke-linecap="round"/>`; }
  if(o.spikes){ let sp2=''; for(let i=1;i<N-2;i+=2){ const [nx,ny,w]=W[i], hh=o.spikes*(1-0.5*i/N); const a=L[i],b=L[i+1]; sp2+=`M${f2(a[0])} ${f2(a[1])}L${f2(a[0]+nx*hh-(b[0]-a[0])*0.4)} ${f2(a[1]+ny*hh-(b[1]-a[1])*0.4)}L${f2(b[0])} ${f2(b[1])}`; }
    s+=`<path d="${sp2}" fill="${o.spikeCol||OC}" stroke="${INK}" stroke-width="0.09" stroke-linejoin="round"/>`; }
  return {svg:s,sp,L,R,W}; }
function eye(x,y,r){ return `<circle cx="${x}" cy="${y}" r="${r}" fill="${CM}" stroke="${INK}" stroke-width="0.07"/><circle cx="${x-r*0.1}" cy="${y}" r="${r*0.5}" fill="${INK}"/>`; }
// engraved sea: short wave hatching rows around a spot
function seaHatch(w,h,seed){ let s='',r=seed||3; const rnd=()=>{ r=(r*9301+49297)%233280; return r/233280; };
  for(let k=0;k<22;k++){ const x=(rnd()-0.5)*w, y=(rnd()-0.5)*h, l=0.9+rnd()*1.3; s+=`M${f2(x)} ${f2(y)}q${f2(l/4)} -0.28 ${f2(l/2)} 0t${f2(l/2)} 0`; }
  return `<path d="${s}" fill="none" stroke="#35566E" stroke-width="0.07" opacity="0.55" stroke-linecap="round"/>`; }
const wake=(x,y,w)=>`<path d="M${x-w/2} ${y}q${w/8} -0.35 ${w/4} 0t${w/4} 0t${w/4} 0t${w/4} 0M${x-w/2+0.4} ${y+0.35}q${w/8} -0.3 ${w/4} 0t${w/4} 0t${w/4} 0" fill="none" stroke="#2D4A60" stroke-width="0.08" opacity="0.7" stroke-linecap="round"/>`;
let _cid=0; const clipTop=(y)=>{ const id='sc'+(_cid++); return [`<clipPath id="${id}"><rect x="-40" y="-40" width="100" height="${40+y}"/></clipPath>`,id]; };

function serpent(){ // coiling horned sea-serpent, head left
  const P=[[0.2,-7.6],[1.3,-6.7],[2.2,-4.6],[3.4,-1.6]]; for(let i=1;i<=28;i++){ const t=i/28; P.push([4+t*20.5, 0.5-(3.7-t*1.3)*Math.pow(Math.abs(Math.sin(Math.PI*3*t)),0.75)]); } P.push([25.6,-4.4]);
  const b=body(P,t=>1.55*Math.pow(1-t,0.5)+0.14,CR_,{scales:1,spikes:0.4,spikeCol:OC,hs:2});
  const [cd,id]=clipTop(0.1);
  let s=cd+`<g clip-path="url(#${id})">`+b.svg+'</g>';
  // head, facing left (open jaws, horns, beard)
  s+=`<g transform="translate(0.2 -7.6) rotate(-14)">`
   +pth('M1.1 -0.6C0.5 -1.2 -0.9 -1.3 -2 -0.8L-3 -0.2L-1.9 0C-1.1 0.1 -0.2 0.1 0.6 0.2Z',CR_,0.12)
   +pth('M0.6 0.3C-0.3 0.5 -1.5 0.7 -2.6 1.1L-1.5 1.1C-0.7 1.4 0.2 1.2 1 0.8Z',CR_,0.12)
   +`<path d="M-2.9 -0.1L-2.5 0.3L-2.1 0M-2.4 0.1L-1.9 0.6L-1.5 0.1M-1.9 0.1L-1.4 0.5L-1.1 0.1" fill="${CM}" stroke="${INK}" stroke-width="0.06"/>`
   +`<path d="M-2.2 0.2C-3 0.5 -3.4 0.6 -3.9 0.4M-2.2 0.4C-2.9 0.8 -3.2 1.1 -3.7 1" fill="none" stroke="#9C2A1E" stroke-width="0.12" stroke-linecap="round"/>`
   +eye(-0.3,-0.65,0.2)
   +pth('M0.7 -0.9L1.9 -2.4L1.5 -0.9L2.7 -1.8L1.9 -0.4L3 -0.5L1.6 0.2',OC,0.09)
   +pth('M0.4 1L0.2 2.4L0.8 1.5L1 2.6L1.3 1.1',CR_,0.08)
   +`</g>`;
  // tail fin
  s+=pth('M24.6 -5.2L25.8 -6.6L25.3 -4.9L26.5 -5.2L25 -4.2Z',OC,0.1);
  s+=wake(3,0.2,3.2)+wake(8.2,0.2,3.6)+wake(13,0.2,3.6)+wake(17.8,0.2,3.6)+wake(21.8,0.2,3);
  return seaHatch(30,8,5).replace('<path','<g transform="translate(12 1.2)"><path')+'</g>'+s; }

function beast(){ // horned finned sea-beast with spiny fan fin, head left
  const P=[[0,-2],[2.6,-2.4],[6,-2],[9,-1.2],[11.4,0.4],[13.4,-0.6],[14.6,-2.8]];
  const b=body(P,t=>[0,0.1,0.3,0.55,0.8,1][0]||0,OL); // placeholder to get arrays
  const wf=t=>t<0.15?1.9+t*3:2.2*Math.pow(1-(t-0.15)/0.85,0.8)+0.15;
  const bd=body(P,wf,OL,{scales:1,hs:2,hl:0.8});
  const [cd,id]=clipTop(0.2);
  let s=cd+`<g clip-path="url(#${id})">`;
  // dorsal fan fin
  s+=pth('M4.2 -3.3C4.6 -6 6.4 -7 7.6 -7.4C8.6 -6.4 9.6 -5 10.2 -2.4Z',OC,0.11)
    +`<path d="M5 -3.2L5.6 -6.2M6 -3L6.8 -6.8M7 -2.9L7.6 -7.1M8 -2.7L8.8 -6.4M9 -2.5L9.6 -5.4" stroke="${INK}" stroke-width="0.07" fill="none"/>`;
  s+=bd.svg;
  // pectoral fin
  s+=pth('M3.2 -0.8C2.4 0.8 3 2.2 4.6 2.7C5.4 1.7 5.6 0.4 5.2 -0.9Z',OC,0.1)+`<path d="M3.8 -0.4L4.2 2M4.4 -0.5L4.9 1.9" stroke="${INK}" stroke-width="0.06"/>`;
  // tail fan
  s+=pth('M14.6 -2.8C15.4 -4.4 16.8 -5.2 17.6 -5.6C17.6 -4.4 17.2 -3.6 16.6 -3C17.6 -3 18.4 -2.8 19 -2.6C17.8 -1.8 16.2 -1.4 14.8 -1.6Z',OC,0.1);
  s+='</g>';
  // head with horns, tusks, open jaw
  s+=`<g transform="translate(0.2 -2.1)">`
   +pth('M1.7 -1.5C0.6 -2.1 -0.9 -2 -2 -1.2L-3.2 -0.3L-1.7 -0.1C-0.7 0 0.4 -0.1 1.6 0.1Z',OL,0.12)
   +pth('M1.6 0.3C0.4 0.4 -1 0.6 -2.6 1.1L-1.2 1.3C0 1.6 1 1.3 1.9 0.9Z',OL,0.12)
   +`<path d="M-3 -0.2L-2.6 0.5L-2.2 -0.1M-2.3 0L-1.8 0.6L-1.4 0M-1.5 0L-1 0.5L-0.6 0" fill="${CM}" stroke="${INK}" stroke-width="0.06"/>`
   +pth('M-2.6 -0.3C-3.2 -1.4 -3.8 -1.2 -3.9 -2L-3 -1.5Z',CM,0.08)+pth('M-2.6 0.9C-3 1.8 -3.6 1.8 -3.8 2.4L-2.8 2Z',CM,0.08)
   +pth('M0.2 -1.6C-0.2 -3 0.6 -3.9 1.6 -4.2C1.2 -3.5 1.3 -2.7 1.9 -2Z',CM,0.1)+pth('M1 -1.5C1.4 -2.8 2.4 -3.4 3.4 -3.4C2.8 -2.8 2.8 -2.2 3.2 -1.4Z',CM,0.1)
   +`<path d="M1.6 -1.3C2.4 -1 3 -0.2 3 0.8" stroke="${INK}" stroke-width="0.1" fill="none"/>`
   +`<path d="M1.3 0.9C1.6 1.7 2.2 2.2 2.8 2.2C2.4 1.6 2.4 1.2 2.3 0.8Z" fill="${OC}" stroke="${INK}" stroke-width="0.07"/>`
   +eye(0.1,-0.7,0.24)+`</g>`;
  s+=wake(3,-0.1,5)+wake(9.5,-0.1,4)+wake(14.5,-0.2,4);
  return seaHatch(22,8,9).replace('<path','<g transform="translate(8 1)"><path')+'</g>'+s; }

function whale(){ // spouting monster-whale, head left
  const P=[[0,-1],[3,-2.4],[7,-2.6],[11,-1.6],[14,0.2],[16,-1.2],[17,-3.6]];
  const wf=t=>t<0.2?3.2+t*4:3.8*Math.pow(1-(t-0.2)/0.8,0.9)+0.12;
  const bd=body(P,wf,GR,{scales:0,hs:2,hl:1});
  const [cd,id]=clipTop(0.2);
  let s=cd+`<g clip-path="url(#${id})">`+bd.svg;
  // flukes
  s+=pth('M17 -3.6C17.6 -5 19 -5.8 20.2 -5.6C19.6 -4.8 19.4 -4.2 19.4 -3.6C20.2 -3.8 21 -3.4 21.4 -3C20 -2.2 18.4 -2.4 17 -2.8Z',GR,0.11);
  // barnacles & furrows
  let f=''; for(let i=0;i<7;i++) f+=`M${f2(0.8+i*0.5)} ${f2(-0.2+i*0.28)}q1.6 0.4 3.6 0.1`; s+=`<path d="${f}" fill="none" stroke="${INK}" stroke-width="0.06" opacity="0.6"/>`;
  s+=pth('M-0.3 -0.3C1 0.5 3 0.9 5 0.7',null,0.1)+eye(1.4,-1.3,0.26)+`<path d="M5.4 -3.2l0.5 -0.5l0.5 0.4l0.5 -0.5M8 -3.3l0.5 -0.5l0.5 0.4" stroke="${INK}" stroke-width="0.06" fill="none"/>`;
  s+=pth('M5.8 0.4C6.2 1.8 7 2.4 8.4 2.6C8.4 1.6 8.2 0.8 7.6 0Z',GR,0.1)+'</g>';
  // twin water jets
  s+=`<path d="M3.4 -3.2C3 -5 2.2 -6 0.8 -6.8M3.4 -3.2C3.8 -5 4.8 -6 6.2 -6.5M3.4 -3.2l0 -3.4" fill="none" stroke="${BL}" stroke-width="0.16" stroke-linecap="round"/><path d="M0.9 -6.7l-0.3 0.6M6.2 -6.4l0.4 0.5M3.4 -6.6l0 -0.7" stroke="${BL}" stroke-width="0.11"/>`;
  s+=wake(3.5,-0.1,6)+wake(12,-0.1,6)+wake(18,-0.2,4);
  return seaHatch(26,8,2).replace('<path','<g transform="translate(10 1)"><path')+'</g>'+s; }

function kraken(){ let s='',tn=''; const [cd,id]=clipTop(2.2);
  const T=[[-2.4,0.2,-5.6,-1,-8,-0.6,-9.6,-2.4,-9.2,-4],[-1.6,0.8,-4.8,2,-7.2,2.4,-9,0.8,-10.6,1.4],[-0.6,1,-1.6,3.8,-3.4,4.6,-5.4,4.4,-6.4,3.2],[0.6,1,1.6,3.8,3.4,4.6,5.4,4.4,6.4,3.2],[1.6,0.8,4.8,2,7.2,2.4,9,0.8,10.6,1.4],[2.4,0.2,5.6,-1,8,-0.6,9.6,-2.4,9.2,-4]];
  for(const t of T){ const P=[[t[0],t[1]],[t[2],t[3]],[t[4],t[5]],[t[6],t[7]],[t[8],t[9]]];
    const b=body(P,u=>0.95*Math.pow(1-u,0.9)+0.1,OC,{hs:3,hl:0.6}); tn+=b.svg;
    let sk=''; for(let i=4;i<b.sp.length-4;i+=4){ const [nx,ny,w]=b.W[i]; sk+=`<circle cx="${f2(b.sp[i][0]-nx*w*0.45)}" cy="${f2(b.sp[i][1]-ny*w*0.45)}" r="${f2(Math.max(0.07,w*0.2))}" fill="${CM}" stroke="${INK}" stroke-width="0.04"/>`; } tn+=sk; }
  s=cd+`<g clip-path="url(#${id})">`+tn;
  // mantle
  s+=pth('M-3 0.9C-3.8 -3.4 -2.2 -6.6 0 -7.6C2.2 -6.6 3.8 -3.4 3 0.9C1.2 1.7 -1.2 1.7 -3 0.9Z',OC,0.14)
    +pth('M-3.4 -3.4C-5 -4.6 -5.4 -6 -5 -7L-2.6 -5.4Z',OC,0.1)+pth('M3.4 -3.4C5 -4.6 5.4 -6 5 -7L2.6 -5.4Z',OC,0.1)
    +`<path d="M-1.8 -5.6q1.8 -1.1 3.6 0M-2.2 -4q2.2 -1 4.4 0M-1.4 -6.6q1.4 -0.8 2.8 0" fill="none" stroke="${INK}" stroke-width="0.07" opacity="0.7"/>`
    +`<path d="M-2.8 -0.6L-1.6 -3M-2 0L-0.6 -3.4M2.8 -0.6L1.6 -3M2 0L0.6 -3.4M-1 0.5L0 -2.6M1 0.5L0 -2.6" stroke="${INK}" stroke-width="0.06" opacity="0.5"/>`
    +eye(-1.1,-2.3,0.45)+eye(1.1,-2.3,0.45)+`<path d="M-1.7 -3.1l1.2 0.5M1.7 -3.1l-1.2 0.5" stroke="${INK}" stroke-width="0.1"/>`;
  s+='</g>'+wake(-5,2.3,5)+wake(5,2.3,5)+wake(0,2.8,3);
  return seaHatch(24,8,7).replace('<path','<g transform="translate(0 2.5)"><path')+'</g>'+s; }

function ship(){ let s='';
  // hull
  s+=pth('M-4.4 -0.4C-4.2 1.2 -2.6 2 0 2.1C2.8 2.1 4.2 1.4 4.8 -0.5L5.6 -1.5L4.6 -1.5L-4 -1.4Z',BR,0.13);
  s+=`<path d="M-4.2 0.2C-2 0.7 2 0.7 4.6 0.1M-4.1 0.9C-1.8 1.3 2 1.3 4.2 0.8" stroke="${INK}" stroke-width="0.06" fill="none" opacity="0.7"/><path d="M-3.8 -0.2h0.5v0.45h-0.5zM-2.6 -0.2h0.5v0.45h-0.5zM-1.4 -0.2h0.5v0.45h-0.5zM-0.2 -0.2h0.5v0.45h-0.5zM1 -0.2h0.5v0.45h-0.5zM2.2 -0.2h0.5v0.45h-0.5z" fill="${INK}" opacity="0.8"/>`;
  s+=pth('M-4.2 -1.4L-4.5 -3.4L-1.8 -3.4L-1.6 -1.4Z',BR,0.12)+`<path d="M-3.9 -2.6h0.5v0.7h-0.5zM-3.1 -2.6h0.5v0.7h-0.5zM-2.3 -2.6h0.5v0.7h-0.5z" fill="${INK}" opacity="0.75"/>`+pth('M-4.6 -3.4H-1.7',null,0.1);
  s+=pth('M3 -1.5L3.1 -2.5L5 -2.4L5.2 -1.5Z',BR,0.1);
  // masts & rigging
  s+=`<path d="M0.4 -1.4V-9.6M2.7 -1.5V-7.4M-2.6 -3.3V-7" stroke="${INK}" stroke-width="0.14"/><path d="M0.4 -9.6L5.4 -2M0.4 -9.6L-4.4 -3.4M2.7 -7.4L5.4 -2.2M-2.6 -7L-4.4 -3.4M2.7 -7.4L0.4 -9" stroke="${INK}" stroke-width="0.04" opacity="0.75"/>`;
  // sails (bellied, cross emblem)
  const sail=(x,y,w,h,cross)=>pth(`M${x-w/2} ${y}Q${x} ${y+0.5} ${x+w/2} ${y}L${x+w/2-0.15} ${y+h}Q${x} ${y+h+0.6} ${x-w/2+0.15} ${y+h}Z`,CM,0.11)
    +`<path d="M${x-w/4} ${y+0.2}V${y+h+0.2}M${x} ${y+0.3}V${y+h+0.4}M${x+w/4} ${y+0.2}V${y+h+0.2}" stroke="${INK}" stroke-width="0.04" opacity="0.5"/>`
    +`<path d="M${x+w/2-0.1} ${y+0.1}L${x+w/2-0.25} ${y+h}L${x+w/6} ${y+h+0.3}Z" fill="${INK}" opacity="0.18"/>`
    +(cross?`<path d="M${x-0.12} ${y+h*0.2}h0.24v${h*0.6}h-0.24zM${x-w*0.2} ${y+h*0.42}h${w*0.4}v0.24h-${w*0.4}z" fill="#9C2A1E"/>`:'');
  s+=sail(0.4,-9.1,3.2,2.1,0)+sail(0.4,-6.7,4.8,3,1)+sail(2.7,-7,3.2,2.4,0)+sail(-2.6,-6.7,2.6,2.2,0);
  s+=pth('M-2.6 -3.4L-5.2 -4.2L-2.6 -3.6Z',CM,0.08);
  // pennants
  s+=pth('M0.4 -9.6L-1.4 -10.2L-0.4 -9.7L-1.5 -9.3Z',CR_,0.07)+pth('M2.7 -7.4L1.3 -7.9L2 -7.5L1.2 -7.2Z',BL,0.07)+pth('M-2.6 -7L-3.8 -7.4L-3.1 -7.1L-3.8 -6.8Z',CR_,0.07);
  s+=wake(0,2.2,9)+wake(-1,2.7,6);
  return seaHatch(14,5,11).replace('<path','<g transform="translate(0 2.6)"><path')+'</g>'+s; }
const SEA_STUFF=[['serpent',64,142,-18,1.15,false],['kraken',198,54,0,1.25,false],['whale',55,190,-2,1.0,false],['beast',226,74,0,1.0,true],['ship',62,108,0,1.4,false],['ship',208,26,0,1.3,true],['ship',44,230,0,1.3,true],['ship',100,176,0,1.2,false]];
function seaStuff(){ let s=''; const F={serpent,kraken,whale,beast,ship};
  for(const [k,x,y,dx,sc,flip] of SEA_STUFF){ const [px,py]=P(x+dx,y); s+=`<g transform="translate(${f1(px)} ${f1(py)}) scale(${(S*sc*(flip?-1:1)).toFixed(3)} ${(S*sc).toFixed(3)})">${F[k]()}</g>`; }
  return s; }
const sea = seaStuff();


// ---- baked place names (world-anchored; independent of provinces)
const NAMES=[["MARE OCCIDUUM",68,181,70,3.2,0.4,"sea"],["SINUS AQUILONIS",207,64,-16,3.6,0.6,"sea"],["MARE TENEBRARUM",28,259,10,2.8,0.4,"sea"],["LACUS ARGENTEUS",252,241,-45,2.4,0.4,"sea"],["SINUS BOREUS",36,38,0,2.4,0.4,"sea"],["SEPTENTRIO",104,34,-12,6.0,1.4,"land"],["CAMPANIA MAGNA",146,142,20,7.0,1.6,"land"],["ORIENTIA",238,159,70,6.0,1.4,"land"],["AUSTRALIS",126,258,12,6.0,1.4,"land"],["MONTES FERREI",144,211,75,2.4,0.5,"land"]];
let names=''; NAMES.forEach(([t,cx,cy,a,fs,ls,k],i)=>{ const r=a*Math.PI/180, ca=Math.cos(r), sa=Math.sin(r), L=t.length*(fs*0.62+ls)*1.45, sag=L*0.03*(i%2?1:-1);
  const p0=P(cx-ca*L/2,cy-sa*L/2), p1=P(cx+ca*L/2,cy+sa*L/2), c=P(cx-sa*sag*2,cy+ca*sag*2);
  const sea=k==='sea', st=sea?('font-style="italic" font-weight="600" fill="#1F3F5A" fill-opacity="0.95" stroke="#DCE6E3" stroke-opacity="0.5" stroke-width="'+f1(fs*S*0.06)+'" paint-order="stroke"'):('font-weight="600" fill="#4A3220" fill-opacity="0.78" stroke="#EFE4C4" stroke-opacity="0.45" stroke-width="'+f1(fs*S*0.07)+'" paint-order="stroke"');
  names+=`<path id="nm${i}" d="M${f1(p0[0])} ${f1(p0[1])}Q${f1(c[0])} ${f1(c[1])} ${f1(p1[0])} ${f1(p1[1])}" fill="none"/><text font-family="Cormorant Garamond, Georgia, 'Times New Roman', serif" font-size="${f1(fs*S*(sea?1.15:1))}" letter-spacing="${f1(ls*S)}" ${st}><textPath href="#nm${i}" startOffset="50%" text-anchor="middle">${t}</textPath></text>`; });

const parch = `
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" filter="url(#mott)" opacity="0.28" style="mix-blend-mode:multiply"/>
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" filter="url(#fibre)" opacity="0.11" style="mix-blend-mode:multiply"/>
<g transform="rotate(90)"><rect x="${TY}" y="${-(TX+BW)}" width="${BH}" height="${BW}" filter="url(#fibre2)" opacity="0.07" style="mix-blend-mode:multiply"/></g>`;

const G = `
<svg xmlns="http://www.w3.org/2000/svg" width="${BW}" height="${BH}" viewBox="${TX} ${TY} ${BW} ${BH}">
<defs><pattern id="rough" width="9" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-20)"><path d="M1 2L4 1M5 5L8 4M0 6L2 5.5" stroke="#4A3A24" stroke-width="0.6" fill="none" opacity="0.45"/></pattern>
<radialGradient id="tbl" cx="12%" cy="90%" r="115%"><stop offset="0" stop-color="#8A6034" stop-opacity="0.55"/><stop offset="0.45" stop-color="#5A3D20" stop-opacity="0.15"/><stop offset="1" stop-color="#0E0A06" stop-opacity="0.75"/></radialGradient>
<filter id="woodA" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.075" numOctaves="4" seed="12"/><feColorMatrix values="0 0 0 0 0.10  0 0 0 0 0.055  0 0 0 0 0.02  2.2 0 0 0 -0.85"/></filter>
<filter id="woodB" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.007 0.22" numOctaves="2" seed="31"/><feColorMatrix values="0 0 0 0 0.62  0 0 0 0 0.42  0 0 0 0 0.22  1.8 0 0 0 -0.95"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="4"/><feColorMatrix type="saturate" values="0"/></filter>
<radialGradient id="lite" cx="14%" cy="86%" r="105%"><stop offset="0" stop-color="#FFF1CF" stop-opacity="0.30"/><stop offset="0.5" stop-color="#FFF1CF" stop-opacity="0"/><stop offset="1" stop-color="#1B130A" stop-opacity="0.34"/></radialGradient>
<filter id="raise" x="-8%" y="-8%" width="116%" height="120%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.6" flood-color="#2A1E10" flood-opacity="0.40"/></filter>
<filter id="fray" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="9" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3.4"/></filter>
<filter id="sh" x="-8%" y="-8%" width="116%" height="116%"><feDropShadow dx="7" dy="-6" stdDeviation="9" flood-color="#000" flood-opacity="0.5" result="a"/><feDropShadow in="SourceGraphic" dx="1.6" dy="-1.4" stdDeviation="1.2" flood-color="#000" flood-opacity="0.55" result="b"/><feMerge><feMergeNode in="a"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>

<filter id="blur14" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="blur6" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="blur3" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="blur1" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feGaussianBlur stdDeviation="1"/></filter>
<filter id="mott" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.0065*NK).toFixed(6)}" numOctaves="4" seed="11"/><feColorMatrix values="0 0 0 0 0.48  0 0 0 0 0.33  0 0 0 0 0.13  2.4 0 0 0 -0.95"/></filter>
<filter id="fibre" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.55 0.025" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 0.40  0 0 0 0 0.27  0 0 0 0 0.12  2.6 0 0 0 -1.05"/></filter>
<filter id="fibre2" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7 0.03" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0.40  0 0 0 0 0.27  0 0 0 0 0.12  2.6 0 0 0 -1.1"/></filter>
<linearGradient id="foldL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4A3010" stop-opacity="0"/><stop offset="1" stop-color="#4A3010" stop-opacity="0.13"/></linearGradient>
<linearGradient id="foldR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFF6DC" stop-opacity="0.20"/><stop offset="1" stop-color="#FFF6DC" stop-opacity="0"/></linearGradient>
<linearGradient id="foldT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3010" stop-opacity="0"/><stop offset="1" stop-color="#4A3010" stop-opacity="0.13"/></linearGradient>
<linearGradient id="foldB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6DC" stop-opacity="0.20"/><stop offset="1" stop-color="#FFF6DC" stop-opacity="0"/></linearGradient>
<linearGradient id="brassG" x1="0.1" y1="0.95" x2="0.9" y2="0.05"><stop offset="0" stop-color="#FFF0B8"/><stop offset=".35" stop-color="#D9AB48"/><stop offset=".7" stop-color="#9A6E22"/><stop offset="1" stop-color="#5E4012"/></linearGradient>
<radialGradient id="brassSpec" cx="32%" cy="74%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity="0.30"/><stop offset=".4" stop-color="#fff" stop-opacity="0.04"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<filter id="wsh" x="-40%" y="-40%" width="200%" height="200%"><feDropShadow dx="5" dy="-6" stdDeviation="4" flood-color="#000" flood-opacity="0.5"/></filter>

<filter id="ink" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="17" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4.5" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="washf" filterUnits="userSpaceOnUse" x="${TX}" y="${TY}" width="${BW}" height="${BH}"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="21" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="G" yChannelSelector="B" result="d"/><feTurbulence type="fractalNoise" baseFrequency="0.02 0.03" numOctaves="3" seed="5" result="n2"/><feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.8 0 0 0 -0.05" result="a"/><feComposite in="d" in2="a" operator="in"/></filter>
<filter id="seablot" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.011*NK).toFixed(6)}" numOctaves="4" seed="31"/><feColorMatrix values="0 0 0 0 0.20  0 0 0 0 0.45  0 0 0 0 0.62  2.6 0 0 0 -1.0"/></filter>
<filter id="landblot" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(0.014*NK).toFixed(6)}" numOctaves="4" seed="41"/><feColorMatrix values="0 0 0 0 0.55  0 0 0 0 0.40  0 0 0 0 0.16  2.4 0 0 0 -0.95"/></filter>

<clipPath id="sheet"><path d="${SHEETD}"/></clipPath>
<clipPath id="land"><path d="${landD}" clip-rule="evenodd"/></clipPath>
</defs>
<g>
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" fill="${PALT.sheet}"/>
<g filter="url(#ink)">
${ripples}
<path d="${coastD}" fill="none" stroke="#4F86A6" stroke-width="12" stroke-linejoin="round" opacity="0.24" filter="url(#blur3)"/>
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" filter="url(#seablot)" opacity="0.55" style="mix-blend-mode:multiply"/>
${sea}
<path d="${landD}" fill="${PALT.land}" fill-rule="evenodd"/>
<g clip-path="url(#land)">
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" filter="url(#landblot)" opacity="0.50" style="mix-blend-mode:multiply"/>
<path d="${coastD}" fill="none" stroke="#8A6A34" stroke-width="16" stroke-linejoin="round" opacity="0.26" filter="url(#blur3)"/>
</g>
</g>
<g clip-path="url(#land)"><g filter="url(#washf)">${terr}</g></g>
<g filter="url(#ink)">
<g clip-path="url(#land)">${mfoot}${mt}</g>
<path d="${coastD}" fill="none" stroke="${PALT.coast}" stroke-width="3.4" stroke-linejoin="round" opacity="0.18" filter="url(#blur1)"/>
<path d="${coastD}" fill="none" stroke="${PALT.coast}" stroke-width="1.4" stroke-linejoin="miter" stroke-miterlimit="3"/>
<path d="${coastD}" fill="none" stroke="${PALT.coast}" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="46 20 28 34 60 16" opacity="0.65"/>
${rivers}
</g>
${letters}${marks}<g>${names}</g>
${parch}
<rect x="${TX}" y="${TY}" width="${BW}" height="${BH}" filter="url(#grain)" opacity="0.07" style="mix-blend-mode:multiply"/>
</g>
</svg>`;
document.getElementById('b').innerHTML = G;
document.title = 'ready';
