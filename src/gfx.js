// Renderer: cel-shaded MRT scene pass, separate hands pass, ink + SSR + bloom + VHS composite.
import * as THREE from 'three';
import { G, PAL, clamp, damp } from './core.js';
THREE.ColorManagement.enabled = false;
export const NL = 8;
const c3 = (h) => new THREE.Color(h);
export const shared = {
  uTime: { value: 0 },
  uKeyDir: { value: new THREE.Vector3(0.45, 0.8, 0.4).normalize() },
  uKey: { value: c3(0xfff0ea) },
  uShade: { value: c3(0x6a5aa8) },
  uRim: { value: c3(0x66fff0) },
  uFog: { value: c3(0x2b1e4f) },
  uFogD: { value: 0.022 },
  uFogH: { value: 0 },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 0.1)) },
  uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) },
  uAtlas: { value: null },
  uPx: { value: 1 },
  uFlashL: { value: 0 },
  uEye: { value: new THREE.Vector3() },
};
const VERT = /* glsl */ `
in vec4 aMat;
in vec3 aCol;
#ifdef USE_INSTANCING
in vec4 iMat;
in vec4 iCol;
in vec4 iUV;
#endif
uniform float uTime;
uniform float uWob;
out vec3 vCol; out vec4 vMat; out vec3 vN; out vec3 vW; out vec3 vL; out vec2 vUv; out float vD; out vec4 vI; out vec3 vNv;
void main(){
  vec4 p = vec4(position,1.); vec3 n = normal; vCol = aCol; vMat = aMat; vUv = uv; vI = vec4(0.,0.,0.,1.);
  vL = position;
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; mat3 im = mat3(instanceMatrix);
    n = im * (n / vec3(dot(im[0],im[0])+1e-9, dot(im[1],im[1])+1e-9, dot(im[2],im[2])+1e-9));
    vCol *= iCol.rgb; vI = iMat; vI.w = iCol.a;
    vUv = mix(iUV.xy, iUV.zw, uv);
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  vec4 v = viewMatrix * w; vD = -v.z; vNv = mat3(viewMatrix) * vN;
  gl_Position = projectionMatrix * v;
  #ifdef BIAS
    gl_Position.z -= BIAS * gl_Position.w;
  #endif
}`;
const FRAG_HEAD = /* glsl */ `
precision highp float; precision highp int;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oD;
in vec3 vCol; in vec4 vMat; in vec3 vN; in vec3 vW; in vec3 vL; in vec2 vUv; in float vD; in vec4 vI; in vec3 vNv;
uniform float uTime, uFogD, uFogH, uPx, uFlashL;
uniform vec3 uKeyDir, uKey, uShade, uRim, uFog, uEye;
uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];
uniform sampler2D uAtlas;
uniform float uId, uRimA, uGlow, uAlpha; uniform vec4 uTint;
float h11(float n){return fract(sin(n*127.1)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float aa(float t,float x){float f=fwidth(x)*.75+1e-4;return smoothstep(t-f,t+f,x);}
float grid(vec2 p,float w){vec2 f=abs(fract(p-.5)-.5);vec2 d=fwidth(p)+1e-4;vec2 g=smoothstep(vec2(w)+d,vec2(w)-d*.0,f);return max(g.x,g.y)*clamp(1.2-max(d.x,d.y)*2.,0.,1.);}
`;
const PATTERNS = /* glsl */ `
void pattern(int pat, float aux, inout vec3 b, inout float em, inout float gl, inout float rf, vec3 N){
  vec3 an=abs(N); vec2 p = an.y>.6? vW.xz : (an.x>.6? vW.zy : vW.xy);
  if(pat==1){ // glazed tile, square
    vec2 q=p*2.; float g=grid(q,.035); float v=h21(floor(q)); b*=.93+.12*v; b=mix(b,b*.42,g);
    float sp=step(.965,v); b=mix(b,b*.72,sp); gl=max(gl,.35);
  } else if(pat==2){ // brick
    vec2 q=p*vec2(1.7,3.4); q.x+=.5*mod(floor(q.y),2.); float g=grid(q,.05); b*=.84+.3*h21(floor(q)); b=mix(b,b*.4,g);
  } else if(pat==3){ // checker floor
    vec2 q=floor(p*aux); float c=mod(q.x+q.y,2.); b=mix(b,b*.52,c); float g=grid(p*aux,.012); b=mix(b,b*.5,g);
  } else if(pat==4){ // floor grate
    vec2 q=p*5.; float g=max(aa(.33,abs(fract(q.x)-.5)*1.),aa(.42,abs(fract(q.y*.5)-.5)));
    float fr=grid(p*.5,.03); b=mix(b*.16,b,max(g,fr)); rf*=max(g,fr);
  } else if(pat==5){ // 1986 carpet
    vec2 q=p*.9; vec2 c=floor(q); vec2 f=fract(q)-.5; float h=h21(c); float a=h*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f;
    float s=0.; if(h<.3) s=aa(-.02,-abs(length(f)-.2)+.03); else if(h<.6) s=aa(0.,.035-abs(f.y+.1*sin(f.x*16.)))*step(abs(f.x),.34); else if(h<.8) s=step(max(abs(f.x)*1.7+f.y,-f.y-.0),.17)*step(-.17,f.y);
    vec3 k=h<.3?vec3(1.,.18,.53):h<.6?vec3(.12,.65,.63):vec3(.55,.42,.85); b=mix(b,k*.8,s*.85);
  } else if(pat==6){ // ribbed panel
    float g=grid(vec2(p.x*aux,.5),.05); b=mix(b,b*.5,g); float s=grid(vec2(.5,p.y*.55),.012); b=mix(b,b*.4,s);
  } else if(pat==7){ // server LEDs
    vec2 q=p*vec2(9.,7.); vec2 c=floor(q); vec2 f=fract(q)-.5; float r=h21(c); float on=step(.42,h21(c+floor(uTime*(1.+r*5.)+r*9.)));
    float d=step(max(abs(f.x)*.8,abs(f.y)*1.6),.24)*step(.45,h21(vec2(floor(q.x/3.),c.y)));
    float slot=grid(vec2(.5,p.y*3.5),.05); b=mix(b,b*.35,slot);
    vec3 k=r<.72?vec3(.2,1.,.9):r<.93?vec3(1.,.2,.55):vec3(.95,.93,.88); b=mix(b,k*(on*.85+.12),d*clamp(1.3-fwidth(q.x)*1.5,0.,1.)); em=max(em,d*on*.8);
  } else if(pat==8){ // hazard stripes (magenta / ink)
    float s=aa(0.,sin((p.x+p.y)*aux)); b=mix(vec3(.078,.063,.122),b,s);
  } else if(pat==9){ // lit window wall seen from outside / storefront shutters
    float s=abs(fract(p.y*7.)-.5); b*=.7+.5*aa(.25,s);
  } else if(pat==10){ // terrazzo
    vec2 q=p*7.; float r=h21(floor(q)); vec2 f=fract(q)-.5; float s=step(length(f*vec2(1.+r,2.-r)),.3)*step(.55,r); vec3 k=r>.88?vec3(1.,.3,.6):r>.75?vec3(.2,.75,.72):b*1.35; b=mix(b,k,s*.6*clamp(1.4-fwidth(q.x)*2.,0.,1.)); float g=grid(p*.5,.008); b=mix(b,b*.45,g);
  } else if(pat==11){ // wet roof gravel
    vec2 q=p*1.1; float n=sin(q.x*1.7+sin(q.y*2.3))*sin(q.y*1.9+cos(q.x*1.3)); float pd=aa(.18,n); b=mix(b,b*.55,pd); rf=mix(.25,1.,pd); float g=grid(p*.33,.012); b=mix(b,b*.6,g*(1.-pd));
  } else if(pat==12){ // light strip, moving chase
    float s=.55+.45*step(.35,fract(p.x*.5+p.y*.5-uTime*1.8)); b*=s; em*=s;
  } else if(pat==13){ // glass bricks
    vec2 q=p*2.6; vec2 f=fract(q)-.5; float g=grid(q,.05); float s=aa(.18,f.x+f.y); b*=.75+.35*h21(floor(q))+s*.25; b=mix(b,b*.35,g); em=max(em,.25*(1.-g));
  } else if(pat==14){ // elevator shaft / moving stripes
    float s=grid(vec2(.5,p.y*.25),.03); b=mix(b,b*1.8,s);
  } else if(pat==15){ // cable ribbing
    float s=abs(fract((vL.x+vL.y+vL.z)*14.)-.5); b*=.7+.6*aa(.25,s);
  } else if(pat==16){ // ceiling tiles
    float g=grid(p*.8,.02); b*=.92+.14*h21(floor(p*.8)); b=mix(b,b*.45,g);
  }
}
`;
const SHADE = /* glsl */ `
vec3 celShade(vec3 b,float em,float gl,vec3 N,vec3 V,float rimA){
  float l=dot(N,uKeyDir)*.5+.5;
  // restrained halftone: dots only near the terminator
  vec2 hp=mat2(.866,-.5,.5,.866)*gl_FragCoord.xy/(4.6*uPx); float dots=length(fract(hp)-.5);
  float near=1.-smoothstep(0.,.17,abs(l-.40)); float band=aa(.50,l+ (dots-.36)*.0);
  float ht=(1.-band)*near*(1.-aa(.36*near,dots))*.55; band=max(band,ht);
  vec3 lit=mix(uShade,uKey,band);
  vec3 pl=vec3(0.);
  for(int i=0;i<${NL};i++){ float r=uLP[i].w; vec3 d=uLP[i].xyz-vW; float q=dot(d,d); if(q<r*r){ float t=sqrt(q)+1e-4; float a=1.-t/r; float nd=max(dot(N,d/t)*.8+.2,0.); float x=a*nd; pl+=uLC[i]*(aa(.10,x)*.34+aa(.34,x)*.42+a*a*.25); } }
  vec3 c=b*lit+b*pl*1.05+pl*.05;
  float ndv=max(dot(N,V),0.);
  if(gl>.88){ // chrome: painted environment bands
    vec3 r=reflect(-V,N); float y=r.y+.18*sin(r.x*5.+1.); vec3 e=mix(vec3(.16,.12,.28),vec3(.42,.38,.62),aa(-.35,y)); e=mix(e,vec3(.08,.06,.12),aa(-.05,y)); e=mix(e,mix(uRim,vec3(.75,.8,.95),.5),aa(.12,y)); e=mix(e,vec3(.98,.97,1.),aa(.55,y)); c=mix(c,e*(.75+.25*band)*mix(vec3(1.),b,.45)+pl*.12,.92);
  }
  vec3 H=normalize(uKeyDir+V); float s=pow(max(dot(N,H),0.),mix(10.,70.,gl)); c=mix(c,min(c*1.35+vec3(.42),vec3(1.)),aa(.55,s)*gl*.8);
  float rim=aa(.66,(1.-ndv)*(.82+.28*N.y)+.06); c=mix(c,uRim,rim*rimA*.85);
  c=mix(c,b*1.12,clamp(em,0.,1.));
  return c;
}
void fogIt(inout vec3 c,inout float g,float d){ float f=1.-exp(-pow(d*uFogD,1.6)); f=clamp(f+uFogH*smoothstep(-.3,-4.2,vW.y),0.,1.); c=mix(c,uFog,f); g*=1.-f*.75; }
`;
const FRAG_TOON =
  FRAG_HEAD +
  PATTERNS +
  SHADE +
  /* glsl */ `
uniform float uCut; uniform vec4 uCutP;
void main(){
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(uEye-vW);
  vec3 b=vCol; float em=vMat.x, gl=vMat.y; float pz=vMat.z; int pat=int(pz+.5); float aux=vMat.w; float rf=0.;
  #ifdef ATLAS
    vec2 uv=vUv; vec4 t=texture(uAtlas,uv); 
    if(t.a<.5) discard; b*=t.rgb; 
    float fl=1.; if(pat==1){ float k=floor(uTime*11.+aux*37.); fl=step(.12,h11(k))*.75+.25; if(h11(floor(uTime*.7+aux*9.))>.35) fl=1.; }
    if(pat==2){ float ln=fract(vUv.y*640.-uTime*3.); fl=.82+.18*step(.5,ln); float k=h11(floor(vUv.y*300.)+floor(uTime*14.)); b=mix(b,vec3(k),.10); }
    b*=fl; em*=fl;
  #else
    #ifndef NOPAT
    if(pat>0) pattern(pat,aux,b,em,gl,rf,N);
    if(pat!=11) rf=(vMat.y>.45&&N.y>.8&&pat!=4)?vMat.y:(pat==4?rf:0.);
    #endif
  #endif
  em=max(em,vI.x); // three defines USE_INSTANCING for vertex shaders only; vI defaults to zero
  vec3 c=celShade(b,em,gl,N,V,uRimA*(vI.y>0.?vI.y:1.));
  c=mix(c,uTint.rgb,uTint.a); c+=uFlashL*b*.35*max(N.y*.5+.5,0.);
  float g=em*uGlow; 
  #ifndef NOFOG
  fogIt(c,g,vD);
  #endif
  oC=vec4(c,clamp(g,0.,1.));
  float id=uId; 
  if(vI.z>0.) id=vI.z;
  vec3 nv=normalize(vNv); if(!gl_FrontFacing) nv=-nv;
  oD=vec4(nv.xy,vD,id+clamp(rf,0.,.9));
}`;
const FRAG_FX =
  FRAG_HEAD +
  /* glsl */ `
void main(){
  vec4 t=vec4(1.); 
  #ifdef ATLAS
    t=texture(uAtlas,vUv);
  #endif
  float a=t.a*uAlpha*vI.w; vec3 c=t.rgb*vCol;
  #ifdef SHAFT
    vec2 q=vUv; a*=smoothstep(0.,.35,q.x)*smoothstep(1.,.65,q.x)*pow(q.y,1.4); a*=.75+.25*step(.5,fract(q.x*5.+sin(uTime*.2)));
  #endif
  #ifdef GLASS
    vec2 q=vL.xy; float s=aa(.5,fract((vW.x+vW.y*.8+vW.z)*.45))*(1.-aa(.62,fract((vW.x+vW.y*.8+vW.z)*.45))); a=uAlpha*(.55+s*1.6); c=vCol*(1.+s);
    #ifdef RAIN
      for(int i=0;i<2;i++){ float k=float(i); vec2 g=vec2((vW.x+vW.z)*(7.+k*5.),vW.y*.8+uTime*(.55+k*.3)); float id=floor(g.x); float h=h11(id+k*31.); float y=fract(g.y+h*9.); float x=abs(fract(g.x)-.5+.18*sin(vW.y*9.+h*20.)); float d=step(x,.10)*smoothstep(.55,1.,y)*step(.35,h); a+=d*.35; c=mix(c,vec3(.75,.95,1.),d*.8);} 
    #endif
  #endif
  float g=uGlow; 
  #ifndef NOFOG
  float f=exp(-pow(vD*uFogD,1.6)); a*=mix(.25,1.,f);
  #endif
  if(a<.004) discard;
  oC=vec4(c,a); oD=vec4(0.);
}`;
export const uniform = (v) => ({ value: v });
export function toonMat(o = {}) {
  const defines = {
    ...(o.atlas ? { ATLAS: 1 } : {}),
    ...(o.nofog ? { NOFOG: 1 } : {}),
    ...(o.nopat ? { NOPAT: 1 } : {}),
    ...(o.bias ? { BIAS: o.bias.toFixed(5) } : {}),
  };
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG_TOON,
    defines,
    side: o.side ?? THREE.FrontSide,
    uniforms: {
      ...shared,
      uId: uniform(o.id ?? 1),
      uRimA: uniform(o.rim ?? 0.4),
      uGlow: uniform(o.glow ?? 1),
      uAlpha: uniform(1),
      uTint: uniform(new THREE.Vector4(1, 1, 1, 0)),
      uWob: uniform(0),
    },
    polygonOffset: !!o.offset,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}
export function fxMat(o = {}) {
  const defines = {
    ...(o.atlas ? { ATLAS: 1 } : {}),
    ...(o.shaft ? { SHAFT: 1 } : {}),
    ...(o.glass ? { GLASS: 1 } : {}),
    ...(o.rain ? { RAIN: 1 } : {}),
    ...(o.nofog ? { NOFOG: 1 } : {}),
    ...(o.bias ? { BIAS: o.bias.toFixed(5) } : {}),
  };
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG_FX,
    defines,
    side: o.side ?? THREE.DoubleSide,
    uniforms: {
      ...shared,
      uId: uniform(0),
      uRimA: uniform(0),
      uGlow: uniform(o.glow ?? 1),
      uAlpha: uniform(o.alpha ?? 1),
      uTint: uniform(new THREE.Vector4()),
      uWob: uniform(0),
    },
    transparent: true,
    depthWrite: false,
    depthTest: o.depthTest ?? true,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: !!o.offset,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}
// ---------- sky ----------
export function skyMat() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      ...shared,
      uTop: uniform(c3(0x100a22)),
      uHor: uniform(c3(0x7a2a78)),
      uBolt: uniform(0),
      uScroll: uniform(0),
      uCity: uniform(1),
    },
    vertexShader: `out vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
    fragmentShader: `precision highp float; layout(location=0) out vec4 oC; layout(location=1) out vec4 oD; in vec3 vP; uniform float uTime,uBolt,uScroll,uCity; uniform vec3 uTop,uHor,uFog;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    void main(){ vec3 d=normalize(vP); float y=d.y; float a=atan(d.x,d.z); vec3 c=mix(uHor,uTop,smoothstep(-.05,.45,y)); 
      float cl=sin(a*3.+uTime*.03+sin(y*14.+a*2.)*.7)+sin(a*7.-uTime*.05+y*22.)*.5; float cb=smoothstep(.35,.42,cl*.5+.2)*smoothstep(.02,.25,y); c=mix(c,c*.62+uHor*.12,cb*.8); c+=uBolt*vec3(.55,.6,.85)*(.35+.65*cb)*smoothstep(-.1,.5,y);
      float g=0.;
      if(uCity>.5) for(int i=0;i<3;i++){ float k=float(i); float n=26.+k*16.; float x=a/6.2831*n*2.+k*3.7; float id=floor(x); float w=h(vec2(id,k)); float top=.02+w*(.30-.07*k)-.05*k-uScroll*.0; float f=fract(x); 
        float b=step(y,top)*step(.04,f)*step(f,.98-.2*h(vec2(id,k+5.))); vec3 bc=mix(vec3(.09,.06,.16),uHor*.55,.65-k*.28); 
        vec2 wv=vec2(f*7.,(y+1.)*(70.-k*14.)); vec2 wi=floor(wv); vec2 wf=fract(wv); float on=step(.70,h(wi+id*3.1+k))*step(.25,wf.x)*step(wf.x,.75)*step(.3,wf.y)*step(wf.y,.8); vec3 wc=h(wi.yy+id)>.6?vec3(1.,.35,.62):h(wi.yy+id)>.3?vec3(.25,.8,.78):vec3(.95,.92,.86); 
        c=mix(c,bc,b); c=mix(c,wc*.85,b*on*.85); g=max(g*(1.-b),b*on*.45); }
      oC=vec4(c,g); oD=vec4(0.,0.,300.,0.); }`,
  });
}
// ---------- composite ----------
const FSV = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const fsMat = (frag, uniforms, defines = {}) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FSV,
    fragmentShader: 'precision highp float; in vec2 vUv; layout(location=0) out vec4 o;\n' + frag,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
  });
export class Gfx {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      depth: false,
      powerPreference: 'high-performance',
    }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.autoClear = false;
    r.info.autoReset = false;
    r.debug.checkShaderErrors = true;
    this.scene = new THREE.Scene();
    this.vmScene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.cam = new THREE.PerspectiveCamera(72, 1.6, 0.06, 400);
    this.cam.rotation.order = 'YXZ';
    this.vmCam = new THREE.PerspectiveCamera(52, 1.6, 0.02, 12);
    this.scale = 1;
    this.dyn = 1;
    this.quality = 2;
    this.ft = 16;
    this.maxPR = 1.6;
    this.tri = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
      ),
      null,
    );
    this.tri.frustumCulled = false;
    this.fsScene = new THREE.Scene();
    this.fsScene.add(this.tri);
    this.fsCam = new THREE.Camera();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), skyMat());
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
    this.mkMats();
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  mkMats() {
    const U = (this.U = {
      tC: uniform(null),
      tD: uniform(null),
      tB: uniform(null),
      tB2: uniform(null),
      uRes: uniform(new THREE.Vector2()),
      uOut: uniform(new THREE.Vector2()),
      uTime: shared.uTime,
      uTan: uniform(new THREE.Vector2()),
      uProj: uniform(new THREE.Vector4()),
      uFog: shared.uFog,
      uFogD: shared.uFogD,
      uVhs: uniform(1),
      uDanger: uniform(0),
      uHurt: uniform(new THREE.Vector3()),
      uCA: uniform(0),
      uFocus: uniform(0),
      uBolt: uniform(0),
      uStatic: uniform(0),
      uSSR: uniform(1),
      uInkW: uniform(1),
      uFade: uniform(0),
      uSpeed: uniform(0),
      uTvm: uniform(new THREE.Vector2()),
    });
    this.mBright = fsMat(
      `uniform sampler2D tC; uniform vec2 uRes; void main(){ vec2 e=1.5/uRes; vec3 s=vec3(0.); for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2){ vec4 c=texture(tC,vUv+vec2(x,y)*e); s+=c.rgb*c.a; } o=vec4(s*.25,1.); }`,
      U,
    );
    this.mBlur = fsMat(
      `uniform sampler2D tS; uniform vec2 uDir; void main(){ vec3 s=texture(tS,vUv).rgb*.227; s+=(texture(tS,vUv+uDir*1.385).rgb+texture(tS,vUv-uDir*1.385).rgb)*.316; s+=(texture(tS,vUv+uDir*3.231).rgb+texture(tS,vUv-uDir*3.231).rgb)*.0703; o=vec4(s,1.); }`,
      { tS: uniform(null), uDir: uniform(new THREE.Vector2()) },
    );
    this.mFinal = fsMat(
      /* glsl */ `
uniform sampler2D tC,tD,tB,tB2; uniform vec2 uRes,uOut,uTan,uTvm; uniform float uTime,uFogD,uVhs,uDanger,uCA,uFocus,uBolt,uStatic,uSSR,uInkW,uFade,uSpeed; uniform vec3 uFog,uHurt;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec4 D(vec2 u){return texture(tD,u);}
float edge(vec2 uv,vec4 c,float t){
  vec2 e=t/uRes; float s=0.; float cid=floor(c.w); float fg=smoothstep(8.,60.,c.z);
  vec2 o4[4]=vec2[4](vec2(1.,0.),vec2(-1.,0.),vec2(0.,1.),vec2(0.,-1.));
  for(int i=0;i<4;i++){ vec4 n=D(uv+o4[i]*e); float md=min(c.z,n.z); float dd=abs(n.z-c.z)/md; 
    float nz=sqrt(max(0.,1.-dot(c.xy,c.xy))); float gr=mix(.10,.035,clamp(nz,0.,1.));
    float ds=smoothstep(gr,gr*2.,dd); vec2 dn=n.xy-c.xy; float ns=smoothstep(.25,.6,dot(dn,dn))*(1.-fg*.9); float is=step(.5,abs(floor(n.w)-cid)); s+=max(max(ds,ns*.85),is); }
  return clamp(s*.5,0.,1.);
}
void main(){
  vec2 uv=vUv; float t=uTime;
  // tape warp
  float wob=0.; if(uVhs>0.){ wob+=(sin(uv.y*9.+t*1.7)*.0002+ (h21(vec2(floor(uv.y*180.),floor(t*24.)))-.5)*.0004)*uVhs; float band=smoothstep(.02,.0,abs(uv.y-fract(t*.11)))*.0022*uVhs; wob+=band; }
  wob+=uStatic*(h21(vec2(floor(uv.y*70.),floor(t*30.)))-.5)*.09; uv.x+=wob;
  vec4 d=D(uv); float hands=step(19.5,d.w);
  float px=uRes.y/900.; float th=(hands>.5?1.9:clamp(9./max(d.z,.5),.75,1.9))*px*uInkW;
  float ca=(uCA+.00055*uVhs)*(1.-hands*.6);
  vec4 cc=texture(tC,uv); vec3 c=cc.rgb;
  if(ca>.0001){ c.r=texture(tC,uv+vec2(ca,0.)).r; c.b=texture(tC,uv-vec2(ca,0.)).b; }
  // screen-space reflections on glossy floors
  #ifdef SSR
  float rf=fract(d.w); if(uSSR>.5 && rf>.05 && hands<.5 && d.z<45.){
    vec3 P=vec3((uv*2.-1.)*uTan*d.z,-d.z); vec3 N=vec3(d.xy,sqrt(max(0.,1.-dot(d.xy,d.xy)))); vec3 Rd=reflect(normalize(P),N); Rd.x+=(h21(uv*uRes)-.5)*.05; float st=.22+d.z*.03; vec3 q=P; vec3 hit=vec3(0.); float ha=0.; 
    for(int i=0;i<16;i++){ q+=Rd*st; st*=1.17; if(q.z>-.1) break; vec2 s=q.xy/(-q.z*uTan)*.5+.5; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.) break; vec4 e=D(s); if(e.w>19.5) continue; float dz=-q.z-e.z; if(dz>0.&&dz<st*1.6+.15){ vec4 k=texture(tC,s); hit=k.rgb*(1.+k.a*.6); vec2 fe=smoothstep(vec2(0.),vec2(.12),s)*smoothstep(vec2(1.),vec2(.88),s); ha=fe.x*fe.y*(1.-float(i)/18.); break; } }
    float fr=.24+.55*pow(1.-max(dot(-normalize(P),N),0.),2.5); c=mix(c,hit*(.55+.45*c/(max(max(c.r,c.g),c.b)+.05)),ha*rf*fr);
  }
  #endif
  float ink=edge(uv,d,th); float fg=exp(-pow(d.z*uFogD,1.6)); vec3 ic=mix(uFog*.75,vec3(.078,.063,.122),hands>.5?1.:clamp(fg*1.15,0.,1.)); if(d.z>250.) ink*=.0; c=mix(c,ic,ink*(1.-cc.a*.55*(1.-hands)));
  vec3 bl=texture(tB,uv).rgb*.62+texture(tB2,uv).rgb*.75; c+=bl*(1.-c*.45);
  // speed streaks at the rim
  vec2 cv=(vUv-.5)*vec2(uOut.x/uOut.y,1.); float rad=length(cv);
  if(uSpeed>.01){ float an=atan(cv.y,cv.x); float k=h21(vec2(floor(an*42.),floor(t*18.))); float s=step(.86,k)*smoothstep(.44,.95,rad+k*.1)*uSpeed*(1.-hands); c=mix(c,vec3(.95,.94,.9),s*.38); }
  // focus tint
  if(uFocus>.0){ float lum=dot(c,vec3(.3,.55,.15)); vec3 f=mix(vec3(lum)*vec3(.55,.95,1.05),c,.45); c=mix(c,f,uFocus*(1.-hands*.7)*.85); c+=uFocus*.05*smoothstep(.3,.9,rad)*vec3(.1,.9,.85); }
  float vg=smoothstep(.55,1.15,rad); c*=1.-vg*.42;
  float pulse=.65+.35*sin(t*9.); c=mix(c,vec3(.75,.04,.1),uDanger*pulse*smoothstep(.42,1.02,rad)*.55);
  if(uHurt.z>.0){ vec2 dir=normalize(cv+1e-5); float al=max(dot(dir,uHurt.xy),0.); c=mix(c,vec3(1.,.165,.165),uHurt.z*smoothstep(.28,.75,rad)*pow(al,2.5)*.8); }
  // tape
  float sl=sin(vUv.y*uOut.y*1.5708); c*=1.-uVhs*.045*(sl*.5+.5); c+=(h21(vUv*uOut+fract(t)*91.)-.5)*(.03*uVhs+uStatic*.5); 
  float drop=step(.9985,h21(vec2(floor(vUv.y*220.),floor(t*13.))))*step(h21(vec2(floor(vUv.x*22.),floor(t*13.))),.25); c=mix(c,vec3(.9),drop*uVhs*.35);
  c=mix(c,vec3(.078,.063,.122),uFade); o=vec4(clamp(c,0.,1.),1.);
}`,
      U,
      { SSR: 1 },
    );
  }
  setQuality(q) {
    this.quality = q;
    this.maxPR = [0.75, 1.1, 1.6][q];
    this.mFinal.defines = q > 0 ? { SSR: 1 } : {};
    this.mFinal.needsUpdate = true;
    this.resize();
  }
  resize() {
    const w = Math.max(2, innerWidth),
      h = Math.max(2, innerHeight);
    const pr = Math.min(devicePixelRatio || 1, this.maxPR);
    this.outW = Math.floor(w * pr);
    this.outH = Math.floor(h * pr);
    this.r.setPixelRatio(1);
    this.r.setSize(this.outW, this.outH, false);
    this.r.domElement.style.width = w + 'px';
    this.r.domElement.style.height = h + 'px';
    this.aspect = w / h;
    this.cam.aspect = this.vmCam.aspect = this.aspect;
    this.cam.updateProjectionMatrix();
    this.vmCam.updateProjectionMatrix();
    this.allocate();
  }
  allocate() {
    const w = Math.max(64, Math.floor(this.outW * this.dyn)),
      h = Math.max(64, Math.floor(this.outH * this.dyn));
    if (this.rt && this.rt.width === w && this.rt.height === h) return;
    this.rt?.dispose();
    this.b1?.dispose();
    this.b2?.dispose();
    this.b3?.dispose();
    this.b4?.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      count: 2,
      depthBuffer: true,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    this.rt.textures[1].type = THREE.HalfFloatType;
    this.rt.textures[1].minFilter = this.rt.textures[1].magFilter = THREE.NearestFilter;
    const mk = (d) =>
      new THREE.WebGLRenderTarget(Math.max(8, (w / d) | 0), Math.max(8, (h / d) | 0), {
        depthBuffer: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    this.b1 = mk(4);
    this.b2 = mk(4);
    this.b3 = mk(12);
    this.b4 = mk(12);
    shared.uPx.value = h / 900;
  }
  adapt(ms) {
    // resolution follows frame time
    this.ft = this.ft * 0.95 + ms * 0.05;
    this.adT = (this.adT || 0) + ms;
    if (this.adT < 900 || document.hidden) return;
    this.adT = 0;
    let d = this.dyn;
    if (this.ft > 19.5) d -= 0.1;
    else if (this.ft > 17.6) d -= 0.04;
    else if (this.ft < 14.5) d += 0.05;
    d = clamp(d, 0.5, 1);
    if (Math.abs(d - this.dyn) > 0.02) {
      this.dyn = d;
      this.allocate();
    }
  }
  fs(mat, target) {
    this.tri.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.fsScene, this.fsCam);
  }
  render(showVM) {
    if (G.noDraw) return;
    const r = this.r,
      U = this.U;
    r.info.reset();
    shared.uEye.value.copy(this.cam.position);
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(this.scene, this.cam);
    if (showVM) {
      // own pass: depth cleared so hands never clip through walls
      r.clearDepth();
      const s = shared;
      const fog = s.uFogD.value,
        fh = s.uFogH.value,
        eye = s.uEye.value.clone(),
        key = s.uKeyDir.value.clone();
      s.uFogD.value = 0;
      s.uFogH.value = 0;
      s.uEye.value.set(0, 0, 0);
      s.uKeyDir.value.set(-0.35, 0.75, 0.55).normalize();
      const save = [];
      for (let i = 0; i < NL; i++) {
        const L = s.uLP.value[i];
        save.push(L.x, L.y, L.z, L.w);
        this._v = this._v || new THREE.Vector3();
        this._v.set(L.x, L.y, L.z).applyMatrix4(this.cam.matrixWorldInverse);
        L.set(this._v.x, this._v.y, this._v.z, L.w);
      }
      r.render(this.vmScene, this.vmCam);
      for (let i = 0; i < NL; i++) s.uLP.value[i].fromArray(save, i * 4);
      s.uFogD.value = fog;
      s.uFogH.value = fh;
      s.uEye.value.copy(eye);
      s.uKeyDir.value.copy(key);
    }
    U.tC.value = this.rt.textures[0];
    U.tD.value = this.rt.textures[1];
    U.uRes.value.set(this.rt.width, this.rt.height);
    U.uOut.value.set(this.outW, this.outH);
    const th = Math.tan((this.cam.fov * Math.PI) / 360);
    U.uTan.value.set(th * this.aspect, th);
    this.fs(this.mBright, this.b1);
    const bl = (src, dst, x, y) => {
      this.mBlur.uniforms.tS.value = src.texture;
      this.mBlur.uniforms.uDir.value.set(x / src.width, y / src.height);
      this.fs(this.mBlur, dst);
    };
    bl(this.b1, this.b2, 1, 0);
    bl(this.b2, this.b1, 0, 1);
    bl(this.b1, this.b3, 2, 0);
    bl(this.b3, this.b4, 0, 1);
    bl(this.b4, this.b3, 1.6, 0);
    U.tB.value = this.b1.texture;
    U.tB2.value = this.b3.texture;
    this.fs(this.mFinal, null);
  }
}
// Dynamic light slots: 0 = muzzle/explosion, 1.. = nearest neon
export function setLights(list, eye) {
  const L = shared.uLP.value,
    C = shared.uLC.value;
  const a = list;
  for (const l of a) l._d = (l.x - eye.x) ** 2 + (l.z - eye.z) ** 2 + (l.y - eye.y) ** 2 - l.r * l.r;
  a.sort((p, q) => p._d - q._d);
  for (let i = 1; i < NL; i++) {
    const l = a[i - 1];
    if (l && l._d < 1600) {
      L[i].set(l.x, l.y, l.z, l.r);
      const k = l.k ?? 1;
      C[i].set(l.cr * k, l.cg * k, l.cb * k);
    } else {
      L[i].set(0, -99, 0, 0.1);
      C[i].set(0, 0, 0);
    }
  }
}
export const mkLight = (x, y, z, r, hex, k = 1) => {
  const c = c3(hex);
  return { x, y, z, r, cr: c.r, cg: c.g, cb: c.b, k };
};
