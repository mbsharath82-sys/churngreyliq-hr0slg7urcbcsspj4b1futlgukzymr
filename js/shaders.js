/* Churnaut: all GLSL. Every render target is a single grey channel; the last pass writes vec3(c). */
(function () {
'use strict';
const H = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define TAU 6.2831853
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float dith(){return (hash(gl_FragCoord.xy)-.5)/255.;}
`;
const HV = H.replace(/float dith[^\n]*\n/, '');
const S = (window.CH.S = {});

/* studio softboxes, seen in every reflection on the site */
const ENV = `
uniform vec2 uLs;
float box(vec2 p,vec2 c,vec2 h,float s){vec2 q=abs(p-c)-h;float d=length(max(q,0.))+min(max(q.x,q.y),0.);return smoothstep(s,-s,d);}
float envR(vec3 d){vec2 p=d.xy/(.55+abs(d.z))-uLs*.22;
 float k=box(p,vec2(-.52,.6),vec2(.30,.13),.05)*1.5;
 k+=box(p,vec2(-.52,.33),vec2(.30,.02),.03)*.8;
 k+=box(p,vec2(.92,.05),vec2(.05,.5),.06)*.95;
 k+=box(p,vec2(.1,-1.02),vec2(.7,.05),.08)*.4;
 return k;}
`;

S.fsv = H.replace(/float dith[^\n]*\n/, '') + `in vec2 aPos;out vec2 vUv;void main(){vUv=aPos*.5+.5;gl_Position=vec4(aPos,0,1);}`;

/* ---------- ground: light studio <-> dark studio ---------- */
S.bg = H + `in vec2 vUv;out vec4 o;uniform vec2 uRes,uLt;uniform float uG,uT,uCa,uShA,uDk;uniform sampler2D uSh,uCt;
void main(){vec2 p=(vUv-.5)*vec2(uRes.x/uRes.y,1.);float r=length((p-uLt)*vec2(.78,1.));
 float L=mix(.965,.70,smoothstep(.05,1.35,r));float D=mix(uDk,.016,pow(smoothstep(0.,.92,r),.62));
 float c=mix(D,L,uG);
 if(uCa>0.)c+=texture(uCt,vUv).r*uCa*mix(.05,.045,uG)*smoothstep(1.2,.2,r);
 vec2 s=texture(uSh,vUv).rg*uShA;c*=1.-s.r*mix(.7,.40,uG);c+=s.g*mix(.16,.30,uG);
 o=vec4(vec3(c+dith()),1);}`;

S.caustic = H + `in vec2 vUv;out vec4 o;uniform vec2 uRes;uniform float uT;
float caustic(vec2 p,float t){vec2 i=p;float c=1.;for(int n=0;n<4;n++){float k=t*(1.-3.2/float(n+1));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x/(sin(i.x+k)/.006),p.y/(cos(i.y+k)/.006)));}c/=4.;c=1.17-pow(c,1.4);return pow(abs(c),8.);}
void main(){vec2 p=(vUv-.5)*vec2(uRes.x/uRes.y,1.);o=vec4(vec3(sat(caustic(mod(p*5.+vec2(uT*.05,0.),TAU)-250.,uT*.35+20.))),1);}`;

/* ---------- textured quads: display type ---------- */
S.quadv = HV + `in vec2 aPos;uniform mat4 uMVP;uniform vec4 uQ,uUV;out vec2 vUv,vL,vS;void main(){vL=aPos;vUv=mix(uUV.xy,uUV.zw,aPos);vec4 c=uMVP*vec4(uQ.xy+aPos*uQ.zw,0,1);gl_Position=c;vS=c.xy/c.w*.5+.5;}`;
S.text = H + `in vec2 vUv,vL,vS;out vec4 o;uniform sampler2D uTex,uSh;uniform float uInk,uA,uShA,uFx,uFy;
void main(){float m=texture(uTex,vUv).r;float a=m*uA;if(uFx>0.)a*=smoothstep(0.,uFx,vL.x)*smoothstep(1.,1.-uFx,vL.x);
 a*=1.-uFy*smoothstep(.0,1.,abs(vS.y-.5)*2.);
 vec2 s=texture(uSh,vS).rg*uShA;float c=uInk*(1.-s.r*.2)+s.g*(uInk>.5?0.:.10);
 if(a<.003)discard;o=vec4(vec3(c),a);}`;

/* ---------- page slab: scan line swaps generic for personal ---------- */
S.page = H + `in vec2 vUv,vL,vS;out vec4 o;uniform sampler2D uTex,uTexB;uniform vec2 uSz;uniform vec4 uUV;uniform float uRad,uScan,uA,uLit,uDim,uEdge,uSoft;
void main(){vec2 q=abs((vL-.5)*uSz)-uSz*.5+uRad;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uRad;
 if(uSoft>0.){float a=smoothstep(0.,-uSoft,d);o=vec4(vec3(0.),a*a*uA);return;}
 float w=fwidth(d);float a=smoothstep(w*.5,-w*.5,d)*uA;if(a<.004)discard;
 float g=texture(uTex,vUv).r,b=texture(uTexB,vUv).r;
 float s=smoothstep(-.004,.004,vUv.y-uScan);
 float c=mix(g*uDim,b,s);c+=exp(-abs(vUv.y-uScan)*90.)*.25*step(.001,uScan)*step(uScan,.999);
 c*=uLit;c=mix(c,uEdge>.5?1.:c,smoothstep(-2.2*w,-.6*w,d)*.7);
 o=vec4(vec3(c+dith()),a);}`;

/* ---------- a sea of identical pages ---------- */
S.fieldv = HV + `in vec2 aPos;uniform mat4 uVP,uM;uniform vec2 uGrid,uGap,uSz;uniform float uT,uAmp,uScroll,uPick;uniform vec3 uTap;out vec2 vUv,vL;out float vLit,vFog,vPick;out vec3 vW;
float wv(vec2 p){float t=uT;float w=sin(p.x*.0021+t*.8)*.5+sin(p.y*.0026-t*.66+p.x*.0009)*.5+sin((p.x+p.y)*.0047+t*1.05)*.18;
 float r=length(p-uTap.xy);w+=uTap.z*sin(r*.016-t*0.-uTap.z*9.)*exp(-r*.0016)*1.1;return w*uAmp;}
void main(){int n=gl_InstanceID;vec2 gi=vec2(float(n%int(uGrid.x)),float(n/int(uGrid.x)));
 vec2 c=vec2((gi.x-(uGrid.x-1.)*.5)*uGap.x,gi.y*uGap.y);
 float h=wv(c);vec2 e=vec2(6.,0.);vec3 N=normalize(vec3(-(wv(c+e.xy)-h)/6.*2.2,-(wv(c+e.yx)-h)/6.*2.2,1.));
 vec2 l=(aPos-.5)*uSz;vec3 X=normalize(vec3(1,0,-N.x/N.z)),Y=normalize(cross(N,X));
 vPick=float(n)==uPick?1.:0.;
 vec3 P=vec3(c,h)+X*l.x+Y*l.y;P.z+=vPick*0.;
 vec4 w=uM*vec4(P,1);vW=w.xyz;gl_Position=uVP*w;vUv=aPos;vL=aPos;vLit=dot(N,normalize(vec3(-.45,.35,.8)));vFog=gl_Position.w;}`;
S.field = H + `in vec2 vUv,vL;in float vLit,vFog,vPick;in vec3 vW;out vec4 o;uniform sampler2D uTex,uTexB;uniform vec2 uSz,uFog;uniform float uG,uA;
void main(){vec2 q=abs((vL-.5)*uSz)-uSz*.5+18.;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-18.;float w=fwidth(d);float a=smoothstep(w*.5,-w*.5,d);
 float g=texture(uTex,vUv).r;float lit=pow(sat(vLit),1.4);
 float L=g*mix(.60,1.05,lit),D=mix(.015,.30,pow(lit,2.))*mix(.25,1.,g)+.0;
 float c=mix(D,L,uG);c=mix(c,texture(uTexB,vUv).r,vPick);
 float f=smoothstep(uFog.x,uFog.y,vFog);a*=(1.-f)*uA;if(a<.004)discard;o=vec4(vec3(c+dith()),a);}`;

/* ---------- deep index of CRM cards ---------- */
S.cardsv = HV + `in vec2 aPos;uniform mat4 uVP,uM;uniform vec2 uSz;uniform float uS,uCount,uSpread;out vec2 vL,vUv;out float vD,vI;
void main(){float i=uCount-1.-float(gl_InstanceID);float k=i-uS;vI=i;vD=k;
 vec2 l=(aPos-.5)*uSz;vec3 P=vec3(l,0.);
 float b=max(-k,0.);float f=max(k,0.);
 float a=-min(b,1.4)*1.15;P.yz=vec2(cos(a)*(P.y+uSz.y*.5)-sin(a)*P.z-uSz.y*.5,sin(a)*(P.y+uSz.y*.5)+cos(a)*P.z);P.z=-P.z;
 P.y-=b*b*uSz.y*.45;P.z+=b*uSz.y*.35;
 P.z-=f*uSpread;P.y+=pow(f,.9)*uSpread*.66;P.x+=pow(f,.9)*uSpread*.10+sin(i*2.4)*9.*sat(f);
 gl_Position=uVP*uM*vec4(P,1);vL=aPos;float v=mod(i,4.);vUv=vec2(aPos.x,aPos.y*.25+.25*v);}`;
S.cards = H + `in vec2 vL,vUv;in float vD,vI;out vec4 o;uniform sampler2D uTex,uTexB;uniform vec2 uSz;uniform float uPick,uG,uA,uCount;
void main(){vec2 q=abs((vL-.5)*uSz)-uSz*.5+26.;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-26.;float w=fwidth(d);float a=smoothstep(w*.5,-w*.5,d);
 float hit=abs(vI-uPick)<.5?1.:0.;float t=mix(texture(uTex,vUv).r,texture(uTexB,vL).r,hit);
 float body=mix(mix(.15,.80,uG),mix(.97,.03,uG),hit);float ink=mix(mix(.42,.55,uG),mix(.03,.97,uG),hit);
 float c=mix(body,ink,t);c*=mix(1.,.62+.55*vL.y,1.-hit);
 float e=smoothstep(-2.4*w,-.5*w,d);c=mix(c,mix(.62,1.,uG),e*mix(.75,.2,hit)*(.35+.65*vL.y));
 float f=max(vD,0.);float g0=mix(.03,.86,uG);c=mix(c,g0,sat(f/uCount*1.15));
 a*=uA*smoothstep(1.9,.9,-vD);if(a<.004)discard;o=vec4(vec3(c+dith()),a);}`;

/* ---------- Scout gauge: liquid behind a number ---------- */
S.disc = H + `in vec2 vUv,vL,vS;out vec4 o;uniform sampler2D uTex;uniform vec2 uSz;uniform float uT,uLv,uSl,uG,uA,uEn;
void main(){vec2 p=(vL-.5)*2.;float r=length(p);float w=fwidth(r);float a=smoothstep(1.,1.-w*1.5,r)*uA;if(a<.004)discard;
 float y=mix(-1.08,1.08,uLv);
 float w1=y+uSl*p.x+(.022+.03*uEn)*sin(p.x*5.+uT*2.1)+(.014+.02*uEn)*sin(p.x*9.-uT*2.9);
 float w2=y+.045-uSl*p.x*.6+(.028+.03*uEn)*sin(p.x*4.-uT*1.6+1.);
 float ink=mix(.97,.03,uG),pap=mix(.03,.93,uG);
 float f1=smoothstep(w,-w,p.y-w1),f2=smoothstep(w,-w,p.y-w2);
 float bk=pap+mix(.10,-.12,uG)*(1.-r*r);
 float c=mix(bk,mix(pap,ink,.42),f2);
 float dp=sat((w1-p.y)*.9);c=mix(c,ink-mix(.20,-.12,uG)*dp*(.6+.4*r),f1);
 float n=texture(uTex,vUv).r;c=mix(c,mix(ink,pap,f1),n*(1.-.55*f2*(1.-f1)));
 c+=exp(-abs(p.y-w1)*70.)*.35*mix(.2,1.,uG);
 o=vec4(vec3(sat(c)+dith()),a);}`;

/* ---------- world A / world B through a liquid edge ---------- */
S.reveal = H + `in vec2 vUv;out vec4 o;uniform sampler2D uA,uB;uniform vec2 uRes;uniform float uMode,uT,uW,uLv;uniform vec4 uC;uniform mat4 uInv;uniform float uD;uniform vec2 uSt;
float stad(vec2 p,vec2 s){float r=min(s.x,s.y);vec2 q=abs(p)-(s-r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float phi(vec2 p){
 if(uMode<.5){vec2 c=(p-.5*uRes);vec3 ro=(uInv*vec4(0,0,0,1)).xyz,rd=(uInv*vec4(c,-uD,0)).xyz;float t=-ro.z/rd.z;if(t<0.)return 1e4;vec3 q=ro+rd*t;return stad(q.xy,uSt);}
 if(uMode<1.5){float w=sin(p.x*.006+uT*1.7)*16.+sin(p.x*.0137-uT*2.3)*9.+sin(p.x*.0031+uT*.9)*26.;return p.y-(uLv*(uRes.y+140.)-70.)-w*uC.x;}
 vec2 q=p-uC.xy;float a=atan(q.y,q.x);float w=sin(a*3.+uT*2.)*.5+sin(a*5.-uT*2.6)*.3+sin(a*8.+uT*1.7)*.2;return length(q)-uC.z*(1.+uC.w*.09*w);}
void main(){vec2 p=vUv*uRes;float d=phi(p);float e=1.5;
 if(uMode<.5){float k=smoothstep(.7,-.7,d);o=vec4(vec3(mix(texture(uA,vUv).r,texture(uB,vUv).r,k)),1);return;}
 vec2 g=vec2(phi(p+vec2(e,0))-phi(p-vec2(e,0)),phi(p+vec2(0,e))-phi(p-vec2(0,e)))/(2.*e);g/=max(length(g),1e-3);
 float t=sat(-d/uW);float h=sqrt(t*(2.-t));float sl=(1.-t)/max(h,.08);
 vec3 N=normalize(vec3(g*sl,1.));vec3 R=refract(vec3(0,0,-1),N,.667);
 vec2 off=R.xy/max(-R.z,.25)*(uW*.7*h+34.)*step(d,0.);
 float oa=d>0.?0.:1.;float tail=exp(-max(d,0.)/70.);
 vec2 oA=g*sin(d*.055-uT*3.)*tail*7.*step(0.,d);
 float A=texture(uA,(p+oA)/uRes).r,B=texture(uB,(p+off)/uRes).r;
 B=mix(B,texture(uA,(p+off*1.6)/uRes).r,pow(1.-t,2.)*.45);
 float k=smoothstep(.8,-.8,d);float c=mix(A*(1.-.28*tail*step(0.,d)),B,k);
 float rim=smoothstep(8.,0.,abs(-d-4.));c+=k*exp(d/26.)*.10;float s=dot(g,normalize(vec2(-.5,.85)));
 c+=k*rim*(.75*pow(sat(s),2.)+.35*pow(sat(-s),2.));c-=k*pow(1.-t,3.)*.22;
 o=vec4(vec3(sat(c)+dith()),1);}`;

/* ---------- the tube: a closed curve of thick liquid glass ---------- */
const TV = `in vec2 aPos;uniform sampler2D uCurve;uniform mat4 uM,uV,uP;uniform float uR,uT,uLiq,uEn;uniform int uN;
vec4 at(int i){return texelFetch(uCurve,ivec2(((i%uN)+uN)%uN,0),0);}
void tube(out vec3 P,out vec3 C,out vec3 T,out vec3 N,out float r){int i=int(floor(aPos.x*float(uN)+.5));
 vec4 a=at(i-1),b=at(i),c=at(i+1);vec3 dc=(c.xyz-a.xyz)*.5;float ds=max(length(dc),.05);T=dc/ds;C=b.xyz;
 vec3 Z=vec3(0,0,1);Z=normalize(Z-T*dot(Z,T)+vec3(0,0,1e-4));vec3 B=normalize(cross(T,Z));float V=aPos.y*TAU,A=aPos.x*TAU;
 vec3 q=B*cos(V)+Z*sin(V),tg=-B*sin(V)+Z*cos(V);float L=uLiq*(1.+uEn*1.6);
 float m=.5*sin(A*2.+uT*.8)+.34*sin(A*5.-uT*1.25)+.30*sin(A*3.+uT*.6+V)+.16*sin(A*9.+uT*1.9+V*2.);
 float mu=1.*cos(A*2.+uT*.8)+1.7*cos(A*5.-uT*1.25)+.9*cos(A*3.+uT*.6+V)+1.44*cos(A*9.+uT*1.9+V*2.);
 float mv=.30*cos(A*3.+uT*.6+V)+.32*cos(A*9.+uT*1.9+V*2.);
 r=uR*b.w*(1.+L*m);float dr=uR*b.w*L*mu*TAU/(float(uN)*ds);
 N=normalize(q-T*clamp(dr,-.8,.8)-tg*(uR*b.w*L*mv)/max(r,1.));P=C+q*r;}
`;
S.tubev = HV + TV + `out vec3 vP,vC,vT,vN;out float vR,vU;void main(){vec3 P,C,T,N;float r;tube(P,C,T,N,r);mat4 m=uV*uM;float s=length(m[0].xyz);
 vec4 p=m*vec4(P,1);vP=p.xyz;vC=(m*vec4(C,1)).xyz;vT=normalize(mat3(m)*T);vN=normalize(mat3(m)*N);vR=r*s;vU=aPos.x;gl_Position=uP*p;}`;
S.tubeshv = HV + TV + `uniform vec3 uL;uniform float uZp;void main(){vec3 P,C,T,N;float r;tube(P,C,T,N,r);vec4 w=uM*vec4(P,1);float k=min((uZp-w.z)/uL.z,900.);w.xyz+=uL*k;gl_Position=uP*uV*w;}`;
S.tubesh = H + `out vec4 o;void main(){o=vec4(1);}`;
S.tube = H + ENV + `in vec3 vP,vC,vT,vN;in float vR,vU;out vec4 o;uniform sampler2D uW;uniform mat4 uP;uniform float uBz,uTok,uLen,uTokOn,uA,uCore,uT,uG;
vec2 proj(vec3 p){vec4 c=uP*vec4(p,1);return c.xy/c.w*.5+.5;}
float cap(vec3 ro,vec3 rd,vec3 pa,vec3 pb,float r){vec3 ba=pb-pa,oa=ro-pa;float baba=dot(ba,ba),bard=dot(ba,rd),baoa=dot(ba,oa),rdoa=dot(rd,oa),oaoa=dot(oa,oa);
 float a=baba-bard*bard,b=baba*rdoa-baoa*bard,c=baba*oaoa-baoa*baoa-r*r*baba,h=b*b-a*c;
 if(h>=0.){float t=(-b-sqrt(h))/a,y=baoa+t*bard;if(y>0.&&y<baba)return t;vec3 oc=(y<=0.)?oa:ro-pb;b=dot(rd,oc);c=dot(oc,oc)-r*r;h=b*b-c;if(h>0.)return -b-sqrt(h);}return -1.;}
void main(){vec3 V=normalize(vP),N=normalize(vN),T=normalize(vT);float nv=-dot(N,V);if(nv<=0.02){nv=.02;}
 float g=uG;
 vec3 d1=refract(V,N,1./1.46);vec3 q=d1-T*dot(d1,T),m=(vP-vC);m-=T*dot(m,T);
 float s=max(-2.*dot(m,q)/max(dot(q,q),1e-4),0.);
 vec3 P2=vP+d1*s;vec3 n2=P2-vC;n2-=T*dot(n2,T);n2=normalize(n2);
 vec3 d2=refract(d1,-n2,1.46);if(dot(d2,d2)<.01)d2=reflect(d1,-n2);
 float dv=length(d2.xy);
 float eL=1.-smoothstep(.42,.97,dv),eD=smoothstep(.50,.93,dv)*(.6+.5*sat(d2.y*.7+.6));
 float miss=mix(eD*.9,mix(.06,.98,eL),g);
 float c=miss;
 if(d2.z<-.06){vec3 P3=P2+d2*((uBz-P2.z)/d2.z);vec2 uv=proj(P3);vec2 e=abs(uv-.5);float in_=smoothstep(1.35,.8,max(e.x,e.y))*smoothstep(-.06,-.36,d2.z);
  vec2 dx=clamp(dFdx(uv),-.03,.03)*.3,dy=clamp(dFdy(uv),-.03,.03)*.3;float w=texture(uW,uv).r+texture(uW,uv+dx+dy).r+texture(uW,uv-dx-dy).r+texture(uW,uv+dx-dy).r+texture(uW,uv-dx+dy).r;
  c=mix(miss,w*.2,in_);}
 float path=s/max(vR,1.);c=mix(min(c*1.5+.018*path,1.),c*exp(-path*.055),g);
 /* a finer inner bore gives the glass a second wall */
 if(uCore>0.){vec3 ro=vP-vC,rd=d1;vec3 rq=rd-T*dot(rd,T),rm=ro-T*dot(ro,T);float a=dot(rq,rq),b=dot(rm,rq),cc=dot(rm,rm)-uCore*uCore*vR*vR,h=b*b-a*cc;float w=fwidth(h)+1e-4;
  float k=smoothstep(0.,w*1.5,h);float ed=k*exp(-max(h,0.)/(vR*vR*.035));c=mix(c,mix(c*1.25+.14,c*.62,g),ed*.8);}
 float hit=0.;
 if(uTokOn>0.){float du=vU-uTok;du-=floor(du+.5);float along=du*uLen;
  if(abs(along)<vR*4.){vec3 ct=vC-T*along;float hl=vR*.95*uTokOn,rr=vR*.56*uTokOn;float t=cap(vP,d1,ct-T*hl,ct+T*hl,rr);
   if(t>0.){vec3 h=vP+d1*t;vec3 pa=ct-T*hl,ba=T*hl*2.;float k=sat(dot(h-pa,ba)/dot(ba,ba));vec3 n=normalize(h-pa-ba*k);
    float l=sat(dot(n,normalize(vec3(-.45,.7,.6))));float body=mix(.99,.015,g);float sh=mix(mix(.35,1.,sat(l*1.1+.25)),1.+l*3.,g);
    float bc=body*sh;vec3 r=reflect(d1,n);bc+=envR(r)*mix(.0,.55,g);bc+=pow(1.-sat(-dot(n,d1)),4.)*mix(-.55,.5,g);
    float seam=smoothstep(.035,.02,abs(k-.5));bc=mix(bc,mix(.35,.4,g),seam*.8);
    c=sat(bc);hit=1.;}}}
 float F=.035+.965*pow(1.-nv,5.);vec3 R=reflect(V,N);float er=envR(R);
 c=c*(1.-F*.85)+(mix(.03,.42,g)+er)*F*.85+er*mix(.34,.40,g);
 c=mix(c,mix(c+.62,c*.32,g),smoothstep(.36,.04,nv)*.75);
 o=vec4(vec3(sat(c)+dith()),uA);}`;

/* ---------- blur chain ---------- */
S.down = H + `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;void main(){vec2 h=uPx;vec4 s=texture(uTex,vUv)*4.;s+=texture(uTex,vUv-h);s+=texture(uTex,vUv+h);s+=texture(uTex,vUv+vec2(h.x,-h.y));s+=texture(uTex,vUv-vec2(h.x,-h.y));o=s/8.;}`;
S.up = H + `in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;void main(){vec2 h=uPx;vec4 s=texture(uTex,vUv+vec2(-h.x*2.,0));s+=texture(uTex,vUv+vec2(-h.x,h.y))*2.;s+=texture(uTex,vUv+vec2(0,h.y*2.));s+=texture(uTex,vUv+h)*2.;s+=texture(uTex,vUv+vec2(h.x*2.,0));s+=texture(uTex,vUv+vec2(h.x,-h.y))*2.;s+=texture(uTex,vUv+vec2(0,-h.y*2.));s+=texture(uTex,vUv-h)*2.;o=s/12.+dith();}`;
S.copy = H + `in vec2 vUv;out vec4 o;uniform sampler2D uTex,uMd;uniform float uVeil;void main(){float c=mix(texture(uTex,vUv).r,texture(uMd,vUv).r,uVeil);o=vec4(vec3(c+dith()),1);}`;

/* ---------- liquid glass interface: merged distance field, refracts the finished world ---------- */
S.uiv = HV + `in vec2 aPos;uniform vec4 uBx[28];uniform vec2 uRes;void main(){vec4 b=uBx[gl_InstanceID];vec2 p=b.xy+aPos*b.zw;gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0,1);}`;
S.ui = H + ENV + `
#define MAX 28
out vec4 o;uniform sampler2D uW,uB,uSm,uMd;uniform vec2 uRes;uniform float uDpr,uT,uVeil;uniform int uN;
uniform vec4 uP1[MAX],uP2[MAX],uP3[MAX],uP4[MAX];
/* P1 centre, half size | P2 radius, merge, bevel, layer | P3 rough, tint, shade, fill | P4 kind, depth, energy, slosh */
struct F{float d;vec2 g;vec4 r,a,b,c;};
F field(vec2 p,float L){F f;f.d=1e5;f.g=vec2(0,1);f.r=vec4(0);f.a=vec4(0);f.b=vec4(0);f.c=vec4(0);
 for(int i=0;i<uN;i++){vec4 b=uP2[i];if(abs(b.w-L)>.5)continue;vec4 a=uP1[i],e=uP4[i];vec2 q=p-a.xy;
  vec2 h=a.zw;float r=b.x;vec2 w=abs(q)-(h-r);vec2 s=vec2(q.x<0.?-1.:1.,q.y<0.?-1.:1.);float gg=max(w.x,w.y);vec2 u=max(w,0.);float l=length(u);
  float d=(gg>0.?l:gg)-r;vec2 g=s*(gg>0.?u/max(l,1e-4):(w.x>w.y?vec2(1,0):vec2(0,1)));
  if(e.z>.01)d+=e.z*(sin(q.x*.045+uT*5.)+sin(q.y*.06-uT*6.+q.x*.02))*1.5;
  float k=max(b.y,.01);float m=sat(.5+.5*(f.d-d)/k);f.d=mix(f.d,d,m)-k*m*(1.-m);f.g=mix(f.g,g,m);f.r=mix(f.r,a,m);f.a=mix(f.a,b,m);f.b=mix(f.b,uP3[i],m);f.c=mix(f.c,e,m);}
 f.g/=max(length(f.g),1e-3);return f;}
float world(vec2 p,float rough){vec2 u=vec2(p.x/uRes.x,1.-p.y/uRes.y);float a=texture(uW,u).r;if(rough<.01){if(uVeil>0.)a=mix(a,texture(uMd,u).r,uVeil);return a;}float s=texture(uSm,u).r,m=texture(uMd,u).r;return rough<.5?mix(a,s,rough*2.):mix(s,m,rough*2.-1.);}
float other(vec2 p){return texture(uB,vec2(p.x/uRes.x,1.-p.y/uRes.y)).r;}
float ground(F f){return smoothstep(.1,.9,f.b.z);}
vec3 nrm(F f,out float t,out float h){float bv=max(f.a.z,1.);t=sat(-f.d/bv);h=sqrt(t*(2.-t));return normalize(vec3(f.g*(1.-t)/max(h,.07)*.95,1.));}
vec2 bend(vec3 N,float h,F f){vec3 R=refract(vec3(0,0,-1),N,.667);return R.xy/max(-R.z,.25)*(f.a.z*.6*h+f.c.y);}
float shadow(F f,float gl){float d=f.d-f.g.y*f.a.z*.42;float k=exp(-max(d,0.)/(2.+f.a.z*.12))*.17+exp(-max(d,0.)/(5.+f.a.z*.42))*.17;return k*mix(1.6,1.,gl)*smoothstep(36.,8.,f.d);}
float caust(F f){float d=f.d;return exp(-pow((d-f.a.z*.5)/(f.a.z*.22+1.),2.))*sat(f.g.y)*.16;}
/* surface: tint, liquid fill, rims, softbox reflections */
float coat(float c,vec2 p,F f,vec3 N,float t,float gl){
 c=mix(c,f.b.z,f.b.y);
 if(f.b.w>.001){float y=f.r.y+f.r.w-f.b.w*2.*f.r.w;float x=p.x-f.r.x;float w=y+x*f.c.w+sin(x*.026+uT*1.9)*(2.2+f.c.z*3.)+sin(x*.051-uT*2.7)*(1.2+f.c.z*2.);float w2=y-5.-x*f.c.w*.7+sin(x*.021-uT*1.4+1.)*(3.+f.c.z*3.);
  float ink=mix(.965,.035,gl);float a=smoothstep(1.,-1.,w2-p.y),b=smoothstep(1.,-1.,w-p.y);if(f.b.w>.995){a=1.;b=1.;}
  c=mix(c,mix(c,ink,.38),a);float dp=sat((p.y-w)/(f.r.w*1.5));c=mix(c,ink+mix(-.10,.085,gl)*(1.-dp)*(.4+.6*sat(.5-x/f.r.z*.5)),b*.985);
  if(f.b.w<.995)c+=exp(-abs(p.y-w)*.55)*mix(.12,.5,gl);gl=mix(gl,1.-gl,b);}
 float e=1.-t;c=mix(c,c*(1.-.62*pow(e,2.6)),gl);c+=(1.-gl)*.34*pow(e,3.2);
 vec3 R=reflect(vec3(0,0,-1),vec3(N.x,-N.y,N.z));float Fz=.03+.97*pow(1.-N.z,4.);float er=envR(R);
 c+=er*(.10+Fz*.8);
 float s=dot(f.g,normalize(vec2(-.55-uLs.x*.5,-.83+uLs.y*.4)));float rim=smoothstep(1.7,.2,abs(-f.d-1.3));
 c+=rim*(.9*pow(sat(s),2.4)+.42*pow(sat(-s),3.)+.03);
 return sat(c);}
float base(vec2 p){F f=field(p,0.);float gl=ground(f);
 if(f.d>40.)return world(p,0.);
 float out_=1.,ins=1.;float cv=smoothstep(.75,-.75,f.d*uDpr*.75);
 if(cv<1.){float w=world(p,0.);out_=w*(1.-shadow(f,gl))+caust(f)*mix(.4,1.,gl);if(cv<=0.)return out_;}
 float t,h;vec3 N=nrm(f,t,h);vec2 off=bend(N,h,f);float k=f.c.x;
 vec2 rp=p+off;float c;
 if(k>.5&&k<1.5){float w=30.;float x=(p.x-f.r.x)/w;float fr=fract(x)-.5;vec2 q=rp+vec2(fr*w*4.6,sin(p.x*.05)*3.);
  c=0.;for(int i=0;i<5;i++)c+=other(q+vec2(float(i-2)*9.,float(i-2)*4.));c/=5.;c=mix(c,world(q,1.),.35);
  c*=.78+.3*sqrt(1.-4.*fr*fr);c+=smoothstep(.36,.47,abs(fr))*mix(-.14,.16,step(fr,0.));}
 else if(k>1.5&&k<2.5){vec2 q=(p-f.r.xy)/f.r.zw;float m=texture(uMd,vec2(1.-p.x/uRes.x,1.-(p.y+uRes.y*.1)/uRes.y)).r;c=.02+.10*m+.13*smoothstep(.9,.0,abs(q.x*.7+q.y+.75-uLs.x*.2))+.03*(1.-q.y);}
 else if(k>2.5){vec2 q=f.r.xy+(rp-f.r.xy)*mix(1.,.86,t);c=other(q);}
 else c=world(rp,f.b.x);
 c=coat(c,p,f,N,t,k>2.5?1.-gl:gl);
 return mix(out_,c,cv);}
void main(){vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;F f=field(p,1.);float c;
 if(f.d>40.)c=base(p);else{float gl=ground(f);float cv=smoothstep(.75,-.75,f.d*uDpr*.75);float a=0.,b=0.;
  if(cv<1.){a=base(p)*(1.-shadow(f,gl)*.8)+caust(f)*mix(.3,.9,gl);}
  if(cv>0.){float t,h;vec3 N=nrm(f,t,h);vec2 off=bend(N,h,f);
   if(f.c.x>2.5){vec2 q=f.r.xy+(p+off-f.r.xy)*mix(1.,.72,t);b=other(q);gl=1.-gl;}else b=base(p+off);
   b=coat(b,p,f,N,t,gl);}
  c=mix(a,b,cv);}
 o=vec4(vec3(c+dith()*1.4),1);}`;
})();
