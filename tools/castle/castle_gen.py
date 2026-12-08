import math
def hull(c1,r1,c2,r2):
    dx,dy=c2[0]-c1[0],c2[1]-c1[1]; L=math.hypot(dx,dy)
    if L<=abs(r1-r2)+1e-6:
        c,r=(c1,r1) if r1>=r2 else (c2,r2)
        return 'M%.2f %.2f A%.2f %.2f 0 1 0 %.2f %.2f A%.2f %.2f 0 1 0 %.2f %.2f Z'%(c[0]-r,c[1],r,r,c[0]+r,c[1],r,r,c[0]-r,c[1])
    th=math.atan2(dy,dx); ph=math.acos((r1-r2)/L)
    def p(c,r,a): return (c[0]+r*math.cos(a),c[1]+r*math.sin(a))
    a1,a2=th+ph,th-ph
    P1,Q1=p(c1,r1,a1),p(c2,r2,a1); P2,Q2=p(c1,r1,a2),p(c2,r2,a2)
    L2=1 if ph>math.pi/2 else 0; L1=1-L2
    return 'M%.2f %.2f L%.2f %.2f A%.2f %.2f 0 %d 0 %.2f %.2f L%.2f %.2f A%.2f %.2f 0 %d 0 %.2f %.2f Z'%(P1[0],P1[1],Q1[0],Q1[1],r2,r2,L2,Q2[0],Q2[1],P2[0],P2[1],r1,r1,L1,P1[0],P1[1])
K=0.342; SX,SY=0.707,-0.667
CX=270; YG=330; R=150
def Z(z): return z*K
EDG='stroke="#0F1B33" stroke-opacity=".45" stroke-width=".8"'
def common():
    return '''<defs>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0035 0.035" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 0.30  0 0 0 0 0.22  0 0 0 0 0.14  2.6 0 0 0 -1.05"/></filter>
<filter id="bs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="b3" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.6"/></filter>
<filter id="bc" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>
<linearGradient id="bevb" x1="0.1" y1="0.95" x2="0.9" y2="0.05"><stop offset="0" stop-color="#C9D8EF"/><stop offset=".3" stop-color="#6F93C9"/><stop offset=".65" stop-color="#2B4C85"/><stop offset="1" stop-color="#0F1B33"/></linearGradient>
<linearGradient id="wlb" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3C68AE"/><stop offset=".45" stop-color="#2E5189"/><stop offset="1" stop-color="#101D36"/></linearGradient>
<radialGradient id="spec" cx="32%" cy="74%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity="0.30"/><stop offset=".35" stop-color="#fff" stop-opacity="0.05"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
'''
def ringmask(id,cx,cy,ri,ro,n=0,gw=0,rot=0):
    p='M%g %g A%g %g 0 1 1 %g %g A%g %g 0 1 1 %g %g Z M%g %g A%g %g 0 1 0 %g %g A%g %g 0 1 0 %g %g Z'%(cx,cy-ro,ro,ro,cx,cy+ro,ro,ro,cx,cy-ro,cx,cy-ri,ri,ri,cx,cy+ri,ri,ri,cx,cy-ri)
    g=''
    for k in range(n):
        g+='<rect x="%g" y="%g" width="%g" height="%g" transform="rotate(%g)"/>'%(-gw/2,-(ro+20),gw,ro+20-ri+1,rot+360.0*k/n)
    return '<mask id="%s" maskUnits="userSpaceOnUse" x="%g" y="%g" width="%g" height="%g"><path d="%s" fill="#fff" fill-rule="evenodd"/><g transform="translate(%g %g)" fill="#000">%s</g></mask>'%(id,cx-ro-30,cy-ro-30,2*ro+60,2*ro+60,p,cx,cy,g)
def wallpath(cx,r,yb,yt):
    return 'M%g %.2f V%.2f A%g %g 0 0 0 %g %.2f V%.2f A%g %g 0 0 1 %g %.2f Z'%(cx-r,yt,yb,r,r,cx+r,yb,yt,r,r,cx-r,yt)
def layer(id,m,cx,cy,ro,fill):
    return '<g id="%s"><g mask="url(#%s)"><rect x="%g" y="%g" width="%g" height="%g" fill="%s"/></g></g>'%(id,m,cx-ro,cy-ro,2*ro,2*ro,fill)
def topface(id,m,cx,cy,ro,bw,col='#4A74B8'):
    return ('<g id="%s"><g mask="url(#%s)"><circle cx="%g" cy="%g" r="%g" fill="url(#bevb)"/><circle cx="%g" cy="%g" r="%g" fill="%s"/>'
            '<rect x="%g" y="%g" width="%g" height="%g" filter="url(#grain)" opacity="0.4" transform="rotate(-14 %g %g)"/>'
            '<circle cx="%g" cy="%g" r="%g" fill="url(#spec)"/></g></g>')%(id,m,cx,cy,ro,cx,cy,ro-bw,col,cx-ro,cy-ro,2*ro,2*ro,cx,cy,cx,cy,ro)
def sweeps(id,dy0,dy1):
    s=''
    n=int(abs(dy1-dy0))+1
    for i in range(n+1):
        d=dy0+(dy1-dy0)*i/n
        s+='<use href="#%s" y="%.2f"/>'%(id,d)
    return s
def shadowcopies(id,sv,n=7,dy0=0):
    s=''
    for i in range(n+1):
        t=sv*i/n
        s+='<use href="#%s" x="%.2f" y="%.2f"/>'%(id,t*SX,dy0+t*SY)
    return s
def arch(x,yb,w,h,col='#0E1830'):
    r=w/2
    return 'M%.1f %.1f V%.1f A%.1f %.1f 0 0 1 %.1f %.1f V%.1f Z'%(x-r,yb,yb-h+r,r,r,x+r,yb-h+r,yb)

def optionA2():
    S=''; D=common()
    WZ=55; WALK=130; TOP=155; KZ=250; KT=275; KR=56
    YF=YG-Z(WZ)
    px=CX; py=YF+(-Z(KT-WZ))+4
    import math as _m
    x0=px+6.6; L=165; yt=py-100; N=28
    def yc(u): return 11*u*_m.sin(2*_m.pi*1.7*u)+6*u*u
    def hh(u): return 27*(1-0.18*u)
    top=[(x0+L*i/N, yt+27+yc(i/N)-hh(i/N)) for i in range(N+1)]
    def hb(u): return hh(u)+38*(1-0.3*u)
    bot=[(x0+L*i/N, yt+27+yc(i/N)+hb(i/N)) for i in range(N+1)]
    un=0.78; notch=(x0+L*un, yt+27+yc(un))
    P=top+[notch]+bot[::-1]
    PS=P                                   # shadow polygon: NOT updated (flag raised)
    EX=28
    ex=lambda u: EX*(1-0.18*u)
    top=[(x0+L*i/N, yt+27+yc(i/N)-hh(i/N)-ex(i/N)) for i in range(N+1)]
    nu=un; notch=(x0+L*nu, ((yt+27+yc(nu)-hh(nu)-ex(nu))+(yt+27+yc(nu)+hb(nu)))/2)
    P=top+[notch]+bot[::-1]
    print('PARAMS x0=%.3f yt=%.3f L=%g'%(x0,yt,L))
    D+=ringmask('mW',CX,YF,114,150)
    D+=ringmask('mP',CX,YF,114,150,8,54,22.5)
    D+=ringmask('mK',CX,YF,32,KR,6,24,30)
    D+=layer('Lw','mW',CX,YF,150,'url(#wlb)')+layer('Lp','mP',CX,YF,150,'url(#wlb)')+layer('Lk','mK',CX,YF,KR,'url(#wlb)')
    D+=topface('Tw','mW',CX,YF,150,8)+topface('Tp','mP',CX,YF,150,6)+topface('Tk','mK',CX,YF,KR,5)
    D+='<g id="Pk"><g mask="url(#mP)"><rect x="%g" y="%g" width="300" height="300" fill="#14100A"/></g></g>'%(CX-150,YF-150)
    D+='<g id="Pw"><g mask="url(#mW)"><rect x="%g" y="%g" width="300" height="300" fill="#14100A"/></g></g>'%(CX-150,YF-150)
    D+='<clipPath id="cf"><circle cx="%g" cy="%.2f" r="114"/></clipPath><clipPath id="cf2"><circle cx="%g" cy="%.2f" r="150"/></clipPath></defs>'%(CX,YF,CX,YF)
    sh=hull((CX,YG),R,(CX+TOP*SX,YG+TOP*SY),R)
    k1=(CX+WZ*SX,YG+WZ*SY); k2=(CX+KT*SX,YG+KT*SY)
    FS=0.35
    def gs(x,y):
        z=KT+FS*(py-y)/K
        return (x+SX*z, YG+SY*z)
    m0=gs(px,py); m1=gs(px,py-104)
    msh='<path d="M%.1f %.1f L%.1f %.1f" stroke="#14100A" stroke-width="13.2" stroke-linecap="round" fill="none"/>'%(m0[0],m0[1],m1[0],m1[1])
    fsh='<path d="M'+' L'.join('%.1f %.1f'%gs(*p) for p in PS)+' Z" fill="#14100A"/>'
    S+='<g opacity="0.34" filter="url(#bs)"><path d="%s" fill="#14100A"/><path d="%s" fill="#14100A"/>%s%s</g>'%(sh,hull(k1,KR,k2,KR),msh,fsh)
    S+='<circle cx="%.1f" cy="%.1f" r="150" fill="#14100A" opacity="0.6" filter="url(#bc)"/>'%(CX+4.5,YG-4.5)
    S+='<circle cx="%g" cy="%.2f" r="150" fill="#0F1B33"/><path d="%s" fill="url(#wlb)"/>'%(CX,YG,wallpath(CX,150,YG,YF))
    S+='<circle cx="%g" cy="%.2f" r="150" fill="#3F67A8"/><g clip-path="url(#cf2)"><rect x="%g" y="%.2f" width="300" height="300" filter="url(#grain)" opacity="0.45" transform="rotate(-14 %g %.2f)"/></g>'%(CX,YF,CX-150,YF-150,CX,YF)
    hw=TOP-WZ; hk=KZ+0-WZ+ (KT-KZ)
    kf=(CX+hk*SX,YF+hk*SY)
    S+='<g clip-path="url(#cf)"><g opacity="0.34" filter="url(#b3)"><g>%s</g><path d="%s" fill="#14100A"/></g></g>'%(shadowcopies('Pw',hw*1.0,10),hull((CX,YF),KR,kf,KR))
    dyW=-Z(WALK-WZ); dyM=-Z(TOP-WZ)
    S+=sweeps('Lw',0,dyW)+'<use href="#Tw" y="%.2f"/>'%dyW
    S+='<g transform="translate(0 %.2f)"><g mask="url(#mW)"><g opacity="0.45" filter="url(#bc)">%s</g></g></g>'%(dyW,shadowcopies('Pk',(TOP-WALK)*1.0,6))
    S+=sweeps('Lp',dyW,dyM)+'<use href="#Tp" y="%.2f"/>'%dyM
    gx=CX; gb=YG+150-1; gw=64; gh=52
    S+='<path d="%s" fill="#0E1830" stroke="#9FC0EE" stroke-opacity=".7" stroke-width="4"/>'%arch(gx,gb,gw+10,gh+5)
    S+='<path d="%s" fill="#0B1428"/>'%arch(gx,gb,gw,gh)
    yk1=YF-Z(KZ-WZ)
    S+='<path d="%s" fill="url(#wlb)" %s/>'%(wallpath(CX,KR,YF,yk1),EDG)
    S+='<circle cx="%g" cy="%.2f" r="%g" fill="url(#bevb)"/><circle cx="%g" cy="%.2f" r="%g" fill="#3F67A8"/>'%(CX,yk1,KR,CX,yk1,KR-12)
    dK=-Z(KZ-WZ); dKm=-Z(KT-WZ)
    S+=sweeps('Lk',dK,dKm)+'<use href="#Tk" y="%.2f"/>'%dKm
    S+='<path d="M%g %.1f V%.1f" stroke="#3A2A14" stroke-width="13.2" stroke-linecap="round"/>'%(px,py,py-104-EX)
    d='M'+' L'.join('%.1f %.1f'%p for p in P)+' Z'
    S+='<path d="%s" fill="#6F93C9"/>'%d
    S+='@ARMS@'
    for i in range(N):
        sl=yc((i+1)/N)-yc(i/N)
        op=max(0,min(.32,sl*0.5)) if sl>0 else 0
        hl=max(0,min(.25,-sl*0.4)) if sl<0 else 0
        q='%.1f %.1f L%.1f %.1f L%.1f %.1f L%.1f %.1f Z'%(top[i]+top[i+1]+bot[i+1]+bot[i])
        if (i+1)/N<=un:
            if op>0: S+='<path d="M%s" fill="#1F3A6B" opacity="%.2f"/>'%(q,op)
            if hl>0: S+='<path d="M%s" fill="#C9D8EF" opacity="%.2f"/>'%(q,hl)
    S+='<path d="%s" fill="none" stroke="#1F3A6B" stroke-width="1.8" stroke-linejoin="round"/>'%d
    return D,S
