/* SPDX-License-Identifier: AGPL-3.0-only — © 2026 BridgEnzo */
/*
 * Échantillons 3D (WebGL 2, sans dépendance).
 *
 * Chaque roche est un volume : la forme est un solide taillé (intersection de
 * plans, arrondie et érodée par du bruit) et la matière est calculée en tout
 * point de l'espace. On peut donc scier l'échantillon : l'intérieur existe.
 * Tout est déduit du champ `tex` de la fiche (le même que js/texture.js) et de
 * l'identifiant (graine) ; `FORMES` et `REGLAGES` affinent certaines roches.
 *
 *   const s = Specimen.create(canvas);   // null si WebGL 2 est indisponible
 *   s.load(roche);
 *   s.draw({ rot, cut, wet, lens });
 */
(function () {
  'use strict';

  const KINDS = ['grenu', 'porphyre', 'fin', 'verre', 'bulles', 'clastes', 'sable', 'lite', 'folie', 'rubane',
    'coquilles', 'oolithes', 'sucre', 'charbon', 'terreux', 'spinifex'];

  // Forme de l'échantillon : bloc (défaut), plaque, prisme, cube, galet, eclat
  const FORMES = {
    basalte: 'prisme', phonolite: 'plaque', ardoise: 'plaque', phyllade: 'plaque', micaschiste: 'plaque', schistebleu: 'plaque',
    argilite: 'plaque', halite: 'cube', obsidienne: 'eclat', silex: 'eclat', ponce: 'galet', scorie: 'galet', craie: 'galet',
    diatomite: 'galet', loess: 'galet', argile: 'galet', bauxite: 'galet', laterite: 'galet', steatite: 'galet', gypse: 'plaque', lignite: 'plaque'
  };
  // rough : relief de la cassure ; gloss : brillance ; round : arrondi des arêtes
  const REGLAGES = {
    grenu: { rough: 0.05, gloss: 0.45, round: 0.05 }, porphyre: { rough: 0.045, gloss: 0.2, round: 0.05 }, fin: { rough: 0.035, gloss: 0.18, round: 0.05 },
    verre: { rough: 0.006, gloss: 1, round: 0.012 }, bulles: { rough: 0.055, gloss: 0.12, round: 0.2 }, clastes: { rough: 0.05, gloss: 0.18, round: 0.09 },
    sable: { rough: 0.04, gloss: 0.1, round: 0.08 }, lite: { rough: 0.05, gloss: 0.2, round: 0.05 }, folie: { rough: 0.05, gloss: 0.5, round: 0.03 },
    rubane: { rough: 0.045, gloss: 0.4, round: 0.05 }, coquilles: { rough: 0.05, gloss: 0.15, round: 0.08 }, oolithes: { rough: 0.05, gloss: 0.12, round: 0.1 },
    sucre: { rough: 0.04, gloss: 0.5, round: 0.05 }, charbon: { rough: 0.05, gloss: 0.8, round: 0.02 }, terreux: { rough: 0.05, gloss: 0.04, round: 0.14 },
    spinifex: { rough: 0.045, gloss: 0.3, round: 0.05 }
  };

  const VERT = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

  const FRAG = `
  precision highp float; precision highp int; precision highp sampler3D;
  uniform vec2 uRes, uShift; uniform vec4 uGround; uniform mat3 uRot; uniform vec4 uPl[14]; uniform float uK, uRough, uGloss, uStrat, uScoop, uCut, uWet, uZoom, uShadow;
  uniform vec3 uBase, uPal[6], uP, uP2, uExtra; uniform int uN; uniform float uF, uSeed; uniform vec4 uOpt; uniform vec4 uLens;
  uniform sampler3D uNoise;
  out vec4 o;

  vec4 nz(vec3 p){ return texture(uNoise, p/16.); }                 // bruit lisse, 1 unité = 4 mailles
  vec4 nzs(vec3 p){ vec3 x=p*4.-.5, i=floor(x), f=x-i; f=f*f*(3.-2.*f); return texture(uNoise,(i+f+.5)/64.); } // variante sans cassures
  float fbm(vec3 p){ return nzs(p).x*.55 + nz(p*2.1+3.1).y*.28 + nz(p*4.3+7.7).z*.17; }
  uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
  vec3 h3(vec3 c){ return vec3(pcg(uvec3(ivec3(floor(c))+4096)))*(1./4294967295.); }

  struct Vor { float f1, f2; vec3 d; vec3 id; };
  Vor vor(vec3 p, float jit){
    vec3 b=floor(p), f=p-b; Vor v; v.f1=9.; v.f2=9.; v.d=vec3(0); v.id=vec3(0);
    for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
      vec3 g=vec3(i,j,k), r=g+.5+(h3(b+g)-.5)*jit-f; float d=dot(r,r);
      if(d<v.f1){v.f2=v.f1;v.f1=d;v.d=r;v.id=b+g;} else if(d<v.f2)v.f2=d; }
    v.f1=sqrt(v.f1); v.f2=sqrt(v.f2); return v; }
  vec3 pal(float h){ return uPal[clamp(int(h*float(uN)),0,uN-1)]; }
  vec3 pals(float h){ float x=clamp(h,0.,1.)*float(uN-1); int i=int(x); return mix(uPal[i],uPal[min(i+1,uN-1)],smoothstep(0.,1.,x-float(i))); }
  mat3 rotOf(vec3 h){ vec3 z=normalize(h*2.-1.+.001), x=normalize(cross(z,vec3(.31,.94,.13))); return mat3(x,cross(z,x),z); }

  const vec3 CN = vec3(.196,.294,.935);
  float smax(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
  float solid(vec3 p){
    float d=-9.; for(int i=0;i<14;i++) d=smax(d,dot(p,uPl[i].xyz)-uPl[i].w,uK);
    if(d<.25){
      if(uScoop>0.) for(int i=0;i<5;i++){ vec3 n=uPl[i*2].xyz; float r=.75+.12*float(i); d=smax(d, r-length(p-n*(uPl[i*2].w+r-uScoop)-cross(n,vec3(.2,.1,.3))), .02); }
      vec3 q=p+uSeed; vec3 s=mix(vec3(1),vec3(.35,3.2,.35),uStrat);
      d+= (.5-fbm(q*s*2.2))*uRough*2.6 + (.5-nz(q*s*8.).x)*uRough*.24;
    }
    return d; }
  float map(vec3 p){ return max(solid(p), dot(p,CN)-uCut); }

  // Matière : couleur, brillance, perturbation de la normale
  void mat(vec3 p, vec3 rd, float depth, float cut, out vec3 col, inout float gl, inout vec3 bn, inout float ao){
    vec3 q=p+uSeed, w=(nz(q*2.5).xyz-.5);
    float fine=nz(q*22.).x, grit=nz(q*47.).y;
    float rl=1.-cut*.85;                     // une face sciée n'a plus de relief
    col=uBase;
#if KIND==0
    Vor v; vec3 h;
    if(uOpt.x>.5){ vec3 c=q*1.45, r=fract(c); v.id=floor(c); h=h3(v.id); vec3 e=min(r,1.-r); float b=min(e.x,min(e.y,e.z));
      col=mix(pals(h.x),uBase,.5)*(.9+.2*nz(q*2.).x); col*=mix(.8,1.,smoothstep(0.,.018,b)); col=mix(col,vec3(.8),smoothstep(.6,.8,nz(q*5.).y)*.35); bn+=(h-.5)*.2*rl; gl=1.; }
    else { v=vor((q+w*.10)*uF,.95); h=h3(v.id+17.); col=pal(h.x);
      float lum=dot(col,vec3(.33)); col=mix(col,uBase,.16); col*=.82+.3*h.y+.16*(fine-.5); col=mix(col,col*.55,(1.-smoothstep(.0,.09,v.f2-v.f1))*.5);
      bn+=(h-.5)*(.5*rl+.05); gl*= lum<.06?1.5:(.5+h.z); 
      float cl=nz(q*vec3(6.,38.,6.)+h*9.).x; col*=1.+(cl-.5)*.25*step(.4,h.y); }
#elif KIND==1
    col=mix(pal(nz(q*13.).x*.5+nz(q*29.).y*.5),uBase,.45)*(.82+.36*grit);
    vec3 c=q*uF; Vor v=vor(c,.8); vec3 h=h3(v.id+5.); vec3 b=abs(v.d*rotOf(h3(v.id+31.)));
    vec3 sz=vec3(.42,.2,.13)*(.35+.75*h.x); float in1=max(max(b.x-sz.x,b.y-sz.y),b.z-sz.z);
    if(h.y<.85&&in1<0.){ col=mix(uP,uP2,step(.62,h.z)); col*=.86+.22*fine; col*=mix(.72,1.,smoothstep(0.,.03,-in1)); gl=.75; bn+=(h-.5)*.6*rl; }
#elif KIND==2
    col=mix(pal(nz(q*15.).x*.6+nz(q*31.).y*.4),uBase,.55)*(.9+.2*grit);
    if(uOpt.x>0.){ Vor v=vor(q*7.,.9); vec3 h=h3(v.id+3.); float r=.36*h.x*h.x;
      if(v.f1<r){ if(h.y<.62){ vec3 e=v.d; float b=dot(e,rd); float t=b+sqrt(max(0.,b*b+r*r-dot(e,e))); vec3 x=rd*t-e; bn=-normalize(x)*1.6; ao*=.45; col*=.6; }
        else { col=uPal[uN-1]*(.8+.5*fine); gl=1.; bn+=(h-.5)*.5*rl; } } }
    if(uOpt.y>.5){ float L=nz(vec3(q.x*.7,q.y*15.,q.z*.7)).x; col*=.8+.42*L; gl+=.12; }
    if(uOpt.z>.5){ vec3 c=q*vec3(1.7,2.4,1.7)+w*.35; Vor v=vor(c,.7); vec3 h=h3(v.id+9.); float r=.14+.2*h.x; float dd=v.f1-r;
      if(h.y<.5){ if(dd<0.){ col=uExtra*(.7+.5*fine); gl=1.; } else if(dd<.035) col=vec3(.86,.85,.8); } }
    if(uOpt.w>.5){ Vor v=vor(q*6.5,.9); float r=.28+.14*h3(v.id).x; col=mix(uExtra*1.1,col,smoothstep(r-.08,r+.05,v.f1)); gl=max(gl,.3); }
#elif KIND==3
    col=mix(uBase,uPal[0],nz(q*vec3(1.,3.,1.)).x*.7); 
    float fl=nz(vec3(q.x*.6,q.y*9.+w.x*3.,q.z*.6)).y; col=mix(col,uPal[1]*.45,smoothstep(.55,.8,fl)*.35);
    vec3 cc=p-vec3(.55,.7,.75); float r=length(cc); bn+=normalize(cc)*sin(r*34.+w.x*5.)*.055*rl*smoothstep(1.7,.4,r); 
    if(uOpt.x>.5){ float m=smoothstep(.075,.055,depth+(fine-.5)*.03+(w.x)*.05)*smoothstep(.0,.05,dot(p,normalize(vec3(-.7,.45,-.35)))-.12+w.y*.25); col=mix(col+.05*(nz(q*4.).z),uExtra*(.82+.25*fine),m); gl=mix(.75,.02,m); 
      col=mix(col,uPal[1],(1.-m)*smoothstep(.62,.72,nz(q*5.).x)*.6); }
#elif KIND==4
    col=mix(uBase,uPal[uN-1],nz(q*7.).x*.45)*(.8+.35*grit);
    vec3 st=uOpt.x>.5?vec3(.55,2.4,1.7):vec3(1.); 
    for(int k=0;k<3;k++){ float F=uF*(k==0?.55:k==1?1.15:2.4); vec3 c=(q+float(k)*3.7+w*.06)*F*st; Vor v=vor(c,.85); vec3 h=h3(v.id+float(k)); float r=.28+.27*h.x;
      if(v.f1<r&&h.y<.92){ vec3 R=normalize(rd*st); float b=dot(v.d,R); float t=b+sqrt(max(0.,b*b+r*r-v.f1*v.f1)); vec3 x=R*t-v.d; bn=-normalize(x)*1.7; float dp=t/(2.*r);
        ao*=mix(.85,.3,dp); col=mix(col,uPal[0]*.8,.55*dp)*mix(1.,.34,smoothstep(.0,.75,dp)); break; } }
#elif KIND==5
    col=uBase*(.72+.5*grit)*(.85+.3*fine); 
    vec3 st=uOpt.y>.5?vec3(.5,3.6,.5):vec3(1.); bool hit=false;
    for(int k=0;k<2;k++){ if(hit) break; float F=uF*(k==0?1.:2.3); vec3 c=(q+float(k)*5.3+w*(uOpt.x>.5?.05:.13))*F*st; Vor v=vor(c,.72); vec3 h=h3(v.id+float(k)*7.); float e;
      if(uOpt.x>.5) e=(v.f2-v.f1)-.10-.22*h.z; else { vec3 t=v.d*rotOf(h3(v.id+41.)); e=(.33+.2*h.z)-length(t*vec3(.8,1.05,1.3)); }
      if(e>0.&&h.y<.9){ hit=true; vec3 pc=pal(h.x); col=pc*(.82+.3*nz(q*vec3(11.,16.,11.)+h*7.).x)*(.93+.14*grit); col*=mix(.62,1.,smoothstep(0.,.07,e)); 
        bn+=(-v.d*(uOpt.x>.5?.0:1.5)+(uOpt.x>.5?(h-.5)*.7:vec3(0)))*rl*st.x; gl+=.12*h.x; } }
#elif KIND==6
    Vor v=vor(q*uF,.95); vec3 h=h3(v.id+2.); col=mix(pal(h.x),uBase,.25)*(.78+.35*h.y); col*=mix(.7,1.,smoothstep(0.,.16,v.f2-v.f1)); bn+=(h-.5)*.55*rl; gl+=step(.9,h.z)*.7;
    float L=nz(vec3(q.x*.5,q.y*4.5+(uOpt.x>.5?q.x*1.7:0.),q.z*.5)).x; col*=.78+.44*L; if(uOpt.x>.5) col=mix(col,col*vec3(1.06,.86,.66),smoothstep(.5,.75,L));
#elif KIND==7
    float y=q.y+((nzs(q*2.5).x-.5)*.5+(nzs(q*.9).y-.5)*1.6)*.16*uOpt.x; float Y=y*uF*1.7; float a=nz(vec3(3.3,Y*.35,1.7)).x*3.+Y; float id=floor(a), fr=fract(a); 
    vec3 h=h3(vec3(id,7.,3.)), hb=h3(vec3(id+1.,7.,3.)); col=mix(mix(pal(h.x),uBase,.25)*(.86+.28*h.y),mix(pal(hb.x),uBase,.25)*(.86+.28*hb.y),smoothstep(.72,1.,fr)); if(uOpt.x<.5) col=mix(col,uBase,.65*smoothstep(.7,.97,abs(normalize(cross(dFdx(p),dFdy(p))).y))*rl); col*=.84+.2*fine+.14*grit; gl*=.5+h.z*.9;
    if(uOpt.y>.5){ Vor v=vor((q+w*.1)*vec3(4.,13.,4.),.9); vec3 g=h3(v.id); if(v.f1<.42*g.x){ ao*=.42; col*=.62; bn+=v.d*2.; } }
    if(uOpt.z>.5){ Vor v=vor(q*vec3(2.6,8.5,3.4),.8); vec3 g=h3(v.id); float r=.18+.22*g.x; if(v.f1<r&&g.y<.75){ col=uExtra*(.86+.2*fine)*mix(.75,1.,smoothstep(0.,.08,r-v.f1)); gl=.6; } }
#elif KIND==8
    float y=q.y+(uOpt.x>.5?0.:.05)*sin(q.x*7.+w.y*4.+q.z*2.)+w.x*.03; float l=nz(vec3(q.x*1.1,y*(uOpt.x>.5?34.:20.),q.z*1.1)).x, l2=nz(vec3(q.x*3.,y*46.,q.z*3.)).y;
    float top=smoothstep(.75,.97,abs(normalize(cross(dFdx(p),dFdy(p))).y))*rl;
    col=mix(uBase,pals(l*1.5-.25),mix(.8,.16,top))*mix(.72+.5*l2,.86+.2*nz(q*9.).x+.08*grit,top); float mic=nz(q*30.).z; 
    gl=mix(gl*.45,gl*1.1+uOpt.y*.5*mic,top); bn+=(nz(q*vec3(12.,3.,12.)).xyz-.5)*(.35+.9*uOpt.y*mic)*top*rl; bn.y+=(l2-.5)*.9*(1.-top)*rl;
    if(uOpt.z>.5){ Vor v=vor(q*4.6,.85); vec3 h=h3(v.id+1.); float r=.13+.17*h.x; if(v.f1<r&&h.y<.7){ col=uExtra*(.75+.6*fine)*mix(.6,1.,smoothstep(0.,.05,r-v.f1)); bn=-v.d/r*1.1*rl; gl=1.2; } }
    if(uOpt.w>.5){ Vor v=vor(q*vec3(9.,26.,11.),.9); vec3 h=h3(v.id); if(v.f1<.38*h.x+.08){ col=mix(col,uPal[2],.8)*(.8+.3*fine); gl=.6; } }
#elif KIND==9
    float ch=uOpt.x; vec3 z=q; z+=ch*(nzs(q*.8).xyz-.5)*1.1; float y=z.y+(nzs(q*2.5).y-.5)*.1+ch*.12*sin(z.x*6.+z.z*3.); float a=y*uF*1.25+2.2*nzs(vec3(q.x*.4,y*2.,q.z*.4)).x; 
    float s=.5+.5*sin(a*6.283); float wd=nz(vec3(floor(a)*3.7,1.,2.)).x; float m=smoothstep(wd-.12,wd+.12,s*.9);
    Vor v=vor((q+w*.05)*vec3(15.,20.,15.),.9); vec3 h=h3(v.id+4.); vec3 lt=mix(uPal[0],h.x<.35?uPal[2]:uPal[uN-1],.6), dk=mix(uPal[1],uPal[3],step(.5,h.x)); 
    col=mix(lt,dk,step(.5,m+(h.y-.5)*.7)); col*=.8+.28*h.z+.14*(fine-.5); bn+=(h-.5)*(.5*rl+.04); gl*=.5+h.z;
#elif KIND==10
    col=mix(uBase,pal(nz(q*9.).x),.35)*(.78+.3*grit+.14*fine); 
    int kk=uOpt.x>.5?1:3; for(int k=0;k<kk;k++){ float F=uOpt.x>.5?2.6:(k==0?3.:k==1?4.6:7.5); vec3 c=(q+float(k)*2.9)*F; Vor v=vor(c,.8); vec3 h=h3(v.id+float(k)*5.); if(uOpt.x>.5&&h.y>.42) continue;
      vec3 t=v.d*rotOf(h3(v.id+61.)); float R=.34+.16*h.x; float s=abs(length(t*vec3(1.,1.,1.7))-R); float th=.055+.03*h.z; float rib=.5+.5*sin(atan(t.y,t.x)*22.);
      if(t.z>-.08&&s<th){ col=pal(h.z)*(1.02+.16*rib)*mix(.62,1.,smoothstep(0.,.03,th-s)); gl=.5; bn+=normalize(t)*.5*rl; break; } 
      else if(uOpt.x<.5&&t.z>-.08&&length(t*vec3(1.,1.,1.7))<R) col*=.8; }
#elif KIND==11
    Vor v=vor(q*uF,.6); vec3 h=h3(v.id+2.); float r=.4+.12*h.x; col=uBase*(.6+.4*grit); if(v.f1<r&&h.y<.93){ col=mix(pal(h.z),uBase,.15)*(.88+.18*sin(v.f1*38.)*step(.12,v.f1)); col*=mix(.66,1.,smoothstep(0.,.09,r-v.f1)); bn+=-v.d*1.9*rl; } 
    col*=.88+.24*nz(q*3.).x;
#elif KIND==12
    Vor v=vor((q+w*.05)*uF,.95); vec3 h=h3(v.id+8.); col=mix(pal(h.x),uBase,.35)*(.86+.2*h.y); col*=mix(.86,1.,smoothstep(0.,.12,v.f2-v.f1)); bn+=(h-.5)*(.5*rl+.03); gl*=.4+1.1*h.z*h.z; 
    col*=.88+.24*nz(q*1.6).y;
    if(uOpt.x>.5){ float a=abs(fbm(q*1.1+w*.35)-.5), b=abs(nz(q*1.9+9.+w*.8).y-.5); float ve=smoothstep(.034,.0,a)*1.2+.6*smoothstep(.03,.0,b)*nz(q*1.3).z; col=mix(col,uExtra*(.85+.2*fine),clamp(ve,0.,1.)*.8); }
    if(uOpt.y>.5){ float fb=nz(vec3(q.x*26.,q.y*1.1,q.z*26.)).x; col*=.84+.3*fb; bn+=(nz(vec3(q.x*20.,q.y,q.z*20.)).xyz-.5)*.8*rl; gl=.8; }
#elif KIND==13
    float a=q.y*11.+2.*nz(vec3(1.,q.y*5.,q.x*.6)).x; vec3 h=h3(vec3(floor(a),2.,5.)); col=mix(uBase,pal(h.x),.45)*(.7+.4*fine); gl=mix(.15,1.5,step(.45,h.y)); bn+=(nz(q*vec3(5.,14.,5.)).xyz-.5)*.6*rl; 
    float cl=nz(vec3(q.x*18.,1.,q.z*18.)).x; bn.xz+=(cl-.5)*step(.45,h.y)*.7*rl;
#elif KIND==14
    float m=fbm(q*2.2); col=mix(uBase,pal(clamp(m*1.6-.3,0.,.99)),.6)*(.84+.18*fine+.14*grit); 
    if(uOpt.x<.5){ Vor v=vor(q*8.,.9); vec3 h=h3(v.id); if(v.f1<.36*h.x){ col=pal(h.y)*(.8+.3*fine); col*=mix(.75,1.,smoothstep(0.,.06,.36*h.x-v.f1)); } }
    if(uOpt.y>.5){ gl=.45; col*=.85+.3*nz(q*vec3(3.,9.,3.)).x; }
#else
    col=mix(uBase,pal(fine),.35)*(.75+.4*grit); 
    for(int k=0;k<2;k++){ Vor v=vor((q+float(k)*4.1)*(k==0?1.7:2.6),.8); mat3 R=rotOf(h3(v.id+3.)); vec3 t=v.d*R; float a=t.x*9.+(t.y)*2.5; float ln=abs(fract(a+.3*w.x)-.5); float bl=smoothstep(.17,.09,ln); 
      vec3 h=h3(vec3(floor(a),v.id.xy)); col=mix(col,pal(h.x)*(.9+.5*h.y),bl*.8); gl+=bl*.2; bn+=R[0]*(ln-.2)*.8*bl*rl; }
#endif
  }

  vec3 env(vec3 r){ // studio : grande boîte à lumière en haut à gauche, liseré à droite, sol clair
    float k=smoothstep(.55,.95,dot(r,normalize(vec3(-.55,.75,.5)))); float s=smoothstep(.82,.97,dot(r,normalize(vec3(.95,.15,.1))));
    return vec3(1.)*k*2.4+vec3(.75,.85,1.)*s*1.1+mix(vec3(.10,.10,.11),vec3(.42,.45,.5),smoothstep(-.4,.9,r.y))*.6; }

  void main(){
    vec2 px=gl_FragCoord.xy; float mn=min(uRes.x,uRes.y); vec2 uv=(px*2.-uRes)/mn; float inL=0.;
    if(uLens.z>0.){ vec2 d=uv-uLens.xy; if(length(d)<uLens.z){ inL=1.; float e=length(d)/uLens.z; uv=uLens.xy+d/uLens.w*(1.+.25*e*e*e); } }
    uv=(uv-uShift)/uZoom;
    vec3 ro=vec3(0.,0.,5.), rd=normalize(vec3(uv*1.0,-4.1)); vec3 O=ro*uRot, D=rd*uRot; // uRot orthogonale : v*M = transpose(M)*v
    float b=dot(O,D), c=dot(O,O)-1.75*1.75, h=b*b-c; float t=-1.;
    vec2 g0=uv-uGround.xy; vec2 sh=g0/vec2(uGround.z*1.12,.17), s2=g0/vec2(uGround.z*.8,.07); float sd=uShadow*(exp(-dot(sh,sh)*1.6)*.36+exp(-dot(s2,s2)*1.4)*.34)*smoothstep(0.,.09,gl_FragCoord.y/uRes.y)*smoothstep(0.,.08,.5-abs(gl_FragCoord.x/uRes.x-.5));
    if(h>0.){ t=-b-sqrt(h); float tm=-b+sqrt(h); bool hit=false;
      for(int i=0;i<72;i++){ float d=map(O+D*t); if(d<.0011*t*.5){hit=true;break;} t+=d*.82; if(t>tm)break; }
      if(!hit) t=-1.; }
    if(t<0.){ o=vec4(0.,0.,0.,sd); if(inL>.5) o=mix(o,vec4(1),.10); return; }
    vec3 p=O+D*t; vec2 e=vec2(.0016,0.);
    vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
    float sol=solid(p); float cut=smoothstep(.004,.0,uCut-dot(p,CN))*step(sol,-.0025);
    if(cut>.5) n=CN;
    float ao=1.; if(cut<.5) for(int i=1;i<4;i++){ float s=.06*float(i); ao-=clamp((s-map(p+n*s))*1.5/float(i),0.,.3); }
    vec3 col, bn=vec3(0.); float gl=uGloss; mat(p,D,-sol,cut,col,gl,bn,ao);
    float lum=dot(col,vec3(.3,.6,.1));
    float wet=max(uWet,cut*.55); 
    float dust=(1.-wet)*.13; col=mix(col,vec3(lum)*1.05+.015,dust);
    col=mix(col,col*mix(vec3(.62),col/(max(max(col.r,col.g),max(col.b,.001))),.28),wet*.8);
    gl=mix(gl,max(gl,.95),wet); bn*=mix(1.,.45,wet);
    n=normalize(n+bn*.62); if(dot(n,D)>0.) n=normalize(n-D*dot(n,D)*1.05);
    vec3 N=uRot*n; vec3 V=-rd;
    vec3 L=normalize(vec3(-.55,.78,.62)); float nl=dot(N,L); float dif=max(0.,nl*.85+.15); 
    float sha=1.; { vec3 lo=L*uRot; float s=.05; if(cut<.5||true) for(int i=0;i<9;i++){ float d=map(p+n*.012+lo*s); sha=min(sha,.5+7.*d/s*.5); s+=clamp(d,.05,.2); if(sha<0.)break; } sha=smoothstep(0.,1.,clamp(sha,0.,1.)); }
    float rim=max(0.,dot(N,normalize(vec3(.95,.1,-.25))));
    vec3 lit=col*(vec3(1.05,1.02,.97)*1.75*dif*mix(.22,1.,sha)+mix(vec3(.30,.29,.28),vec3(.62,.66,.72),N.y*.5+.5)*ao*.62+vec3(.7,.8,1.)*rim*.4*ao);
    float F=.04+.96*pow(1.-max(0.,dot(N,V)),5.); vec3 R=reflect(rd,N); vec3 H=normalize(L+V); float g=clamp(gl,0.,1.3);
    float ex=mix(8.,130.,clamp(g,0.,1.)); lit+=pow(max(0.,dot(N,H)),ex)*g*g*.75*mix(.3,1.,sha); lit+=env(R)*F*g*(1.4)*ao;
    lit=mix(vec3(dot(lit,vec3(.3,.6,.1))),lit,.86); lit=lit*(1.+lit*.10)/(1.+lit*.62); lit=pow(max(lit,0.),vec3(1./2.2)); 
    float ed=clamp(1.-pow(1.-max(0.,dot(normalize(uRot*n),V)),14.)*.0,0.,1.);
    o=vec4(lit*ed,1.); if(inL>.5) o.rgb*=1.03;
  }`;

  /* ---------- Utilitaires ---------- */
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const lin = (hex) => [1, 3, 5].map((i) => Math.pow(parseInt((hex || '#888888').slice(i, i + 2), 16) / 255, 2.2));

  // Bruit : volume 64³ périodique (valeurs lissées, 4 canaux indépendants)
  let noiseData = null;
  function noise() {
    if (noiseData) return noiseData;
    const N = 64, R = rng(20240611), out = new Uint8Array(N * N * N * 4);
    for (let i = 0; i < out.length; i++) out[i] = R() * 256;
    // Le filtrage trilinéaire du GPU fait l'interpolation
    return (noiseData = out);
  }

  // Forme : 14 plans [nx, ny, nz, distance]
  function shape(rock) {
    const R = rng(hash(rock.id)), kind = FORMES[rock.id] || 'bloc', P = [];
    const add = (x, y, z, d) => { const l = Math.hypot(x, y, z); P.push([x / l, y / l, z / l, d]); };
    const j = (a) => (R() - 0.5) * a;
    if (kind === 'prisme') {
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + j(0.16) + 0.3; add(Math.cos(a), j(0.05), Math.sin(a), 0.66 + j(0.06)); }
      add(0.05, 1, 0.12, 0.98); add(j(0.2), -1, j(0.2), 0.95);
      add(0.7, 0.9, 0.5, 1.02); add(-0.8, 0.7, 0.3, 1.0);
    } else if (kind === 'cube') {
      add(1, 0.02, 0, 0.72); add(-1, 0, 0.02, 0.7); add(0, 1, 0.02, 0.66); add(0.02, -1, 0, 0.68); add(0, 0.02, 1, 0.7); add(0, 0, -1, 0.7);
      add(1, 1, 1, 1.06); add(-1, 1, 0.8, 1.13); add(1, -0.9, 0.7, 1.1);
    } else {
      const dims = kind === 'plaque' ? [1.12, 0.5, 0.92] : kind === 'galet' ? [1.0, 0.76, 0.84] : kind === 'eclat' ? [1.05, 0.74, 0.7] : [1.06, 0.82, 0.86];
      if (kind === 'plaque') { add(j(0.06), 1, j(0.06), 0.27); add(j(0.05), -1, j(0.05), 0.25); }
      else if (kind === 'bloc') { add(j(0.3), 1, j(0.3), 0.66 + j(0.06)); add(j(0.2), -1, j(0.2), 0.64); }
      const n = 14 - P.length;
      for (let i = 0; i < n; i++) {
        const y = kind === 'plaque' ? j(0.55) : 1 - 2 * (i + 0.5) / n + j(0.16), a = i * 2.39996 + j(0.7), s = Math.sqrt(Math.max(0, 1 - y * y));
        const v = [Math.cos(a) * s, y, Math.sin(a) * s];
        add(v[0], v[1], v[2], Math.hypot(v[0] * dims[0], v[1] * dims[1], v[2] * dims[2]) * (0.84 + R() * 0.13));
      }
    }
    while (P.length < 14) P.push([0, 1, 0, 9]);
    return { planes: P.slice(0, 14).flat(), kind };
  }

  // Encombrement à l'écran d'une forme orientée : [xmin, xmax, ymin, ymax]
  const DIRS = Array.from({ length: 320 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 320, a = i * 2.39996, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; });
  function hull(planes) {
    return DIRS.map((v) => { let r = 9; for (let i = 0; i < 56; i += 4) { const d = planes[i] * v[0] + planes[i + 1] * v[1] + planes[i + 2] * v[2]; if (d > 0.01) r = Math.min(r, planes[i + 3] / d); } return [v[0] * r, v[1] * r, v[2] * r]; });
  }
  function bounds(pts, m) {
    const b = [9, -9, 9, -9];
    for (const p of pts) {
      const k = 5 / (5 - (m[2] * p[0] + m[5] * p[1] + m[8] * p[2])) * 0.82, x = (m[0] * p[0] + m[3] * p[1] + m[6] * p[2]) * k, y = (m[1] * p[0] + m[4] * p[1] + m[7] * p[2]) * k;
      if (x < b[0]) b[0] = x; if (x > b[1]) b[1] = x; if (y < b[2]) b[2] = y; if (y > b[3]) b[3] = y;
    }
    return b;
  }

  function params(rock) {
    const t = rock.tex, k = t.k, c = t.c || ['#888888'], s = t.s || 4;
    const F = { grenu: 82 / s, porphyre: 3.6, bulles: 46 / s, clastes: 46 / s, sable: 48 / s * 1.5, lite: 34 / s, rubane: 26 / s, oolithes: 50 / s, sucre: 78 / s }[k] || 8;
    const o = [0, 0, 0, 0]; let extra = '#888888';
    if (k === 'grenu') o[0] = t.cube ? 1 : 0;
    if (k === 'fin') { o[0] = t.v || 0; o[1] = t.lines ? 1 : 0; o[2] = t.nod ? 1 : 0; o[3] = t.spots ? 1 : 0; extra = t.nod || t.spots || extra; }
    if (k === 'verre') { o[0] = t.cortex ? 1 : 0; extra = t.cortex || extra; }
    if (k === 'bulles') o[0] = t.long ? 1 : 0;
    if (k === 'clastes') { o[0] = t.ang ? 1 : 0; o[1] = t.flat ? 1 : 0; }
    if (k === 'sable') o[0] = t.lit ? 1 : 0;
    if (k === 'lite') { o[0] = t.w || 1; o[1] = t.holes ? 1 : 0; o[2] = t.eyes ? 1 : 0; extra = t.eyes || extra; }
    if (k === 'folie') { o[0] = t.flat ? 1 : 0; o[1] = t.sheen ? 1 : 0; o[2] = t.garnet ? 1 : 0; o[3] = t.grains ? 1 : 0; extra = t.garnet || extra; }
    if (k === 'rubane') o[0] = t.chaos ? 1 : 0;
    if (k === 'coquilles') o[0] = t.few ? 1 : 0;
    if (k === 'sucre') { o[0] = t.veins ? 1 : 0; o[1] = t.fibres ? 1 : 0; extra = t.veins || extra; }
    if (k === 'terreux') { o[0] = t.smooth ? 1 : 0; o[1] = t.sheen ? 1 : 0; }
    return { F: Math.min(F, 34), o, extra: lin(extra), base: lin(t.b), pal: c.slice(0, 6).map(lin), p: lin(t.p), p2: lin(t.p2) };
  }

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) return null;
    const progs = {}; let cur = null, U = null, rock = null, pts = null, fit = 1, mid = 0;
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, tx);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 64, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise());
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, a, v);
    gl.bindVertexArray(gl.createVertexArray());

    function program(k) {
      if (progs[k]) return progs[k];
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, '#version 300 es\n#define KIND ' + k + '\n' + FRAG]].forEach(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p['s' + t] = s; });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Shader : ' + (gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER]) || gl.getProgramInfoLog(p)));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
      return (progs[k] = { p, u });
    }

    const api = {
      canvas,
      load(r) {
        rock = r; const kind = r.tex.k, g = REGLAGES[kind], sh = shape(r), m = params(r);
        cur = program(KINDS.indexOf(kind)); U = cur.u; gl.useProgram(cur.p);
        const round = sh.kind === 'galet' ? 0.45 : sh.kind === 'cube' ? 0.03 : g.round;
        gl.uniform4fv(U.uPl, sh.planes); gl.uniform1f(U.uK, round);
        gl.uniform1f(U.uRough, sh.kind === 'cube' ? 0.008 : sh.kind === 'prisme' ? 0.022 : sh.kind === 'plaque' ? Math.min(g.rough, 0.03) : g.rough);
        gl.uniform1f(U.uGloss, r.tex.glossy ? 0.8 : g.gloss); gl.uniform1f(U.uStrat, kind === 'folie' ? 1 : kind === 'lite' || kind === 'charbon' ? 0.75 : 0);
        gl.uniform1f(U.uScoop, sh.kind === 'eclat' ? 0.1 : 0);
        gl.uniform3fv(U.uBase, m.base); gl.uniform1i(U.uN, m.pal.length); gl.uniform3fv(U.uPal, m.pal.concat(Array(6 - m.pal.length).fill([0, 0, 0])).flat());
        if (U.uP) gl.uniform3fv(U.uP, m.p); if (U.uP2) gl.uniform3fv(U.uP2, m.p2); if (U.uExtra) gl.uniform3fv(U.uExtra, m.extra);
        if (U.uF) gl.uniform1f(U.uF, m.F); if (U.uOpt) gl.uniform4fv(U.uOpt, m.o);
        gl.uniform1f(U.uSeed, 3 + (hash(r.id) % 900) / 100); gl.uniform1i(U.uNoise, 0);
        api.pose = Specimen.pose(sh.kind); api.kind = sh.kind;
        pts = hull(sh.planes); const b = bounds(pts, api.pose);
        fit = 1.54 / Math.max((b[1] - b[0]) * 0.86, b[3] - b[2]); mid = (b[2] + b[3]) / 2; // même taille apparente pour toutes
        return api;
      },
      draw(s) {
        if (!rock || gl.isContextLost()) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(U.uRes, canvas.width, canvas.height); const b = bounds(pts, s.rot), z = fit * (s.zoom || 1);
        gl.uniform2f(U.uShift, 0, (s.y || 0) - mid * z * 0.9); gl.uniform4f(U.uGround, (b[0] + b[1]) / 2 + 0.05, b[2] - 0.015, (b[1] - b[0]) / 2, 0);
        gl.uniformMatrix3fv(U.uRot, false, s.rot); gl.uniform1f(U.uCut, s.cut ? 1.15 - 1.15 * s.cut : 9); gl.uniform1f(U.uWet, s.wet || 0);
        gl.uniform1f(U.uZoom, z); gl.uniform1f(U.uShadow, s.shadow === undefined ? 1 : s.shadow);
        gl.uniform4fv(U.uLens, s.lens || [0, 0, 0, 1]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      // Vrai si le point (en pixels CSS, relatif au canvas) tombe sur la roche
      hit(x, y) {
        const k = canvas.width / canvas.clientWidth, b = new Uint8Array(4);
        gl.readPixels(Math.round(x * k), Math.round(canvas.height - y * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
        return b[3] > 200;
      },
      destroy() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
    };
    return api;
  }

  /* Matrices 3×3 (colonnes) */
  function mul(a, b) { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; }
  const rx = (a) => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)];
  const ry = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)];
  const rz = (a) => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];

  window.Specimen = {
    create, mul, rx, ry, rz,
    pose(kind) { return kind === 'plaque' ? mul(rz(-0.1), mul(rx(0.62), ry(-0.5))) : kind === 'prisme' ? mul(rz(-0.12), mul(rx(0.42), ry(-0.35))) : mul(rx(0.4), ry(-0.55)); }
  };
})();
