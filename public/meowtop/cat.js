import * as T from './three.module.min.js';
/* Made by site/build.py from src/web/cat.js in the desktop-cat project. Change it there, not here. */

/**
 * Puts the cat on a page. `root` must be position: relative; the cat is placed inside it and walks on the top edges of every
 * [data-ledge] element in it (data-ledge="wide" = the full width of the page, anything else = just that element).
 */
export async function startCat({ root, canvas, hit, stage, base, scale, onAct = () => {}, onLook = () => {} }) {
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gone = new AbortController(),
  on = (n, f) => addEventListener(n, f, { signal: gone.signal, passive: true });
let abed = false;

/* ---------- data: base64 binary, laid out as cat.json describes ---------- */
const get = (f) => fetch(base + f).then((r) => (r.ok ? r : Promise.reject(new Error(f + ' ' + r.status))));
const [man, zip] = await Promise.all([get('cat.json').then((r) => r.json()), get('cat.bin.gz').then((r) => r.arrayBuffer())]);
const info = man._;
// Some servers unpack .gz files on the way
const packed = new Uint8Array(zip, 0, 2)[0] == 0x1f;
const buf = {
  buffer: packed ? await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : zip,
};
const AT = { float32: Float32Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array };
const arr = (k) => {
  const [o, n, t] = man[k];
  return new AT[t](buf.buffer, o, n);
};
const attr = (k, norm = false, inst = false) => new (inst ? T.InstancedBufferAttribute : T.BufferAttribute)(arr(k), man[k][3], norm);

/* ---------- shared GLSL ---------- */
const NB = info.bones.length;
const U = {
  B: { value: info.bones.map(() => new T.Matrix4()) },
  L: { value: new T.Vector3() },
  SM: { value: null },
  SV: { value: new T.Matrix4() },
  time: { value: 0 },
  breath: { value: 0 },
  roundf: { value: 0 },
  earK: { value: 0 },
  lid: { value: 0 },
  drop: { value: 0 },
  eyeS: { value: 1 },
  longf: { value: 1 },
  tailf: { value: 1 },
  legf: { value: 1 },
  eyeD: { value: 0 },
  cNose: { value: new T.Color() },
  cIris: { value: new T.Color() },
  cIris2: { value: new T.Color() },
  chonk: { value: 0 },
  jig: { value: new T.Vector3() },
  blade: { value: new T.Vector4() },
  furLen: { value: 1 },
  wide: { value: 1 },
  px: { value: 0.001 },
  mode: { value: 0 },
  pupil: { value: 0.2 },
  look: { value: new T.Vector2() },
};
const COMMON = `
precision highp float;precision highp int;
uniform vec3 L;uniform sampler2D SM;uniform mat4 SV;
uniform vec3 cNose;
const vec3 KEY=vec3(2.45,2.27,2.05),SKY=vec3(.68,.67,.65),GND=vec3(.24,.23,.22),BACK=vec3(.030,.052,.058);
vec3 hemi(vec3 n){return mix(GND,SKY,n.y*.5+.5)*.80;}
// studio: gradient walls, a large softbox at the key light, a strip light behind
vec3 env(vec3 d){vec3 c=mix(GND*.4,SKY*.55,smoothstep(-.3,.8,d.y));vec3 r=normalize(cross(vec3(0,1,0),L)),u=cross(L,r);
 float k=dot(d,L);vec2 q=vec2(dot(d,r),dot(d,u))/max(k,.01);float b=k>0.?smoothstep(.36,.30,abs(q.x))*smoothstep(.30,.25,abs(q.y)):0.;
 b*=.75+.25*step(.012,abs(q.x));c+=b*vec3(9.,8.6,8.);c+=vec3(1.4,1.6,1.8)*smoothstep(.93,.97,dot(d,normalize(vec3(-L.x,.25,-L.z))));return c;}
float shade(vec3 w,float bias){vec4 s=SV*vec4(w,1.);vec3 p=s.xyz*.5+.5;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)return 1.;float a=0.;
 for(int i=0;i<12;i++){float t=float(i)*2.4,r=sqrt((float(i)+.5)/12.)*.011;a+=step(p.z-bias,texture2D(SM,p.xy+r*vec2(cos(t),sin(t))).r);}return a/12.;}
float shade4(vec3 w,float bias){vec4 s=SV*vec4(w,1.);vec3 p=s.xyz*.5+.5;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.)return 1.;const float e=.0045;return .25*(step(p.z-bias,texture2D(SM,p.xy+vec2(e,e)).r)+step(p.z-bias,texture2D(SM,p.xy+vec2(-e,e)).r)+step(p.z-bias,texture2D(SM,p.xy+vec2(e,-e)).r)+step(p.z-bias,texture2D(SM,p.xy-vec2(e,e)).r));}
vec3 tone(vec3 x){x*=.92;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
const eyeC = info.eye[0].map((v) => Math.abs(v).toFixed(4));
const SKIN0 = `
const float BLX=${Math.sign(info.bones.find((b) => b[0] == 'scapula.L')[2][0]).toFixed(1)};
const vec3 EYE=vec3(${eyeC});
uniform mat4 B[${NB}];uniform vec3 jig;uniform vec4 blade;uniform float breath,chonk,roundf,earK,lid,drop,eyeS,eyeD;
// weight gain in rest pose (cm): flanks widen, belly sags, legs shorten under it, scruff and cheeks fill out; eyes and paws stay put
vec3 fat(vec3 p,vec3 n){float x=p.x,y=p.y,z=p.z,c=chonk,a=z+1.;
 float side=.62*exp(-a*a/170.)*mix(.12,1.,smoothstep(5.,14.,y))*smoothstep(29.,23.,y);
 float sag=3.2*(1.-.62*smoothstep(2.,6.3,drop))*exp(-(z+2.)*(z+2.)/110.)*smoothstep(2.,12.,y)*(1.-smoothstep(13.,21.,y));
 float back=.8*exp(-a*a/120.)*smoothstep(20.,24.,y);
 float neck=1.35*exp(-((y-21.5)*(y-21.5)+(z-14.5)*(z-14.5))/26.);
 float limb=.42*smoothstep(3.,8.,y)*(1.-smoothstep(11.,17.,y))+.45*(1.-smoothstep(-20.,-14.,z));
 if(y>28.8&&abs(x)>1.&&z<22.){float s=sign(x);vec3 b=vec3(s*2.28,29.6,19.04),U=normalize(vec3(s*.37,.929,.005)),F=vec3(s*.467,-.19,.864);F=normalize(F-U*dot(F,U));vec3 d=p-b;float h=dot(d,U),q=dot(d,F),e=max(h-.8,0.),a=earK*e;
  if(abs(earK)>.01){float g=smoothstep(.0,.35,e);p+=U*(min(h,.8)+sin(a)/earK+q*sin(a)-h)*g+F*(q*cos(a)-(1.-cos(a))/earK-q)*g;}}
 if(z>20.){vec3 d=p-vec3(sign(x)*EYE.x,EYE.yz);float R=length(d),v=d.y/R,w=smoothstep(2.5,1.3,R)*step(-.6,d.z),a=lid*w*(.80*smoothstep(.02,.38,v)-.32*smoothstep(.02,.38,-v));p.y+=d.y*(cos(a)-1.)-d.z*sin(a);p.z+=d.y*sin(a)+d.z*(cos(a)-1.);vec3 E=vec3(sign(x)*EYE.x,EYE.yz);float ax=abs(p.x);p+=(p-E)*(eyeS-1.)*(1.-smoothstep(1.3,2.9,R));p.x+=sign(x)*eyeD*(1.-smoothstep(1.35,3.3,R))*smoothstep(0.,.8,ax);}
 float hd=roundf*smoothstep(20.,24.,y)*smoothstep(12.,16.,z)*(1.-smoothstep(20.,23.,z));p.x+=sign(x)*.92*hd*smoothstep(.9,3.6,abs(x));p.y+=hd*(.55*smoothstep(28.3,31.,y)-.75*(1.-smoothstep(23.6,26.2,y)));
 float lr=clamp((y-2.3)/11.,0.,1.);p.y-=drop*mix(lr,lr*lr*(3.-2.*lr),.25);
 float ck=.72*exp(-((y-25.3)*(y-25.3)+(z-18.6)*(z-18.6))/15.)*(1.-smoothstep(26.4,28.6,y))*smoothstep(1.,4.,abs(x));
 {float L_=BLX*x;vec2 b=L_>0.?blade.xy:blade.zw;vec3 d=vec3(abs(x)-1.7,y-23.6,z-9.2-b.y)/vec3(1.25,2.5,2.2);p+=vec3(0.,1.05,0.)*b.x*exp(-dot(d,d))+n*.55*b.x*exp(-dot(d,d)*.7);}
 p+=jig*exp(-(z+1.)*(z+1.)/75.)*(1.-smoothstep(9.5,17.,y))*(.40+.80*max(chonk,0.));
 return p+c*(vec3(x*side+sign(x)*ck,back-sag,0.)+n*(neck+limb));}
void plump(inout vec3 p,inout vec3 n){vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,t),q=fat(p,n);
 n=normalize(cross(fat(p+t*.1,n)-q,fat(p+b*.1,n)-q));p=q;}
attribute vec4 bone,wgt;
mat4 sk(){return B[int(bone.x+.5)]*wgt.x+B[int(bone.y+.5)]*wgt.y+B[int(bone.z+.5)]*wgt.z+B[int(bone.w+.5)]*wgt.w;}
vec3 puff(vec3 p,vec3 n){float z=(p.z-2.)/7.;return p+n*breath*exp(-z*z)*smoothstep(26.,17.,p.y)*smoothstep(9.,13.,p.y);}
`;
const eyeAxes = (() => {
  const n = (v) => {
      const l = Math.hypot(...v);
      return v.map((x) => x / l);
    },
    x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    h = ([a, b, c]) => [a, b * -0.1045 + c * 0.9945, b * 0.9945 + c * 0.1045],
    D = n([0.3, 1, 0.1]),
    R = n(x(D, n([-0.22, 0, 1]))),
    U = x(R, D);
  return [R, U, D].map((v) => `vec3(${h(v).map((k) => k.toFixed(5))})`);
})();
const SKIN = `
float lidK,lidA,lidS,lidM;const vec3 EYE=vec3(${eyeC}),EX=${eyeAxes[0]},EY=${eyeAxes[1]},EZ=${eyeAxes[2]};const float ER=${info.eye[2].toFixed(4)};const float BLX=${Math.sign(info.bones.find((b) => b[0] == 'scapula.L')[2][0]).toFixed(1)};
uniform mat4 B[${NB}];uniform vec3 jig;uniform vec4 blade;uniform float breath,chonk,lid,drop,eyeS,eyeD;
attribute vec4 bone,wgt;attribute vec3 bp,bn;
mat4 sk(){return B[int(bone.x+.5)]*wgt.x+B[int(bone.y+.5)]*wgt.y+B[int(bone.z+.5)]*wgt.z+B[int(bone.w+.5)]*wgt.w;}
mat3 lidJ;
vec3 lidMap(vec3 p){lidA=0.;lidK=0.;lidM=0.;float sx=p.x<0.?-1.:1.,sc=ER*eyeS;vec3 E=vec3(EYE.x+eyeD,EYE.y-drop,EYE.z),d=(vec3(p.x*sx,p.yz)-E)/sc;float R=length(d);if(R>2.3||R<.5)return p;vec3 u=d/R;float w=dot(u,EX),v=dot(u,EY),z=dot(u,EZ),t=clamp(w/.898,-1.,1.),at=abs(t),cp=sqrt(max(1.-w*w,.02)),f=atan(v,z);
   float fu=asin(clamp(.542*(1.-pow(at,2.4))*(1.-.06*t)/cp,0.,1.)),fl=-asin(clamp(.5185*(1.-pow(at,2.2))*(1.+.10*t)/cp,0.,1.)),sl=smoothstep(.45,1.,lid),c=mix(.0,-.30,sl)*(1.-t*t)-(.10+.26*sl)*t,g=f;
   if(f>.5*(fu+fl)){float top=1.62,m=mix(fu,c+.012,lid)-fu;if(f<top)g=f+m*(1.-smoothstep(0.,1.,max(f-fu,0.)/(top-fu)));}else{float bot=-1.60,m=mix(fl,c-.012,lid)-fl;if(f>bot)g=f+m*(1.-smoothstep(0.,1.,max(fl-f,0.)/(fl-bot)));}
   float k=(1.-smoothstep(1.2,1.95,R))*smoothstep(-.25,.15,z);vec3 q=EX*w+cp*(EY*sin(g)+EZ*cos(g));float R2=R<1.35&&R>1.?max(R,1.+.115*lid*(1.-at*at*at)):R;vec3 m=(q*R2-u*R)*sc*k;lidK=lid*k*smoothstep(.02,.35,abs(g-f));lidA=(g-f)*k;lidM=k*lid*(1.-smoothstep(.10,.42,f>0.?f-fu:fl-f));return p+vec3(m.x*sx,m.yz);}
vec3 lidNor(vec3 n){if(lidS<.5)return n;vec3 a=normalize(cross(n,abs(n.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(n,a),q=cross(lidJ*a,lidJ*b);float l=length(q);return l>1e-4?normalize(mix(n,q/l,.999)):n;}
vec3 lidVec(vec3 v){if(lidS<.5)return v;vec3 q=lidJ*v;return normalize(q+v*.02);}
vec3 dyn(vec3 r){vec3 p=bp;lidM=0.;lidK=0.;lidA=0.;lidS=0.;
 if(r.z<20.){float z=(r.z-2.)/7.;p+=bn*breath*exp(-z*z)*smoothstep(26.,17.,r.y)*smoothstep(9.,13.,r.y)+jig*exp(-(r.z+1.)*(r.z+1.)/75.)*(1.-smoothstep(9.5,17.,r.y))*(.40+.80*max(chonk,0.));
  vec2 b=BLX*r.x>0.?blade.xy:blade.zw;if(b.x>.01&&r.y>16.){vec3 d=vec3(abs(r.x)-1.7,r.y-23.6,r.z-9.2-b.y)/vec3(1.25,2.5,2.2);float e=exp(-dot(d,d));p+=vec3(0.,1.05,0.)*b.x*e+bn*.55*b.x*e;}}
 else if(lid>.001&&r.z>20.){vec3 q=lidMap(p);if(lidK>0.||lidA!=0.){float k0=lidK,a0=lidA,m0=lidM,e=.03;for(int i=0;i<3;i++){vec3 h=vec3(0.);h[i]=e;lidJ[i]=(lidMap(p+h)-q)/e;}lidK=k0;lidA=a0;lidM=m0;lidS=1.;p=q;}}
 return p;}
`;
const mk = (vs, fs, o = {}) =>
  new T.RawShaderMaterial({
    uniforms: U,
    vertexShader: `precision highp float;precision highp int;uniform mat4 projectionMatrix,viewMatrix;uniform vec3 cameraPosition;\n` + vs,
    fragmentShader: COMMON + `uniform vec3 cameraPosition;\n` + fs,
    ...o,
  });

/* ---------- body: skin, clay, weights ---------- */
const tri = (q) => {
  const o = new Uint32Array(q.length * 1.5);
  for (let i = 0, j = 0; i < q.length; i += 4) {
    o[j++] = q[i];
    o[j++] = q[i + 1];
    o[j++] = q[i + 2];
    o[j++] = q[i];
    o[j++] = q[i + 2];
    o[j++] = q[i + 3];
  }
  return o;
};
const bodyG = new T.BufferGeometry();
bodyG.setAttribute('position', attr('bPos'));
bodyG.setAttribute('nor', attr('bNor', true));
bodyG.setAttribute('bone', attr('bBone'));
bodyG.setAttribute('wgt', attr('bWgt', true));
bodyG.setAttribute('mask', attr('bMask', true));
const bCol = new T.BufferAttribute(new Uint8Array((man.bPos[1] / 3) * 4), 4, true);
bodyG.setAttribute('col', bCol);
bodyG.setAttribute('skinm', attr('bSkin', true));
{
  const bi = arr('bBone'),
    bw = arr('bWgt'),
    n = bi.length / 4,
    c = new Float32Array(n * 3),
    col = info.bones.map((b, i) => new T.Color().setHSL((i * 0.381966) % 1, 0.62, 0.52));
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++) {
      const w = bw[4 * i + k] / 255,
        q = col[bi[4 * i + k]];
      c[3 * i] += q.r * w;
      c[3 * i + 1] += q.g * w;
      c[3 * i + 2] += q.b * w;
    }
  bodyG.setAttribute('wcol', new T.BufferAttribute(c, 3));
}
bodyG.setIndex(new T.BufferAttribute(tri(arr('bQuad')), 1));
const bodyVS =
  SKIN +
  `attribute vec3 position,wcol;attribute vec4 nor,mask,skinm,col;varying vec3 vK;varying vec3 vP,vN,vR,vC;varying vec4 vM,vS;
void main(){mat4 m=sk();vec3 p=dyn(position),n=lidNor(bn);vec4 w=m*vec4(p,1.);vP=w.xyz;vN=mat3(m)*n;vR=position;vM=mask;vS=skinm;vK=col.rgb*col.rgb*mix(vec3(1.),vec3(.78,.71,.64),lidK);vC=wcol;gl_Position=projectionMatrix*viewMatrix*w;}`;
const bodyM = mk(
  bodyVS,
  `uniform float mode,lid;varying vec3 vP,vN,vR,vC,vK;varying vec4 vM,vS;
float ggx(float nh,float r){float a=r*r,a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.14159*d*d);}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);{float nv=dot(N,V);if(nv<0.)N=normalize(N-1.8*V*nv);}float sh=shade(vP+N*.25,.004),ao=vM.w;
 float nose=vS.x,rim=vS.y,pad=vS.z,inner=vS.w;vec3 alb;float ro=.62,sp=.04;
 if(mode<1.5){
  vec3 c=vK*(mode<.5?.40:.85);
  c=mix(c,cNose*vec3(1.15,.95,.9),inner*.62);c=mix(c,cNose,nose);c=mix(c,vec3(.012,.009,.008),smoothstep(.70*lid,1.,rim));c=mix(c,mix(vec3(.035,.022,.02),cNose*vec3(1.05,.92,.92),step(.45,cNose.r)),pad);
  // pebbled nose leather and a wet lid margin
  float wet=max(nose,rim);if(wet>.02){vec3 q=vR*17.;float e=.35;vec3 g=vec3(vn(q+vec3(e,0,0))-vn(q-vec3(e,0,0)),vn(q+vec3(0,e,0))-vn(q-vec3(0,e,0)),vn(q+vec3(0,0,e))-vn(q-vec3(0,0,e)));N=normalize(N-.55*nose*g);c*=mix(1.,.72+.5*vn(q),nose);}
  ro=mix(.62,.36,wet);alb=c;
 }else if(mode<2.5){alb=vec3(.52,.49,.45);ro=.5;}else{alb=vC*vC*.62;ro=.6;}
 float nl=dot(N,L),wrap=mode<1.5?.25:.1;vec3 H=normalize(L+V);
 vec3 sss=mode<1.5?cNose*(max(nose,inner*.9))*smoothstep(-.6,.3,nl)*smoothstep(.5,-.1,nl)*.8:vec3(0);
 vec3 col=alb*(KEY*(max((nl+wrap)/(1.+wrap),0.)*sh)+hemi(N)*ao)+sss*sh;
 float f=sp+(1.-sp)*pow(1.-max(dot(N,V),0.),5.)*.6;col+=ggx(max(dot(N,H),0.),ro)*sp*KEY*max(nl,0.)*sh*.9;
 vec3 R=reflect(-V,N);col+=f*hemi(R)*ao*(1.-ro)*1.4;
 gl_FragColor=vec4(tone(col),1.);}`,
  { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 },
);
const scene = new T.Scene(),
  add = (g, m, o = 0) => {
    const x = new T.Mesh(g, m);
    x.frustumCulled = false;
    x.renderOrder = o;
    scene.add(x);
    return x;
  };
const body = add(bodyG, bodyM, 0);

/* ---------- quad edges ---------- */
const edgeG = new T.BufferGeometry();
for (const k of ['position', 'nor', 'bone', 'wgt']) edgeG.setAttribute(k, bodyG.getAttribute(k));
edgeG.setIndex(new T.BufferAttribute(new Uint32Array(arr('bEdge')), 1));
const edges = new T.LineSegments(
  edgeG,
  mk(
    SKIN +
      `attribute vec3 position;attribute vec4 nor;void main(){mat4 m=sk();vec3 p=dyn(position),n=lidNor(bn);vec4 w=m*vec4(p+n*.012,1.);gl_Position=projectionMatrix*viewMatrix*w;}`,
    `void main(){gl_FragColor=vec4(.04,.13,.16,.62);}`,
    { transparent: true, depthWrite: false },
  ),
);
edges.frustumCulled = false;
edges.visible = false;
scene.add(edges);

/* ---------- fur: one curved ribbon per hair, instanced ---------- */
const SEG = 4,
  NH = man.hPos[1] / 4,
  ALL = info.stats.hairs,
  strip = [],
  si = [];
for (let i = 0; i <= SEG; i++) strip.push(i / SEG, -1, 0, i / SEG, 1, 0);
for (let i = 0; i < SEG; i++) {
  const a = 2 * i;
  si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
}
const furG = new T.InstancedBufferGeometry();
furG.setAttribute('position', new T.Float32BufferAttribute(strip, 3));
furG.setIndex(si);
for (const [a, k, n] of [
  ['hp', 'hPos', 1],
  ['hn', 'hNor', 1],
  ['hd', 'hDir', 1],
  ['mask', 'hMask', 1],
  ['hv', 'hVal', 1],
  ['bone', 'hBone', 0],
  ['wgt', 'hWgt', 1],
])
  furG.setAttribute(a, attr(k, !!n, true));
const hCol = new T.InstancedBufferAttribute(new Uint8Array(NH * 4), 4, true);
furG.setAttribute('col', hCol);
const lo = new T.Vector3(...info.lo),
  hi = new T.Vector3(...info.hi).sub(lo),
  v3 = (v) => `vec3(${v.toArray().map((x) => x.toFixed(3))})`;
const furM = mk(
  COMMON.replace(/precision[^\n]*\n/, '') +
    SKIN +
    `
attribute vec3 position;attribute vec3 bg;attribute vec4 hp,hn,hd,mask,hv,col;uniform float furLen,wide,px,time,longf,tailf,legf;
varying vec3 vT,vN,vC,vP;varying vec4 vX;
void main(){float t=position.x,side=position.y;mat4 m=sk();if(dot(normalize(mat3(m)*bn),normalize(cameraPosition-(m*vec4(bp,1.)).xyz))<-.42){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 n=normalize(hn.xyz),g=normalize(hd.xyz),p0=hp.xyz*${v3(hi)}+${v3(lo)};
 float L0=hd.w*4.,lg=smoothstep(.75,1.7,L0)*(1.-hv.z),ruff=exp(-((p0.y-20.)*(p0.y-20.)+(p0.z-14.)*(p0.z-14.))/40.);
 float lb=(1.-smoothstep(9.,15.,p0.y))*(1.-smoothstep(1.,1.6,L0))*(1.-hv.w);L0*=1.+lb*mix(.45,1.,smoothstep(1.5,5.,p0.y))*(.95*legf+.7*(longf-1.));
 float len=L0*mix(furLen,furLen*.7,hv.z)*mix(1.,longf*(1.+.35*ruff),lg*(1.-hv.w))*mix(1.,tailf,hv.w),lift=hn.w*mix(1.,.82,clamp(longf-1.,0.,1.)*lg*(1.-hv.w))*(1.+.25*lb*min(legf,1.5));
 p0=dyn(p0);n=lidNor(bn);g=lidVec(bg);g=normalize(g-n*dot(g,n)+vec3(1e-5));p0+=n*.05*lidK;
 float sway=sin(time*1.3+p0.z*.35+p0.y*.5)*.05+sin(time*2.7+hv.y*6.)*.02;vec3 b=cross(n,g);
 vec3 p=p0-n*.03+n*(len*lift*(t-.55*t*t))+g*(len*(.45*t+.55*t*t))+b*(len*sway*t*t);p.y-=max(len-2.2,0.)*.42*t*t;
 vec3 tg=n*(lift*(1.-1.1*t))+g*(.45+1.1*t)+b*(sway*2.*t);
 p+=(p-p0)*(1.1*lidK*(1.-lidM)-.72*lidM);vec4 w=m*vec4(p,1.);vec3 T_=normalize(mat3(m)*tg),N=normalize(mat3(m)*n),V=cameraPosition-w.xyz;float dist=length(V);V/=dist;
 float r=mix(.013,.021,smoothstep(.3,1.4,hd.w*4.))*(.75+.5*hv.y)*wide*(1.+.22*max(chonk,0.))*(1.+1.9*lidK*(1.-lidM));r=max(r,px*dist*.42)*(1.-.88*t*t);
 vec3 s=cross(T_,V);s/=max(length(s),.05);w.xyz+=s*side*r;
 vT=T_;vN=N;vP=w.xyz;
 vec3 c=col.rgb*col.rgb;
 // agouti banding: grey root, light band, dark tip (weaker inside stripes and pale fur)
 float ag=col.a;vec3 band=mix(vec3(.62),vec3(1.38,1.32,1.2),smoothstep(.12,.55,t));band=mix(band,vec3(.60,.55,.5),smoothstep(.70,1.,t)*step(.35,hv.y));
 c*=mix(vec3(mix(.75,1.1,t)),band,ag)*(.50+1.0*hv.x);c=mix(c,c*vec3(1.1,.9,.86)+cNose*.12,hv.z*(1.-t)*.7);c*=1.-.35*hv.z;c*=mix(vec3(1.),vec3(.78,.71,.64),lidK);
 vC=c;float root=mix(.30,1.,smoothstep(0.,.75,t));vX=vec4(shade4((m*vec4(p0+n*.7,1.)).xyz,.004),mask.w,root,hv.y);
 gl_Position=projectionMatrix*viewMatrix*w;}`,
  `
varying vec3 vT,vN,vC,vP;varying vec4 vX;
void main(){vec3 T_=normalize(vT),N=normalize(vN),V=normalize(cameraPosition-vP);{float nv=dot(N,V);if(nv<0.)N=normalize(N-1.8*V*nv);}
 float tl=dot(T_,L),tv=dot(T_,V),sl=sqrt(max(1.-tl*tl,0.)),sv=sqrt(max(1.-tv*tv,0.));
 float nl=dot(N,L),lit=smoothstep(-.35,.9,nl);
 // Marschner-style lobes: R (white, shifted to the root), TRT (tinted, shifted to the tip), TT (backlit)
 float j=(vX.w-.5)*.16,cd=tl*tv,sd=sl*sv;
 float a=acos(clamp(tl,-1.,1.))+acos(clamp(tv,-1.,1.))-3.14159;
 float R=exp(-pow((a+.10+j)/.16,2.)),TRT=exp(-pow((a-.16+j)/.30,2.));
 float back=pow(max(dot(-V,L),0.),3.)*exp(-pow(a/.45,2.));
 vec3 tint=sqrt(max(vC,vec3(.0008)));
 vec3 dif=vC*KEY*(sl*.72+.28)*lit*.92;
 vec3 sp=KEY*lit*(R*.040+TRT*tint*.13);
 vec3 tt=KEY*tint*back*.55*smoothstep(-.8,.1,nl);
 float ao=vX.y*vX.z;
 vec3 amb=vC*hemi(normalize(N+.35*T_))*ao*1.05;
 float rim=pow(1.-max(dot(N,V),0.),3.);vec3 RL=normalize(vec3(-L.x,.35,-L.z));
 vec3 rl=(vC*1.1+tint*.10)*vec3(.50,.50,.48)*rim*smoothstep(-.1,.8,dot(N,RL))*vX.z*1.1;
 gl_FragColor=vec4(tone((dif+sp+tt)*mix(.12,1.,vX.x)*mix(vX.z,1.,.15)+amb+rl),1.);}`,
  { side: T.DoubleSide },
);
const fur = add(furG, furM, 1);

/* ---------- whiskers and eyes ride on the head bone ---------- */
const HB = info.bones.findIndex((b) => b[0] == 'head');
const whG = new T.BufferGeometry();
whG.setAttribute('position', attr('wPos'));
whG.setIndex(new T.BufferAttribute(tri(arr('wQuad')), 1));
whG.computeVertexNormals();
const wh = add(
  whG,
  mk(
    `uniform mat4 B[${NB}];uniform float drop;attribute vec3 position,normal;varying vec3 vN,vP;void main(){vec4 w=B[${HB}]*vec4(position-vec3(0,drop,0),1.);vN=mat3(B[${HB}])*normal;vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    `varying vec3 vN,vP;void main(){vec3 N=normalize(vN);gl_FragColor=vec4(tone(vec3(.62,.6,.56)*(KEY*max(dot(N,L)*.5+.5,0.)*.7+hemi(N))),1.);}`,
  ),
  2,
);
const eyes = [1, -1].map((s) => {
  const c = new T.Vector3(...info.eye[0]),
    f = new T.Vector3(...info.eye[1]);
  c.x *= s;
  f.x *= s;
  const u = { ...U, lidU: U.lid, eM: { value: new T.Matrix4() } };
  const m = mk(
    `uniform mat4 eM;attribute vec3 position;varying vec3 vL,vP;void main(){vL=position;vec4 w=eM*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    `
 uniform mat4 eM;uniform vec3 cIris,cIris2;uniform float pupil,lidU;varying vec3 vL,vP;
 void main(){vec3 n=normalize(vL),N=normalize(mat3(eM)*n),V=normalize(cameraPosition-vP);mat3 em=mat3(eM);vec3 v=normalize(V*em),l=normalize(L*em);
  // refract through the cornea and land on the iris plane behind it
  vec3 d=refract(-v,n,1./1.336);float k=(n.z-.56)/max(-d.z,.08);vec3 h=n+d*max(k,0.);vec2 q=h.xy/.83;float r=length(q),a=atan(q.y,q.x);
  float fb=vn(vec3(cos(a)*9.,sin(a)*9.,r*2.2))*.6+vn(vec3(cos(a)*24.,sin(a)*24.,r*3.))*.4;
  vec3 c=mix(cIris2,cIris,smoothstep(.22,.58,r+.12*(fb-.5)))*(.30+.95*fb);
  c*=1.-.8*smoothstep(.80,.99,r);
  float hw=pupil,hh=mix(.62,.70,pupil),pp=length(vec2(q.x/(hw*sqrt(max(1.-q.y*q.y/(hh*hh),0.))+.001),0.));float inP=abs(q.y)<hh?smoothstep(1.10,.94,abs(q.x)/(hw*pow(max(1.-q.y*q.y/(hh*hh),0.),.6)+.001)):0.;
  c=mix(c,vec3(.0015),inP);
  c=mix(c,vec3(.035,.022,.018),smoothstep(.97,1.05,r)+step(k,0.));
  float caust=.65+.9*max(dot(normalize(vec3(-q*.9,.75)),l),0.);             // light focuses on the far side of the iris
  float lid=smoothstep(.62,.12,n.y+.10+.50*lidU)*smoothstep(-.80,-.35,n.y)*(1.-.97*smoothstep(.72,.97,lidU));          // upper lid shades the globe
  float sh=shade(vP+N*.5,.004);
  vec3 col=c*(KEY*max(l.z*.6+.4,0.)*sh*caust+hemi(N)*.7)*mix(.18,1.,lid);
  float F=.025+.975*pow(1.-max(dot(N,V),0.),5.);vec3 R=reflect(-V,N);
  col+=env(R)*F*mix(.55,1.,lid)*3.4;gl_FragColor=vec4(tone(col),1.);}`,
  );
  m.uniforms = u;
  const e = add(new T.SphereGeometry(1, 64, 48), m, 0);
  const y = new T.Vector3(0, 1, 0),
    x = new T.Vector3().crossVectors(y, f).normalize();
  y.crossVectors(f, x);
  return { u, m, s, c, rest: new T.Matrix4().makeBasis(x, y, f).setPosition(c), r: info.eye[2] };
});

/* ---------- soft contact shadow ---------- */
const paws4 = [0, 1, 2, 3].map(() => new T.Vector3(0, 9, 0)),
  shU = { k: { value: 1 }, len: { value: new T.Vector2(7, 19) }, paw: { value: paws4 }, mid: { value: 0 } };
const shG = new T.PlaneGeometry(90, 120);
shG.rotateX(-Math.PI / 2);
const shMat = mk(
  `attribute vec3 position;uniform mat4 modelMatrix;varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  `uniform float k,mid;uniform vec2 len;uniform vec3 paw[4];varying vec3 vP;
void main(){vec2 e=(vP.xz-vec2(0.,mid))/len;float body=exp(-dot(e,e)*1.25),o=1.-.30*body;
 for(int i=0;i<4;i++){vec2 d=vP.xz-paw[i].xz;float h=max(paw[i].y,0.),r=1.5+h*.55;o*=1.-.72*exp(-dot(d,d)/(r*r))*exp(-h*.55);}
 float s=1.-shade(vP+vec3(0.,.05,0.),.002);o*=1.-.42*s*exp(-dot(e,e)*.28);gl_FragColor=vec4(0.,0.,0.,(1.-o)*k);}`,
  { transparent: true, depthWrite: false },
);
shMat.uniforms = { ...U, ...shU };
const blob = new T.Mesh(shG, shMat);
blob.frustumCulled = false;
blob.renderOrder = -1;
scene.add(blob);
edges.visible = false;

/* ---------- renderer: one small canvas that is moved around the screen ---------- */
const WW = 112,
  WH = 76,
  ZC = -7,
  FOOT = 6; // cm covered by the canvas, its centre, and floor height in it
T.ColorManagement.enabled = false;
const cv = canvas,
  gl = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'low-power' });
gl.outputColorSpace = T.LinearSRGBColorSpace;
gl.setClearColor(0, 0);
const smt = new T.WebGLRenderTarget(512, 512, { depthTexture: new T.DepthTexture(512, 512, T.UnsignedIntType) }),
  lc = new T.OrthographicCamera(-40, 40, 40, -40, 1, 240);
U.SM.value = smt.depthTexture;
const shScene = new T.Scene(),
  shM = new T.Mesh(
    bodyG,
    new T.RawShaderMaterial({
      uniforms: U,
      side: T.DoubleSide,
      vertexShader:
        `precision highp float;precision highp int;uniform mat4 projectionMatrix,viewMatrix;uniform float furLen;` +
        SKIN +
        `attribute vec3 position;attribute vec4 nor;void main(){vec3 n=bn,p=dyn(position);gl_Position=projectionMatrix*viewMatrix*sk()*vec4(p+n*.25*furLen,1.);}`,
      fragmentShader: `precision highp float;void main(){gl_FragColor=vec4(1.);}`,
    }),
  );
shM.frustumCulled = false;
shScene.add(shM);
const cam = new T.PerspectiveCamera(15, WW / WH, 10, 900),
  DIST = WH / 2 / Math.tan((7.5 * Math.PI) / 180);
const bake = (() => {
  const g = gl.getContext(),
    sh = (t, src) => {
      const s = g.createShader(t);
      g.shaderSource(s, src);
      g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error('bake ' + g.getShaderInfoLog(s));
      return s;
    },
    pr = g.createProgram();
  g.attachShader(
    pr,
    sh(
      g.VERTEX_SHADER,
      `precision highp float;precision highp int;${SKIN0}attribute vec3 ip,iq,ig;varying vec3 op,on,og;void main(){vec3 p=ip,n=normalize(iq),d=fat(p+ig*.1,n)-fat(p,n);plump(p,n);og=normalize(d-n*dot(d,n)+vec3(1e-6));op=p;on=n;gl_Position=vec4(0.);}`,
    ),
  );
  g.attachShader(pr, sh(g.FRAGMENT_SHADER, 'precision highp float;void main(){gl_FragColor=vec4(0.);}'));
  g.transformFeedbackVaryings(pr, ['op', 'on', 'og'], g.INTERLEAVED_ATTRIBS);
  g.linkProgram(pr);
  if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error('bake ' + g.getProgramInfoLog(pr));
  const set_ = (n, pos, nor, dir, inst) => {
    const src = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      pos(i, src, 9 * i);
      for (let k = 0; k < 3; k++) {
        src[9 * i + 3 + k] = nor[4 * i + k] / 127;
        src[9 * i + 6 + k] = dir ? dir[4 * i + k] / 127 : k == 1 ? 1 : 0;
      }
    }
    const ib = new (inst ? T.InstancedInterleavedBuffer : T.InterleavedBuffer)(new Float32Array(n * 9), 9);
    ib.setUsage(T.DynamicDrawUsage);
    const a = g.createBuffer(),
      o = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, a);
    g.bufferData(g.ARRAY_BUFFER, src, g.STATIC_DRAW);
    g.bindBuffer(g.ARRAY_BUFFER, o);
    g.bufferData(g.ARRAY_BUFFER, n * 36, g.STREAM_READ);
    g.bindBuffer(g.ARRAY_BUFFER, null);
    return { n, ib, a, o };
  };
  const hp = arr('hPos'),
    bp = arr('bPos'),
    H = [hi.x, hi.y, hi.z],
    L = [lo.x, lo.y, lo.z];
  const jobs = [
    set_(
      NH,
      (i, s, j) => {
        for (let k = 0; k < 3; k++) s[j + k] = (hp[4 * i + k] / 65535) * H[k] + L[k];
      },
      arr('hNor'),
      arr('hDir'),
      true,
    ),
    set_(
      bp.length / 3,
      (i, s, j) => {
        for (let k = 0; k < 3; k++) s[j + k] = bp[3 * i + k];
      },
      arr('bNor'),
      null,
      false,
    ),
  ];
  const put = (G_, j, names) => names.forEach((n, k) => G_.setAttribute(n, new T.InterleavedBufferAttribute(j.ib, 3, 3 * k)));
  put(furG, jobs[0], ['bp', 'bn', 'bg']);
  put(bodyG, jobs[1], ['bp', 'bn']);
  for (const n of ['bp', 'bn']) edgeG.setAttribute(n, bodyG.getAttribute(n));
  const tf = g.createTransformFeedback(),
    va = g.createVertexArray();
  return () => {
    gl.setRenderTarget(null);
    g.bindVertexArray(va);
    g.useProgram(pr);
    for (const k of ['chonk', 'roundf', 'earK', 'drop', 'eyeS', 'eyeD']) g.uniform1f(g.getUniformLocation(pr, k), U[k].value);
    for (const k of ['breath', 'lid']) g.uniform1f(g.getUniformLocation(pr, k), 0);
    g.enable(g.RASTERIZER_DISCARD);
    for (const j of jobs) {
      g.bindBuffer(g.ARRAY_BUFFER, j.a);
      ['ip', 'iq', 'ig'].forEach((n, k) => {
        const l = g.getAttribLocation(pr, n);
        if (l >= 0) {
          g.enableVertexAttribArray(l);
          g.vertexAttribPointer(l, 3, g.FLOAT, false, 36, 12 * k);
        }
      });
      g.bindBuffer(g.ARRAY_BUFFER, null);
      g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, tf);
      g.bindBufferBase(g.TRANSFORM_FEEDBACK_BUFFER, 0, j.o);
      g.beginTransformFeedback(g.POINTS);
      g.drawArrays(g.POINTS, 0, j.n);
      g.endTransformFeedback();
      g.bindBufferBase(g.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      g.bindTransformFeedback(g.TRANSFORM_FEEDBACK, null);
      g.bindBuffer(g.ARRAY_BUFFER, j.o);
      g.getBufferSubData(g.ARRAY_BUFFER, 0, j.ib.array);
      g.bindBuffer(g.ARRAY_BUFFER, null);
      j.ib.needsUpdate = true;
    }
    g.disable(g.RASTERIZER_DISCARD);
    g.bindVertexArray(null);
    gl.resetState();
  };
})();
let stale = true;
const fair = () => cl_(Math.round(15500 * px * Math.min(1.25, (devicePixelRatio || 1) * 0.6)), 20000, NH - 6000),
  cl_ = (v, a, b) => Math.max(a, Math.min(b, v));
let thin = 1,
  count = 48000,
  px = scale();
const lod = () => {
  count = Math.round(fair() * thin);
  furG.instanceCount = Math.min(NH, count + Math.round((info.eyeHairs || 0) * (1 - count / ALL)));
  U.wide.value = Math.min(2.2, Math.sqrt(ALL / count));
};
lod();
const size = () => {
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  gl.setSize(Math.round(WW * px), Math.round(WH * px));
  U.px.value = (2 * Math.tan((7.5 * Math.PI) / 180)) / (WH * px * gl.getPixelRatio());
};
const light = () => {};
/* ---------- cat generator: a genome decides shape and coat ---------- */
const mark = (f, b) => f.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x == b));
// linear RGB: base, warm, pale, stripe. ink = pattern strength, ag = agouti banding
const DYE = {
  'Brown tabby': {
    sw: '#8a6238',
    c: [
      [0.215, 0.158, 0.105],
      [0.3, 0.182, 0.092],
      [0.62, 0.56, 0.48],
      [0.02, 0.015, 0.012],
    ],
    ink: 1,
    ag: 1,
    nose: 'brick',
  },
  'Grey tabby': {
    sw: '#857d70',
    c: [
      [0.158, 0.146, 0.126],
      [0.205, 0.165, 0.115],
      [0.5, 0.46, 0.39],
      [0.014, 0.0125, 0.011],
    ],
    ink: 1,
    ag: 1,
    nose: 'brick',
  },
  Ginger: {
    sw: '#c8783a',
    c: [
      [0.42, 0.2, 0.085],
      [0.44, 0.175, 0.062],
      [0.7, 0.57, 0.44],
      [0.27, 0.088, 0.026],
    ],
    ink: 0.85,
    ag: 0.8,
    nose: 'pink',
  },
  Cream: {
    sw: '#e2c39a',
    c: [
      [0.6, 0.44, 0.28],
      [0.62, 0.41, 0.23],
      [0.78, 0.7, 0.59],
      [0.44, 0.26, 0.13],
    ],
    ink: 0.6,
    ag: 0.5,
    nose: 'pink',
  },
  'Silver tabby': {
    sw: '#b9bdbf',
    c: [
      [0.42, 0.42, 0.41],
      [0.47, 0.455, 0.43],
      [0.76, 0.75, 0.72],
      [0.024, 0.025, 0.028],
    ],
    ink: 1,
    ag: 0.9,
    nose: 'brick',
  },
  Blue: {
    sw: '#6b7480',
    c: [
      [0.125, 0.137, 0.158],
      [0.135, 0.142, 0.156],
      [0.165, 0.175, 0.195],
      [0.095, 0.104, 0.122],
    ],
    ink: 0.35,
    ag: 0.25,
    nose: 'slate',
  },
  Black: {
    sw: '#1b1a1c',
    c: [
      [0.017, 0.015, 0.015],
      [0.024, 0.018, 0.015],
      [0.022, 0.02, 0.02],
      [0.009, 0.008, 0.009],
    ],
    ink: 0.7,
    ag: 0.2,
    nose: 'black',
  },
  White: {
    sw: '#f1ede4',
    c: [
      [0.76, 0.74, 0.7],
      [0.77, 0.73, 0.66],
      [0.8, 0.78, 0.75],
      [0.74, 0.71, 0.66],
    ],
    ink: 0.2,
    ag: 0.1,
    nose: 'pink',
  },
  Calico: {
    sw: 'conic-gradient(#d07a35 0 33%,#1d1a19 0 66%,#f1ede4 0)',
    c: [
      [0.42, 0.2, 0.085],
      [0.44, 0.175, 0.062],
      [0.7, 0.57, 0.44],
      [0.27, 0.088, 0.026],
    ],
    patch: [0.02, 0.016, 0.014],
    ink: 0.7,
    ag: 0.5,
    nose: 'pink',
  },
  'Seal point': {
    sw: 'linear-gradient(135deg,#e9dcc5 55%,#46301f 0)',
    c: [
      [0.62, 0.53, 0.41],
      [0.6, 0.48, 0.35],
      [0.74, 0.67, 0.57],
      [0.55, 0.44, 0.32],
    ],
    point: [0.045, 0.028, 0.019],
    ink: 0.2,
    ag: 0.15,
    nose: 'black',
  },
};
const NOSE = { brick: [0.21, 0.075, 0.055], pink: [0.55, 0.25, 0.2], slate: [0.1, 0.09, 0.1], black: [0.03, 0.024, 0.024] };
const EYE = {
  green: [
    [0.17, 0.31, 0.1],
    [0.27, 0.31, 0.05],
  ],
  hazel: [
    [0.3, 0.33, 0.075],
    [0.38, 0.21, 0.035],
  ],
  gold: [
    [0.42, 0.27, 0.045],
    [0.42, 0.17, 0.025],
  ],
  copper: [
    [0.36, 0.15, 0.03],
    [0.34, 0.095, 0.015],
  ],
  blue: [
    [0.12, 0.26, 0.46],
    [0.1, 0.2, 0.4],
  ],
  aqua: [
    [0.1, 0.36, 0.33],
    [0.16, 0.33, 0.2],
  ],
};
const EYESW = { green: '#6f9a3f', hazel: '#99a043', gold: '#d9a53a', copper: '#b8622a', blue: '#5d8fc4', aqua: '#4fa79d' };
const iris = (e) => {
  if (EYE[e]) return EYE[e];
  const c = [1, 3, 5].map((i) => (parseInt(e.slice(i, i + 2), 16) / 255) ** 2.2 * 0.62);
  return [c, [c[0] * 0.9, c[1] * 0.72, c[2] * 0.7]];
};
const right = (g) => g.eye2 ?? (g.odd ? (g.eye == 'blue' ? 'gold' : 'blue') : g.eye);
const tint = () =>
  eyes.forEach((e, i) => {
    const c = iris(i ? right(G) : G.eye);
    e.u.cIris = { value: new T.Color(...c[0]) };
    e.u.cIris2 = { value: new T.Color(...c[1]) };
  });
const FIT = {
  dye: 'Brown tabby',
  seed: 1,
  mix: [1, 0, 0],
  white: 0,
  chonk: 0,
  round: 0,
  head: 1,
  ears: 1,
  eyes: 0.92,
  curl: 0,
  legs: 0,
  fur: 1,
  long: 1,
  tail: 1,
  eye: 'hazel',
  odd: 0,
  sleepy: 0,
  pup: 0,
  gap: 0,
  sock: 1,
};
const SAMPLES = {
  'market-tabby': {
    ...FIT,
    dye: 'Grey tabby',
    seed: 140,
    mix: [0.15, 0, 1],
    white: 0.0,
    chonk: 1.0,
    round: 1.15,
    head: 1.12,
    ears: 0.8,
    eyes: 0.96,
    legs: 1.6,
    fur: 1.0,
    tail: 1.15,
    eye: 'green',
    sleepy: 0.08,
    pup: 0.1,
    gap: 0.18,
  },
  'ginger-curl': {
    ...FIT,
    dye: 'Ginger',
    seed: 6683,
    mix: [0.2, 0.3, 0],
    white: 0.5,
    chonk: 1.05,
    round: 0.75,
    head: 1.05,
    ears: 0.88,
    eyes: 0.78,
    curl: 0.5,
    legs: 1.0,
    fur: 1.12,
    long: 1.75,
    tail: 2.5,
    eye: 'copper',
    sleepy: 0.1,
    pup: 0.14,
    gap: 0.08,
    sock: 1.2,
  },
};
let G = { ...FIT };
const rng = (s) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const breed = (seed) => {
  const R = rng(seed),
    pick = (a) => a[(R() * a.length) | 0],
    tri = (a, b, c) => {
      const u = (R() + R()) / 2;
      return u < 0.5 ? a + (b - a) * u * 2 : b + (c - b) * (u - 0.5) * 2;
    };
  const dye = pick([
      'Brown tabby',
      'Brown tabby',
      'Grey tabby',
      'Grey tabby',
      'Ginger',
      'Ginger',
      'Cream',
      'Silver tabby',
      'Blue',
      'Black',
      'Black',
      'White',
      'Calico',
      'Calico',
      'Seal point',
    ]),
    lh = R() < 0.38,
    k = (R() * 3) | 0,
    mix = [0, 0, 0];
  mix[k] = 1;
  mix[(k + 1) % 3] = R() * 0.4;
  const e = R(),
    cl = dye == 'Seal point' ? 0.0 : R() < 0.5 ? 0 : R();
  return {
    sock: 1,
    gap: ((Math.imul(seed, 2654435761) >>> 0) / 4294967296 - 0.4) * 0.45,
    dye,
    seed,
    mix,
    white: dye == 'White' ? 0 : dye == 'Calico' ? 0.38 + 0.3 * R() : cl * 0.72,
    chonk: tri(-0.25, 0.35, 1.4),
    round: tri(0, 0.5, 1.25),
    head: tri(0.96, 1.03, 1.12),
    ears: tri(0.72, 0.92, 1.18),
    eyes: tri(0.74, 0.86, 1),
    curl: e < 0.13 ? 0.35 + 0.2 * R() : e < 0.24 ? -(0.55 + 0.25 * R()) : 0,
    legs: R() < 0.16 ? 3 + (seed % 6) * 0.55 : tri(-0.6, 0.4, 1.6),
    fur: tri(0.75, 1, 1.2),
    long: lh ? 1.45 + 0.55 * R() : 1,
    tail: lh ? 1.8 + 0.9 * R() : 0.9 + 0.35 * R(),
    eye:
      dye == 'Seal point' ? 'blue' : dye == 'White' ? pick(['blue', 'gold', 'green']) : pick(['green', 'hazel', 'gold', 'copper', 'hazel', 'green']),
    odd: (dye == 'White' && R() < 0.3) || G0(R),
    sleepy: R() < 0.4 ? 0.08 + 0.2 * R() : 0,
    pup: 0.18 * R(),
  };
};
const G0 = (R) => R() < 0.02;
// paint every hair and every skin vertex from baked pattern masks plus this cat's own noise
const hp_ = arr('hPos'),
  hM = arr('hMask'),
  hX = arr('hMix'),
  bp_ = arr('bPos'),
  bM = arr('bMask'),
  bX = arr('bMix'),
  HI = [hi.x, hi.y, hi.z],
  LO = [lo.x, lo.y, lo.z];
function paint() {
  const g = G,
    d = DYE[g.dye],
    [b, w, p, s] = d.c,
    R = rng(g.seed * 7 + 3),
    lat = new Float32Array(4096).map(R),
    W = [0.8, 0.775, 0.73],
    tw = g.mix[0] + g.mix[1] + g.mix[2] || 1,
    jit = 0.8 + 0.4 * R(),
    pat = 0.42 + 0.16 * R();
  const no = (x, y, z, f) => {
    x = x * f + 64;
    y = y * f + 64;
    z = z * f + 64;
    const i = x | 0,
      j = y | 0,
      k = z | 0;
    let a = x - i,
      c = y - j,
      e = z - k;
    a *= a * (3 - 2 * a);
    c *= c * (3 - 2 * c);
    e *= e * (3 - 2 * e);
    const L = (i, j, k) => lat[(i & 15) | ((j & 15) << 4) | ((k & 15) << 8)],
      m = (u, v, t) => u + (v - u) * t;
    return m(
      m(m(L(i, j, k), L(i + 1, j, k), a), m(L(i, j + 1, k), L(i + 1, j + 1, k), a), c),
      m(m(L(i, j, k + 1), L(i + 1, j, k + 1), a), m(L(i, j + 1, k + 1), L(i + 1, j + 1, k + 1), a), c),
      e,
    );
  };
  const S = (a, b, x) => {
    x = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  const run = (n, pos, M, X, out) => {
    const q = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      pos(i, q);
      const [x, y, z] = q,
        o = 4 * i;
      const n1 = no(x, y, z, 0.21) - 0.5,
        n2 = no(x + 9, y + 5, z, 0.55) - 0.5;
      let st = (g.mix[0] * M[o] + g.mix[1] * X[o] + g.mix[2] * X[o + 1]) / (255 * tw);
      st = Math.min(1, st * d.ink * jit * (1 + 0.9 * n1));
      const pl = M[o + 1] / 255,
        wm = Math.max(0, Math.min(1, M[o + 2] / 255 + n1 * 0.5));
      let wh = g.white > 0.01 ? S(g.white + 0.035, g.white - 0.035, X[o + 2] / 255 + 0.3 * n1 + 0.14 * n2) : 0,
        pa = d.patch ? S(pat - 0.02, pat + 0.02, no(x + 3, y + 7, z + 1, 0.115) * 0.75 + n2 * 0.35 + 0.12) : 0;
      const pt = d.point ? S(0.25, 0.85, X[o + 3] / 255 + 0.15 * n1) : 0;
      for (let k = 0; k < 3; k++) {
        let c = b[k] + (w[k] - b[k]) * wm;
        c += (p[k] - c) * pl;
        c += (s[k] - c) * st * 0.94;
        if (pa) c += (d.patch[k] - c) * pa;
        if (pt) c += (d.point[k] - c) * pt;
        c += (W[k] - c) * wh;
        out[o + k] = 255 * Math.sqrt(c);
      }
      out[o + 3] = 255 * d.ag * (1 - st) * (1 - 0.7 * pl) * (1 - wh) * (1 - pa) * (1 - pt);
    }
  };
  run(
    NH,
    (i, q) => {
      for (let k = 0; k < 3; k++) q[k] = (hp_[4 * i + k] / 65535) * HI[k] + LO[k];
    },
    hM,
    hX,
    hCol.array,
  );
  run(
    bM.length / 4,
    (i, q) => {
      for (let k = 0; k < 3; k++) q[k] = bp_[3 * i + k];
    },
    bM,
    bX,
    bCol.array,
  );
  hCol.needsUpdate = bCol.needsUpdate = true;
  U.cNose.value.setRGB(...NOSE[g.white > 0.3 || d.nose == 'pink' ? 'pink' : d.nose]);
  tint();
}
const SL = [
  ['chonk', 'Chonk', -0.3, 1.5],
  ['round', 'Round face', 0, 1.3],
  ['head', 'Head size', 0.9, 1.2],
  ['ears', 'Ear size', 0.6, 1.3],
  ['eyes', 'Eye size', 0.7, 1.05],
  ['gap', 'Eye distance', -0.35, 0.55],
  ['curl', 'Ear fold / curl', -0.8, 0.55],
  ['legs', 'Short legs', -1, 6.3],
  ['fur', 'Fur length', 0.5, 1.5],
  ['long', 'Long coat', 1, 2.2],
  ['sock', 'Leg fur', 0, 2.5],
  ['tail', 'Tail fluff', 0.7, 2.8],
  ['white', 'White patches', 0, 0.95],
];
const say = () => {
  const g = G,
    a = [];
  a.push(g.chonk < -0.12 ? 'Slim' : g.chonk < 0.2 ? 'Fit' : g.chonk < 0.6 ? 'Well-fed' : g.chonk < 1.05 ? 'Chonky' : 'Extremely chonky');
  if (g.long > 1.3) a.push('long-haired');
  const tab = /tabby|Ginger/.test(g.dye) && g.mix[2] >= 0.6 ? 'spotted ' : '';
  let n = g.dye.toLowerCase();
  if (tab) n = n.includes('tabby') ? n.replace('tabby', 'spotted tabby') : 'spotted ' + n;
  a.push(n + (g.white > 0.12 && g.dye != 'Calico' ? ' and white' : ''));
  let t = a.join(' ') + ' cat';
  if (g.curl > 0.15) t += ', curled ears';
  if (g.curl < -0.25) t += ', folded ears';
  if (g.legs > 2) t += g.legs > 4.6 ? ', tiny legs' : ', short legs';
  const er = right(g);
  return t + (er != g.eye ? ', odd eyes' : EYE[g.eye] ? `, ${g.eye} eyes` : '');
};
let mode = 'Fur';
const shape = () => {
  const g = G;
  U.chonk.value = g.chonk;
  U.roundf.value = g.round;
  U.earK.value = g.curl;
  U.drop.value = g.legs;
  U.furLen.value = g.fur;
  U.longf.value = g.long;
  U.tailf.value = g.tail;
  U.legf.value = g.sock;
  U.eyeD.value = g.gap;
  U.eyeS.value = g.eyes;
  stale = true;
  light();
};
const show = () => {
  shape();
  paint();
  onLook(G, say());
};
const load = (n) => {
  G = SAMPLES[n] ? { ...SAMPLES[n] } : breed(+n.slice(4));
  show();
};
G = { ...SAMPLES['market-tabby'] };
size();
show();

/* ---------- skeleton: planar two-bone IK keeps paws where they are planted ---------- */
const ID = Object.fromEntries(info.bones.map((b, i) => [b[0], i])),
  GP = info.bones.map(() => 0),
  J = [],
  mR = new T.Matrix4(),
  mA = new T.Matrix4(),
  eu = new T.Euler(),
  tmp = new T.Vector3(),
  { sin, cos, atan2, PI, hypot, abs, min, max, sign, exp } = Math;
const cl = (v, a, b) => max(a, min(b, v)),
  S3 = (a, b, x) => {
    x = max(0, min(1, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  },
  mix = (a, b, t) => a + (b - a) * t,
  rot = (y, z, a) => [y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const dropAt = (y) => {
  const k = cl((y - 2.3) / 11, 0, 1);
  return U.drop.value * (0.75 * k + 0.25 * k * k * (3 - 2 * k));
};
const joints = () => info.bones.forEach((b, i) => (J[i] = [b[2][0], b[2][1] - dropAt(b[2][1]), b[2][2]]));
const bone = (i, x = 0, y = 0, z = 0, sc = 1, oy = 0, oz = 0) => {
  const h = J[i],
    p = info.bones[i][1],
    m = U.B.value[i];
  mR.makeRotationFromEuler(eu.set(x, y, z));
  if (sc != 1) mR.scale(tmp.set(sc, sc, sc));
  m.makeTranslation(h[0], h[1] + oy, h[2] + oz)
    .multiply(mR)
    .multiply(mA.makeTranslation(-h[0], -h[1], -h[2]));
  if (p >= 0) m.premultiply(U.B.value[p]);
  GP[i] = (p >= 0 ? GP[p] : 0) + x;
};
let FR = null;
const at = (i, j) => {
  tmp.set(...J[j]).applyMatrix4(U.B.value[i]);
  return [tmp.y, FR ? (tmp.x - FR.x) * FR.s + (tmp.z - FR.z) * FR.c + FR.z : tmp.z];
};
const lat = [0, 0, 0, 0],
  yw = [0, 0, 0, 0],
  facing = (i) => {
    const e = U.B.value[i].elements;
    return atan2(e[8], e[10]);
  };
// k: 0-3 paw, B: bone that carries the limb, U_: its top joint, E: joint placed by the solver, X: resting x of the paw; go_(z,ad,yaw,dy) poses the limb
const reach_ = (k, B, U_, E, X, y, z, h, go_) => {
  const th = facing(B);
  if (abs(th) < 0.004 && abs(lat[k]) < 0.02) return go_(y, z, 0, cl(yw[k], -0.5, 0.5));
  tmp.set(...J[U_]).applyMatrix4(U.B.value[B]);
  const s = sin(th),
    c = cos(th),
    x0 = tmp.x,
    z0 = tmp.z,
    y0 = tmp.y,
    tx = X + lat[k],
    Z = (tx - x0) * s + (z - z0) * c + z0,
    D = (tx - x0) * c - (z - z0) * s - (X - J[U_][0]);
  FR = { x: x0, z: z0, s, c };
  let dy = 0,
    dz = 0,
    ad = cl(D / max(5, y0 - y + h), -0.75, 0.75),
    yy = cl(yw[k] - th, -0.55, 0.55);
  const side = () => {
    tmp.set(...J[E]).applyMatrix4(U.B.value[E]);
    return (tmp.x - x0) * c - (tmp.z - z0) * s;
  };
  const want = go_(y, Z, ad, yy),
    base = J[E][0] - J[U_][0];
  for (let n = 0; n < 2; n++) {
    const a = at(E, E),
      ey = want[0] - a[0],
      ez = want[1] - a[1],
      es = base + D + want[2] - side();
    if (abs(ey) + abs(ez) + abs(es) < 0.12 || hypot(ey, ez) > 5) break;
    dy += ey;
    dz += ez;
    ad = cl(ad + es / max(5, y0 - y + h), -0.8, 0.8);
    go_(y + dy, Z + dz, ad, yy);
  }
  FR = null;
};
const under = (w, top) => {
  const c = 0.8,
    m = min(w, top);
  return m - c * Math.log(1 + exp(-abs(w - top) / c)) + (w < top - 4 ? 0 : 0);
};
let FM = null;
function limb(up, mid, end, A, W, ad = 0) {
  const v1 = [J[mid][1] - J[up][1], J[mid][2] - J[up][2]],
    v2 = [J[end][1] - J[mid][1], J[end][2] - J[mid][2]],
    a = hypot(...v1),
    b = hypot(...v2),
    s = sign(v1[0] * v2[1] - v1[1] * v2[0]);
  let d = [W[0] - A[0], W[1] - A[1]];
  {
    const m = (FM ?? 0.3) * (a + b),
      h = hypot(...d);
    if (h < m) {
      const k = 1 - h / m;
      d[0] -= 1.15 * m * k * (2 - k);
      const h2 = hypot(...d);
      if (h2 < m) {
        d[0] *= m / h2;
        d[1] *= m / h2;
      }
    }
  }
  let D = ((D) => {
    const M = a + b - 0.05,
      k = 0.93 * M;
    return D > k ? k + (M - k) * (1 - exp((k - D) / (M - k))) : max(D, abs(a - b) + 0.1);
  })(hypot(...d));
  const t = atan2(d[1], d[0]),
    k = t - s * Math.acos(cl((a * a + D * D - b * b) / (2 * a * D), -1, 1)),
    E = [a * cos(k), a * sin(k)],
    q = atan2(D * sin(t) - E[1], D * cos(t) - E[0]);
  const t1 = k - atan2(v1[1], v1[0]),
    t2 = q - atan2(v2[1], v2[0]);
  bone(up, t1 - GP[info.bones[up][1]], 0, ad);
  bone(mid, t2 - t1);
  return t2;
}
let line_ = 0;
const side_ = (n) => (n == 'L' ? sign(J[ID['scapula.L']][0]) : -sign(J[ID['scapula.L']][0]));
const fore = (n, y, z, f, sw = 0, rise = 0, hook = 0) => {
  // up: how far this is an arm (free to rise above the shoulder) rather than a leg (planted, always below it)
  const k = n == 'L' ? 0 : 1,
    up = S3(0, 0.45, sw),
    ad0 = -side_(n) * line_ * 0.115,
    S = ID['scapula.' + n],
    H = ID['humerus.' + n],
    F = ID['forearm.' + n],
    P = ID['forepaw.' + n],
    o = rot(J[P][1], J[P][2] - 11.3, f);
  const pose_ = (y, z, ax, yy) => {
    const ad = ad0 + ax,
      r = at(ID.chest, H);
    bone(
      S,
      mix(
        cl(
          -atan2(z - J[P][2] - 1.2 - (r[1] - J[H][2]), max(9, at(ID.chest, S)[0] - y - 3)) * mix(0.12, 0.85, S3(8.5, 15, at(ID.chest, S)[0] - y)) +
            GP[ID.chest] * -0.35,
          -0.62,
          0.55,
        ),
        rise,
        sw,
      ),
      0,
      ad,
    );
    const A_ = at(S, H),
      t2 = limb(H, F, P, A_, [mix(under(y + o[0], A_[0] - min(2.6, 0.26 * A_[0])), y + o[0], up), z + o[1]]);
    bone(P, f - t2, yy, -ad * 0.8);
    bone(ID['foretoes.' + n], mix(y > 1 && y < 12 ? 0.25 : 0, hook, sw));
    return [y + o[0], z + o[1], -side_(n) * line_ * -2.1];
  };
  lat[k] *= 1 - up;
  yw[k] *= 1 - up;
  if (up > 0.999) pose_(y, z, 0, 0);
  else reach_(k, ID.chest, S, P, J[P][0], y, z, 2, pose_);
};
const armL = () =>
    (hypot(J[ID['forearm.L']][1] - J[ID['humerus.L']][1], J[ID['forearm.L']][2] - J[ID['humerus.L']][2]) +
      hypot(J[ID['forepaw.L']][1] - J[ID['forearm.L']][1], J[ID['forepaw.L']][2] - J[ID['forearm.L']][2])) /
    14.2,
  gap = () => 7.6 + 6.6 * armL();
const hind = (n, y, z, f, m) => {
  const k = n == 'L' ? 2 : 3,
    ad0 = -side_(n) * line_ * 0.105,
    H = ID['thigh.' + n],
    S = ID['shin.' + n],
    M = ID['metatarsus.' + n],
    O = ID['hindtoes.' + n],
    a = rot(J[O][1], J[O][2] + 12.8, f),
    b = rot(J[M][1] - J[O][1], J[M][2] - J[O][2], m);
  const pose_ = (y, z, ax, yy) => {
    const ad = ad0 + ax,
      t2 =
        ((FM = 0.24),
        ((A) => limb(H, S, M, A, [hh > 0.02 ? y + a[0] + b[0] : under(y + a[0] + b[0], A[0] - min(2.6, 0.26 * A[0])), z + a[1] + b[1]], ad))(
          at(ID.hips, H),
        ));
    FM = null;
    bone(M, m - t2, 0, -ad * 0.8);
    bone(O, f - m, yy);
    return [y + a[0] + b[0], z + a[1] + b[1], -side_(n) * line_ * -1.7];
  };
  if (hh > 0.02) pose_(y, z, 0, 0);
  else reach_(k, ID.hips, H, M, J[O][0], y, z, 1, pose_);
};

/* ---------- poses are plain numbers, so any pose can melt into any other ---------- */
const STAND = {
  oy: -0.3,
  oz: 0,
  pit: 0,
  sp: 0,
  nk: 0,
  hd: 0,
  fy: 0,
  fz: 11.3,
  fp: 0,
  f2y: 0,
  f2z: 11.3,
  f2p: 0,
  hy: 0,
  hz: -12.8,
  hp: 0,
  hm: 0,
  h2z: -12.8,
  tb: 0.05,
  tc: 0.02,
  lid: 0,
  az: 0.9,
};
const hipY = () => 19 - dropAt(19),
  clear = () => 10.6 - dropAt(10.6) - 3.2 * G.chonk * (1 - 0.62 * cl((U.drop.value - 2) / 4.3, 0, 1)) * 0.95;
const POSE = {
  stand: () => ({ ...STAND, oy: (1.7 * hipY()) / 19, pit: 0.07, nk: -0.04, hz: -14, h2z: -11, fz: 11.6, f2z: 10.3, hm: 0.05, az: 0.95 }),
  stalk: () => ({ ...STAND, oy: (-3.6 * hipY()) / 19, pit: 0.06, nk: 0.3, hd: -0.12, fz: 10.4, f2z: 9.8, hz: -14.6, h2z: -14, tb: -0.1, tc: 0.03, az: 1.36 }),
  batup: () => ({
    ...POSE.rear(),
    oy: (-5.0 * hipY()) / 19,
    pit: -1.2,
    sp: 0.1,
    nk: 0.12,
    hd: 0.16,
    hz: -7.6,
    h2z: -5.2,
    hm: -0.35,
    tb: 0.8,
    tc: -0.03,
  }),
  move: () => ({ ...STAND, az: 1.36 }),
  sit: () => {
    const oy = 5.9 - hipY() + max(0, G.chonk) * 0.7,
      rise = 17 - dropAt(17) + 1.1 - (20.5 - dropAt(20.5) + oy),
      p = -cl(Math.asin(cl(rise / 22.57, -1, 1)) + 0.1557, 0.2, 0.85),
      sz = -10 + 22 * cos(p) - 2;
    return {
      ...STAND,
      oy,
      pit: p,
      sp: -0.1,
      nk: 0.1,
      hd: 0.62,
      fz: sz - 1.2,
      f2z: sz - 0.2,
      hz: -7.2,
      h2z: -6.6,
      hm: -1.02,
      tb: 0.42,
      tc: -0.03,
      az: 0.62,
    };
  },
  beg: () => ({ ...POSE.sit(), az: 0.06, hd: 0.5 }),
  nap: () => ({
    ...STAND,
    oy: -max(1, clear() + 1.5, hipY() - 8.2),
    pit: -0.38, sp: 0.66, nk: 0.12, hd: 0.3,
    fy: 3.1, fz: 14.8, fp: -1.1, f2y: 3.1, f2z: 14, f2p: -1.1,
    hz: -3.6, h2z: -3.2, hm: -1.22,
    tb: -0.2, tc: -0.05, lid: 1, az: 1.05,
  }),
  crouch: () => ({
    ...STAND,
    oy: (-(C.act == 'land' ? 2.2 : 5.6) * hipY()) / 19,
    pit: C.act == 'land' ? 0.03 : 0.04,
    fz: 10.6,
    f2z: 10,
    nk: -0.25,
    hd: -0.2,
    hm: -0.35,
    hz: -11.5,
    h2z: -11,
    az: 1.36,
  }),
  air: () => ({
    ...STAND,
    sp: -0.16,
    nk: -0.06,
    hd: -0.05,
    fy: 11,
    fz: 22.5,
    fp: 0.35,
    f2y: 12.5,
    f2z: 20.5,
    f2p: 0.45,
    hy: 5,
    hz: -26,
    h2z: -24,
    hp: 0.9,
    hm: 1.0,
    tb: 0.02,
    tc: -0.01,
    az: 1.36,
  }),
  push: () => ({
    ...STAND,
    oy: -1.5,
    pit: -0.5,
    sp: -0.14,
    nk: -0.1,
    hd: -0.1,
    fy: 9,
    fz: 17,
    fp: 0.9,
    f2y: 10,
    f2z: 15.5,
    f2p: 0.9,
    tb: 0.05,
    tc: 0,
    az: 1.36,
  }),
  tuck: () => ({
    ...STAND,
    sp: 0.24,
    nk: -0.05,
    hd: 0.05,
    fy: 7.5,
    fz: 18,
    fp: 0.75,
    f2y: 8.5,
    f2z: 16.5,
    f2p: 0.85,
    hy: 8,
    hz: -14,
    h2z: -12,
    hp: 0.7,
    hm: 0.35,
    tb: 0.25,
    tc: 0.01,
    az: 1.36,
  }),
  reach: () => ({
    ...STAND,
    sp: -0.12,
    nk: -0.12,
    hd: 0.12,
    fy: 0.5,
    fz: 19.5,
    fp: -0.15,
    f2y: 1.5,
    f2z: 17.5,
    f2p: -0.1,
    hy: 8,
    hz: -11,
    h2z: -9.5,
    hp: 0.6,
    hm: 0.3,
    tb: 0.5,
    tc: 0.02,
    az: 1.36,
  }),
  fall: () => ({
    ...STAND,
    pit: 0.1,
    sp: -0.18,
    nk: -0.05,
    hd: 0.25,
    fy: -2.5,
    fz: 14.5,
    fp: 0.25,
    f2y: -1.2,
    f2z: 12.8,
    f2p: 0.25,
    hy: -1.5,
    hz: -14.5,
    h2z: -13,
    hp: 0.3,
    hm: 0.15,
    tb: 0.6,
    tc: 0.03,
    az: 1.15,
  }),
  held: () => ({ ...STAND, oy: 2, pit: -1.3, sp: 0.1, nk: 0.05, hd: 0.16, hz: -9, h2z: -8, tb: 0.16, tc: 0.05, az: 0.52 }),
  rear: () => {
    const L = hipY() / 19;
    return {
      ...STAND,
      oy: -4.2 * L,
      oz: 0,
      pit: -1.02,
      sp: -0.16,
      nk: -0.02,
      hd: 0.1,
      fy: 36 * L,
      fz: 10,
      fp: -1.4,
      f2y: 36 * L,
      f2z: 10,
      f2p: -1.4,
      hz: -11,
      h2z: -8.4,
      hm: -0.3,
      tb: 0.62,
      tc: -0.02,
      az: 1.42,
    };
  },
};
const pend = (w, z, l) => ({ a: 0, v: 0, w, z, l }),
  sw = [pend(6.0, 0.23, 26), pend(7.6, 0.17, 18), pend(9.4, 0.15, 12)],
  sv = pend(15, 0.2, 1);
let hh = 0;
const bT = [0, 0],
  bZ = [0, 0],
  bA = [0, 0];
const qv = {},
  mass = { y: 0, vy: 0, p: 0, vp: 0 },
  jg = [0, 0, 0],
  jv = [0, 0, 0],
  was = [0, 0, 0, 0, 0, 0],
  stp = [1, 1, 1, 1];
let lastV = 0;
const jolt = (y, p = 0) => {
  mass.vy -= y;
  mass.vp += p;
};
const R_ = (a, b) => a + Math.random() * (b - a);
let cutA = '',
  cutG = '',
  rawDt = 0;
const lo_ = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0, 0]),
  lp_ = [0, 0, 0, 0];
let stepRate = 0,
  armLow = 1,
  spS = 0; // spS: ground speed, smoothed, used to predict where a paw comes down
let hl = 0,
  hv_ = 0,
  bd = 0,
  bv_ = 0,
  onG = 0,
  settle = false;
const wb = { X: 0, Z: 0 },
  pw = [0, 1, 2, 3].map(() => ({ X: 0, Z: 0, h: 0, LX: 0, LZ: 0, lh: 0, sw: false }));
let bt = -1,
  bk = 0,
  lb = 0,
  lidMove = false,
  bw = 0,
  air = 0,
  plant = 0,
  spin = 0,
  aw = 0,
  wv = 0,
  tilt = 0,
  slowB = 0;
let rr = 0,
  sph = 0,
  ps = [0, 0],
  vs = 0,
  gr = [0, 0],
  q = POSE.stand(),
  goal = 'stand',
  clock = 0,
  phase = 0,
  look = [0, 0],
  gz = [0, 0],
  tw = [0, 0],
  nB = 2,
  nT = 3,
  pur = 0;
/** Asleep: the tail comes down to the floor and lies along it, curled round the cat's side. */
let rest = 0,
  wrap = 0.05;
const TL = [1, 2, 3, 4, 5, 6].map((i) => ID['tail' + i]),
  qA = new T.Quaternion(),
  qB = new T.Quaternion(),
  ONE = new T.Vector3(1, 1, 1),
  UP = new T.Vector3(0, 1, 0),
  SIDE = new T.Vector3(1, 0, 0);
function layTail() {
  const was = TL.map((i) => new T.Quaternion().setFromRotationMatrix(U.B.value[i])),
    k = rest * rest * (3 - 2 * rest);
  let y = tmp.set(...J[TL[0]]).applyMatrix4(U.B.value[ID.hips]).y,
    round = 0.25;
  TL.forEach((i, n) => {
    const m = min(n, TL.length - 2),
      a = J[TL[m]],
      b = J[TL[m + 1]],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      len = Math.hypot(b[0] - a[0], dy, dz),
      down = -Math.asin(cl((y - 1.6) / len, 0, 0.85));
    y += len * sin(down);
    round += n < 1 ? 0.25 : 0.52;
    qA.setFromAxisAngle(UP, round).multiply(qB.setFromAxisAngle(SIDE, down - atan2(dy, -dz)));
    const q = was[n].slerp(qA, k),
      at = new T.Vector3(...J[i]).applyMatrix4(U.B.value[info.bones[i][1]]);
    at.sub(tmp.set(...J[i]).applyQuaternion(q));
    U.B.value[i].compose(at, q, ONE);
  });
}

function pose(dt, sp) {
  const t = clock,
    g = { ...POSE[goal]() },
    rate = /air|reach|crouch|push|tuck/.test(goal) || goal == 'move' ? 13 : goal == 'held' ? 9 : goal == 'fall' ? 8.5 : goal == 'nap' ? 3 : 6.5,
    k = 1 - exp(-dt * rate);
  g.az *= C.dir < 0 ? 1 : -1;
  if (goal == 'scratch_') 0;
  {
    const N = max(1, Math.ceil(dt / 0.009)),
      e = dt / N,
      w = rate * (goal == 'move' ? 1.5 : 1.75);
    for (let i = 0; i < N; i++)
      for (const n in q)
        if (n != 'az' && !(n == 'pit' && /leap|push/.test(C.act))) {
          const z = n == 'lid' || n[0] == 'f' || (n[0] == 'h' && n != 'hd') ? 1 : 0.74;
          qv[n] = (qv[n] || 0) + (w * w * (g[n] - q[n]) - 2 * z * w * (qv[n] || 0)) * e;
          // rearing up and coming back down happen at a speed muscles can manage
          if (n == 'pit' && C.sup && !/leap|push|land/.test(C.act)) qv[n] = cl(qv[n], -5, 4.2);
          q[n] += qv[n] * e;
        }
  }
  {
    const M = /held|air|reach|fall|push|tuck/.test(goal) ? 4.6 : C.act == 'run' ? 2.8 : 1.75,
      A = /held|air|reach|fall|push|tuck/.test(goal) ? 26 : 7,
      E_ = q.az - g.az,
      gr0 = C.sup && /move|stalk|stand|sit|beg|nap|crouch|rear|batup/.test(goal),
      bt_ = gr0 ? cl(E_ * 0.62, -0.66, 0.66) : cl(-spin * 0.08, -0.15, 0.15),
      ht_ = gr0 ? cl(E_ * 0.95, -1.15, 1.15) : cl(-spin * 0.12, -0.2, 0.2);
    {
      const N = max(1, Math.ceil(dt / 0.009)),
        e = dt / N;
      for (let i = 0; i < N; i++) {
        hv_ += (100 * (ht_ - hl) - 19 * hv_) * e;
        hl += hv_ * e;
        bv_ += (44 * (bt_ - bd) - 12.8 * bv_) * e;
        bd += bv_ * e;
      }
    }
    // the head goes first, the chest follows, the hips come round last
    const want = cl((g.az - q.az) * 3.4, -M, M) * (gr0 && abs(bt_) > 0.12 ? mix(0.3, 1, cl(bd / bt_, 0, 1)) : 1);
    spin += cl(want - spin, -A * dt, A * dt);
    q.az += spin * dt;
  }
  joints();
  const p = { ...q };
  // gait: walk (lateral sequence) -> trot (diagonal pairs) -> gallop (gathered and stretched flight). A stance paw moves back
  // exactly as fast as the cat moves on; a swinging paw leaves and meets the ground at that same speed, so nothing jerks
  vs = sp > 0 ? sp : vs * exp(-dt * (!C.sup || /push|leap|land/.test(C.act) ? 30 : 7));
  spS += (sp - spS) * (1 - exp(-dt * 14));
  const v = vs,
    kG = 1 - exp(-dt * 6),
    L = hipY() / 19,
    vL = v / Math.sqrt(max(L, 0.3)),
    r1 = (gr[0] += (S3(76, 112, vL) - gr[0]) * kG),
    run = (gr[1] += (S3(125, 170, vL) - gr[1]) * kG),
    w = S3(1, 13, v);
  let F = [
      [p.fy, p.fz, p.fp],
      [p.f2y, p.f2z, p.f2p],
    ],
    H = [
      [p.hy, p.hz, p.hp, p.hm],
      [p.hy, p.h2z, p.hp, p.hm],
    ],
    bob = 0,
    ptc = 0,
    hipR = 0,
    spn = 0,
    roll = 0,
    yaw = 0,
    nod = 0,
    yawF = 0,
    rolF = 0;
  const turn = goal != 'held' && C.sup ? S3(0.2, 1.1, abs(spin)) * (1 - w) : 0,
    G3 = (a, b, c) => mix(mix(a, b, r1), c, run);
  // Bishop, Pai & Schmitt 2008: footfall timing depends on crouch (fore follows hind by 16% of a stride upright, ~33% crouched);
  // walk gives way to trot near Froude 0.5. Zubair et al. 2016: duty 0.6, trunk and head rise twice a stride, head nods after it rises.
  const psi = -q.az,
    om = -spin,
    eY = q.az - g.az,
    ground = C.sup && /move|stalk|stand|sit|beg|nap|crouch|rear|batup/.test(goal);
  wb.X += sin(psi) * sp * dt;
  wb.Z += cos(psi) * sp * dt;
  let lift_ = 0,
    sway = 0,
    hR = 0,
    hP = 0,
    hY = 0,
    sur = 0,
    lean = 0;
  for (let i = 0; i < 4; i++) lat[i] = yw[i] = 0;
  // paws already in the air finish their step after the cat stops
  const moving = w > 0.01 || turn > 0.02 || settle,
    act_ = ground && C.act != 'land' && (moving || (onG > 0.2 && pw.some((k) => k.sw)));
  onG = ground ? onG + ((act_ ? 1 : 0) - onG) * (1 - exp(-dt * (act_ ? 22 : 6))) : 0;
  if (!ground) settle = false;
  if (ground && (act_ || onG > 0.01)) {
    const duty = G3(0.6, 0.47, 0.33),
      cap = G3(24, 24.5, 27) * mix(0.55, 1, L),
      rel = 0.7 * cl(1 + p.oy / hipY(), 0.6, 1),
      D = mix(0.165, 0.33, cl((0.7 - rel) / 0.2, 0, 1) ** 1.6),
      rate_ = !act_
        ? 0
        : max((v * duty) / cap, w > 0.01 ? 1 : 0, turn > 0.02 ? 1.25 + 0.42 * abs(om) : 0, settle || !moving ? 1.5 : 0) *
          (1 + 0.05 * sin(t * 0.83) + 0.03 * sin(t * 1.9 + 1));
    stepRate = rate_ && stepRate ? stepRate + (rate_ - stepRate) * (1 - exp(-dt * 8)) : rate_;
    const fr_ = stepRate; // steps per second for each paw, eased so a paw in the air never changes its mind
    phase += dt * fr_;
    const off = [G3(1 - D, 0.5, 0.6), G3(0.5 - D, 0, 0.48), 0, G3(0.5, 0.5, 0.12)],
      lift = [G3(3.3, 4.6, 6.5) * mix(0.5, 1, L), G3(2.1, 3.2, 5) * mix(0.5, 1, L)],
      fc = [0, 0];
    tmp.set(0, 10, 11.3).applyMatrix4(U.B.value[ID.chest]);
    fc[0] = tmp.x;
    tmp.set(0, 10, -12.8).applyMatrix4(U.B.value[ID.hips]);
    fc[1] = tmp.x;
    const jH = ['humerus.L', 'humerus.R', 'thigh.L', 'thigh.R'].map((n, i) => at(ID[i < 2 ? 'chest' : 'hips'], ID[n])[0]),
      cP = cos(psi),
      sP = sin(psi),
      fresh = onG < 0.06 && !pw.some((k) => k.sw),
      slow = S3(14, 3, v);
    let worst = 0;
    for (let i = 0; i < 4; i++) {
      const u = (((phase + off[i]) % 1) + 1) % 1,
        fr = i < 2,
        hvy = 1 + 0.35 * max(0, G.chonk),
        P = pw[i],
        a = fr ? F[i] : H[i - 2],
        n = i % 2 ? 'R' : 'L',
        rx = J[ID[(fr ? 'forepaw.' : 'hindtoes.') + n]][0],
        bh = (fr ? 0.55 : -0.45) * bd,
        hx_ = (abs(fc[fr ? 0 : 1]) < 9 ? fc[fr ? 0 : 1] * 0.9 : 0) + rx * cos(bh),
        hz_ = a[1] + (fr ? -0.7 : G3(-0.5, -0.5, 0.9) * L) * w - rx * sin(bh);
      if (fresh || (!act_ && onG < 0.02)) {
        P.X = wb.X + hx_ * cP + hz_ * sP;
        P.Z = wb.Z - hx_ * sP + hz_ * cP;
        P.h = psi + bh;
        P.sw = false;
      }
      if (u < stp[i] - 0.5 && w > 0.3) jolt(G3(5.5, 13, 24) * (fr ? 1.15 : 0.85) * hvy * L, (fr ? 0.1 : -0.07) * G3(1, 1.6, 2.6));
      stp[i] = u;
      if (fr) {
        const s = u / duty,
          on_ = u < duty ? S3(0, 0.22, s) * (1 - S3(0.78, 1, s)) : 0;
        bT[i] = on_ * w;
        bZ[i] = u < duty ? (0.5 - s) * -2.6 : ((u - duty) / (1 - duty) - 0.5) * -2.6;
      }
      let y = 0,
        f = 0,
        m = 0,
        step = 1;
      if (u >= duty && !P.sw && !moving && (P.er || 0) < 0.8) {
        // standing still: nothing to do for this paw
      } else if (u < duty) {
        P.sw = false;
        const s = u / duty,
          e = max(0, (s - 0.62) / 0.38);
        f = fr ? 0.55 * e * e : 0.5 * e * e;
        m = -0.16 + 0.2 * s + 0.36 * s * s * s;
        if (slow > 0) {
          const k = 1 - slow;
          f *= k;
          m *= k;
        }
      } else {
        const s = (u - duty) / (1 - duty),
          e = s * s * (3 - 2 * s),
          b = sin(PI * s);
        if (!P.sw) {
          P.sw = true;
          P.LX = P.X;
          P.LZ = P.Z;
          P.lh = P.h;
        }
        // where the paw should come down so that it is under its shoulder or hip halfway through the next stance
        const tt = fr_ > 0 ? (1 - u + duty * 0.5) / fr_ : 0,
          dp = cl(om * tt, -abs(eY) - 0.04, abs(eY) + 0.04),
          ds = spS * tt,
          pm = psi + dp,
          X = wb.X + sin(psi + dp / 2) * ds,
          Z = wb.Z + cos(psi + dp / 2) * ds,
          TX = X + hx_ * cos(pm) + hz_ * sin(pm),
          TZ = Z - hx_ * sin(pm) + hz_ * cos(pm),
          far = hypot(TX - P.LX, TZ - P.LZ);
        step = mix(1, S3(0.35, 2.2, far), slow);
        P.X = mix(P.LX, TX, e);
        P.Z = mix(P.LZ, TZ, e);
        P.h = mix(P.lh, pm + bh, e);
        y =
          (fr ? lift[0] : lift[1]) *
          (1 + 0.13 * sin(i * 2.1 + Math.floor(phase + off[i]) * 2.4)) *
          (0.35 * b + 0.65 * b * b) *
          (1.25 - 0.5 * s) *
          mix(1, 0.8, slow) *
          step;
        f = (mix(fr ? 0.55 : 0.5, 0, e) * (1 - slow) + (fr ? 1.55 : 0.8) * b * (1 - s) - 0.22 * b * s) * step;
        m = (mix(0.4, -0.16, e) * (1 - slow) + 0.62 * b * (1 - s * 0.7)) * step;
      }
      {
        const X = wb.X + hx_ * cP + hz_ * sP,
          Z = wb.Z - hx_ * sP + hz_ * cP,
          e = hypot(P.X - X, P.Z - Z),
          m = mix(13, 17, run);
        if (e > m) {
          P.X = X + ((P.X - X) * m) / e;
          P.Z = Z + ((P.Z - Z) * m) / e;
        }
      }
      const dx = P.X - wb.X,
        dz = P.Z - wb.Z,
        lx = dx * cP - dz * sP,
        lz = dx * sP + dz * cP,
        er = hypot(lx - hx_, lz - hz_);
      worst = max(worst, er);
      P.er = er;
      {
        const room = max(0.5, jH[i] - (fr ? 9.2 : 9.8) * mix(0.75, 1, L));
        y = y < room * 0.5 ? y : room * 0.5 + room * 0.5 * (1 - exp(-(y - room * 0.5) / (room * 0.5)));
      }
      const oN = fr ? onG : onG * (1 - S3(0.36, 0.5, -p.oy / hipY()));
      a[0] += y * oN;
      a[1] = mix(a[1], lz, oN);
      lat[i] = cl((lx - rx) * oN, -9, 9);
      yw[i] = (P.h - psi) * oN;
      a[2] += f * oN;
      if (!fr) a[3] += m * oN;
    }
    settle = v < 4 && ((act_ && worst > 0.8) || (settle && worst > 0.45));
    const c = 2 * PI * phase,
      ga = cos(c + 0.25),
      cf = c + 2 * PI * off[0],
      cr = c + 2 * PI * off[1],
      wk = w * (1 - r1),
      ms = (2 * PI * (1 + duty)) / 2,
      lp = (x) => cos(2 * (cf - ms) - x); // cf, cr: left and right foreleg cycles; ms: middle of the swing
    bob = w * G3(-0.35 * L + 0.4 * L * lp(0), -0.8 * L + 0.95 * cos(2 * c - 1.6), -2.5 * L + 1.7 * cos(2 * c - 5.6));
    ptc = w * run * 0.07 * sin(c - 0.4);
    hipR = -w * (run * 0.34 * ga);
    spn = w * run * 0.24 * ga;
    yaw = w * (1 - run) * 0.075 * cos(c - 0.6);
    yawF = w * (1 - run) * 0.04 * cos(cf - 0.6);
    roll = w * (1 - run) * 0.045 * sin(c - 0.4) + turn * 0.02 * sin(c);
    rolF = w * (1 - run) * 0.026 * sin(cf - 0.4);
    hY = wk * 0.035 * lp(0.8);
    hP = -wk * 0.026 * lp(2.03);
    hR = wk * 0.014 * cos(cr);
    sway = wk * side_('L') * 0.3 * cos(cr) + turn * side_('L') * 0.35 * cos(cr);
    sur = wk * 0.42 * sin(2 * (cf - 2 * PI * (duty + 0.02)));
    lean = -cl(atan2(v * om, 981), -0.38, 0.38);
  }
  line_ = w * (1 - 0.55 * run);
  for (let i = 0; i < 2; i++) {
    const want =
      (w > 0.01 ? bT[i] * (1 - 0.4 * run) : 0) + 0.55 * S3(-2, -6, p.oy) * (goal == 'crouch' || goal == 'nap' ? 1 : goal == 'stalk' ? 1.2 : 0);
    bA[i] += (want - bA[i]) * (1 - exp(-dt * 14));
  }
  U.blade.value.set(bA[0], bZ[0], bA[1], bZ[1]);
  // scratching: both arms reach high up the wall; each paw hooks in, drags down with the shoulder's weight, peels off and swings back up
  rr += ((C.act == 'scratch' ? 1 : 0) - rr) * (1 - exp(-dt * 6));
  const strokes = [];
  if (rr > 0.01) {
    sph += dt * (1.55 + 0.35 * sin(t * 0.9)) * (C.act == 'scratch' ? 1 : 0);
    for (let i = 0; i < 2; i++) {
      const u = (sph + i * 0.5) % 1,
        D = 0.6,
        k = (1 - D) / D;
      let h,
        off = 0,
        f = -1.52,
        up,
        hook = 0.3;
      if (u < D) {
        const s = u / D;
        h = 1 - s;
        f = -2.35 + 0.62 * s;
        hook = -1.45 - f + 0.22 * sin(PI * s);
      } else {
        const s = (u - D) / (1 - D),
          s2 = s * s,
          s3 = s2 * s,
          b = sin(PI * s);
        h = 3 * s2 - 2 * s3 - k * (s3 - 2 * s2 + s) - k * (s3 - s2);
        off = 3.6 * b * b ** 0.3;
        f = mix(-1.73, -2.35, s2 * (3 - 2 * s)) + 0.95 * b * (1 - s * 0.55);
        hook = mix(0.28, 0.9, s);
      }
      up = mix(-0.1, -0.62, cl(h, 0, 1));
      if (u < ps[i] && rr > 0.85 && C.act == 'scratch') C.dig = i + 1;
      ps[i] = u;
      strokes.push({ h, off, f, up, hook });
    }
    const a = strokes[0].h - strokes[1].h,
      m = (strokes[0].h + strokes[1].h) / 2 - 0.5;
    bob += rr * (0.7 * m);
    ptc += rr * (-0.05 * m);
    roll += rr * 0.05 * a;
    yaw += rr * 0.07 * a;
    spn -= rr * 0.1 * m;
    nod += rr * (-0.1 - 0.05 * m);
  }
  bw += ((C.act == 'bat' && C.t > 0.06 ? 1 : 0) - bw) * (1 - exp(-dt * 8));
  const ask = C.act == 'beg' ? 1 : 0,
    joy = min(1, pur);
  {
    const T = C.t,
      phase_ = T < 2.6 ? 0 : (T - 2.6) % 4.2,
      up = ask && T > 2.6 && phase_ < 2.5 ? 1 : 0;
    aw += (up - aw) * (1 - exp(-dt * 7));
    wv = aw * sin(phase_ * 7.2);
    const side = (Math.floor(T / 2.3) % 3) - 1;
    tilt += (ask * 0.27 * (T < 0.8 ? 0 : side || 0.6) + joy * 0.2 * sin(t * 2.3) - tilt) * (1 - exp(-dt * 4.5));
    const sb = ask && T > 1.2 ? max(0, sin(((T - 1.2) * 2 * PI) / 5.2 - 1.2) - 0.72) / 0.28 : 0;
    slowB += (sb * (1 - aw) ** 3 - slowB) * (1 - exp(-dt * 9));
  }
  {
    const fl = C.act == 'leap' ? 1 - S3(0.13, 0.02, C.dur - C.t) : C.act == 'push' ? S3(0, 0.06, C.t) : 0;
    air += (fl - air) * (C.act == 'leap' || C.act == 'push' ? 1 : 1 - exp(-dt * 22));
    if (air > 0.01) {
      const P0 = 20.5 - dropAt(20.5),
        turn_ = (a) => {
          const o = rot(a[0] - P0, a[1] + 10, p.pit),
            y = P0 + p.oy + o[0],
            z = -10 + o[1];
          a[0] = mix(a[0], max(y, C.act == 'leap' ? -40 : 0), air);
          a[1] = mix(a[1], z, air);
          a[2] += p.pit * air;
          if (a.length > 3) a[3] += p.pit * air;
        };
      F.forEach(turn_);
      const K = H.map((a) => [...a]);
      H.forEach(turn_);
      plant += ((C.act == 'push' ? 1 : 0) - plant) * (C.act == 'push' ? 1 : 1 - exp(-dt * 16));
      if (plant > 0.01 && C.pl) {
        const y = (C.y - C.pl.y) / px,
          z = ((C.pl.x - C.x) * C.dir) / px;
        H.forEach((a, i) => {
          a[0] = mix(a[0], y, plant);
          a[1] = mix(a[1], -12.4 + i * 0.9 + z, plant);
          const hr = C.act == 'push' ? S3(-0.015, 0.085, C.t) : 1;
          a[2] = mix(a[2], 0.55, plant * hr);
          a[3] = mix(a[3] - p.pit * air * (1 - hr), 0.75, plant * hr);
        });
      }
    }
  }
  const wig =
    C.act == 'crouch' && C.t > 0.12
      ? S3(0.12, 0.25, C.t) * S3(C.dur, C.dur - 0.12, C.t) * 0.075 * sin(t * 24)
      : C.act == 'hunt' && C.ph == 'set'
        ? S3(0.1, 0.3, C.pt) * 0.1 * sin(t * 21)
        : 0; // the little wiggle before it goes
  // carried by the scruff: spine, legs and tail are loose pendulums that trail the hand, each with its own rhythm
  hh += ((C.act == 'held' ? 1 : 0) - hh) * (1 - exp(-dt * (C.act == 'held' ? 9 : 7)));
  const sA = sin(q.az),
    cA = cos(q.az),
    b1 = (sw[1].a - sw[0].a) * hh,
    b2 = (sw[2].a - sw[0].a) * hh,
    kick = hh * C.fuss;
  C.fuss = max(0, (C.fuss || 0) - dt * 0.75);
  // a resting paw that has to move takes a small step instead of sliding
  if (!/held|fall|air|rear|reach|push|tuck|batup/.test(goal)) {
    F[0][0] += min(1.6, abs(g.fz - q.fz) * 0.55);
    F[1][0] += min(1.6, abs(g.f2z - q.f2z) * 0.55);
    H[0][0] += min(1.3, abs(g.hz - q.hz) * 0.4);
    H[1][0] += min(1.3, abs(g.h2z - q.h2z) * 0.4);
  }
  // the trunk is a sprung mass: it sinks on impact, squats back when it speeds up, dives forward when it brakes
  {
    const acc = cl((v - lastV) / max(dt, 0.004), -600, 320) * (C.sup ? 1 : 0);
    lastV = v;
    const N = max(1, Math.ceil(dt / 0.008)),
      e = dt / N,
      gr_ = C.sup ? 1 : 0;
    for (let i = 0; i < N; i++) {
      mass.vy += (-190 * mass.y - 13 * mass.vy) * e;
      mass.y = cl(mass.y + mass.vy * e, -8.5 * L, 1.6);
      mass.vp += (-150 * (mass.p + acc * 0.00042) - 12 * mass.vp) * e;
      mass.p = cl(mass.p + mass.vp * e, -0.35, 0.35);
    }
    if (!gr_) {
      mass.y *= exp(-dt * 10);
      mass.p *= exp(-dt * 6);
    }
  }
  const still = goal == 'stand' ? 1 : 0,
    sh = still * 0.018 * sin(t * 0.55);
  {
    const s0 = rr > 0.01 && w < 0.01;
    if (s0) {
      yawF = -yaw * 1.5;
      rolF = 0;
    }
  }
  const yR = yaw * 0.4 - 0.45 * bd,
    dy = (yawF - yaw * 0.4 + bd) / 3,
    dr = (rolF - roll) / 3;
  bone(0, p.pit + ptc + mass.p, yR, roll + lean + sh + 0.05 * aw * side_('L'), 1, p.oy + bob + max(mass.y, -max(1, hipY() + p.oy - 6.5)), p.oz + sur);
  U.B.value[0].elements[12] += 10 * sin(0.45 * bd) + sway - sin(lean) * J[0][1];
  bone(ID.hips, hipR - b1 * 0.35 * sA + kick * 0.07 * sin(t * 13), wig + yaw + b1 * 0.35 * cA, -roll * 0.4);
  const br = 0.007 * sin(t * (goal == 'nap' ? 1.1 : 1.8));
  bone(ID.spine1, p.sp * 0.35 + spn * 0.4 + b1 * 0.12 * sA, dy - b1 * 0.12 * cA, dr);
  bone(ID.spine2, p.sp * 0.35 + spn * 0.4, dy, dr);
  bone(ID.chest, p.sp * 0.3 + spn * 0.2 + br, dy, dr);
  // the head aims at a world direction, whatever the body does under it
  const kg = 1 - exp(-dt * 4);
  gz[0] += (look[0] - gz[0]) * kg;
  gz[1] += (look[1] - gz[1]) * kg;
  const calm = goal == 'nap' ? 0.0 : goal == 'rear' ? 0.35 : run > 0.5 ? 0.25 : 1;
  const cg = GP[ID.chest],
    wantN = p.nk + w * G3(0.16, 0.2, 0.34) + nod - mass.y * 0.022,
    hx = p.hd - gz[1] * calm * 0.6 + (C.act == 'crouch' ? C.aim || 0 : 0);
  bone(ID.neck, wantN - cg * 0.18 - hY + 0.01 * sin(t * 1.7), gz[0] * 0.4 * calm + (hl - 0.55 * bd) * 0.5, 0);
  bone(
    ID.head,
    -GP[ID.neck] * 0.88 + hx * 0.45 + hP + hY * 0.4 + w * (1 - run) * 0.21 + 0.5 * sw[0].a * sin(q.az),
    gz[0] * 0.6 * calm - yawF * 0.8 + (hl - 0.55 * bd) * 0.5,
    0.05 * sin(t * 0.4) * calm + 0.5 * sw[0].a * cos(q.az) + tilt + hR - rolF * 0.8 - lean * 0.8,
    G.head,
  );
  if (t > nT) {
    tw[(Math.random() * 2) | 0] = 1;
    nT = t + 2 + Math.random() * 5;
  }
  tw = tw.map((x) => x * exp(-dt * 7));
  const flat = C.act == 'scratch' ? 0.35 : run * 0.35;
  bone(ID['ear.L'], -flat * 0.6, -0.35 * tw[0], 0, G.ears);
  bone(ID['ear.R'], -flat * 0.6, 0.35 * tw[1], 0, G.ears);
  wrap += ((/sit|beg|nap/.test(goal) ? 0.26 : 0.05) - wrap) * (1 - exp(-dt * 3));
  rest += ((goal == 'nap' ? 1 : 0) - rest) * (1 - exp(-dt * 4));
  for (let i = 1; i <= 6; i++)
    bone(
      ID['tail' + i],
      (i == 1 ? p.tb - cg * 0 : p.tc) +
        (goal == 'nap' ? 0.0 : 0.014 * i * sin(t * 1.1 - 0.5 * i)) +
        run * 0.03 * sin(2 * PI * phase - i * 0.6) -
        b2 * 0.24 * sA,
      b2 * 0.24 * cA +
        wrap +
        (goal == 'nap' ? 0.004 : 0.024 + 0.018 * i) * sin(t * (C.act == 'held' ? 4 : 1.15) - 0.62 * i),
    );
  if (rest > 0.001) layTail();
  {
    const cut = C.act != cutA;
    cutA = C.act;
    const e = exp(-dt * (C.act == 'land' ? 26 : C.act == 'leap' ? 20 : C.act == 'push' ? 14 : 11));
    [...F, ...H].forEach((a, i) => {
      const V = [a[0], a[1], a[2], a[3] || 0, lat[i], yw[i]],
        o = lo_[i],
        pv = lp_[i];
      for (let k = 0; k < 6; k++) {
        if (cut && pv) o[k] = cl(pv[k] - V[k], -14, 14);
        else o[k] *= e;
        V[k] += o[k];
      }
      lp_[i] = V;
      a[0] = V[0];
      a[1] = V[1];
      a[2] = V[2];
      if (i > 1) a[3] = V[3];
      lat[i] = V[4];
      yw[i] = V[5];
    });
  }
  ['L', 'R'].forEach((n, i) => {
    const o = strokes[i],
      f = F[i];
    if (hh > 0.02 && !o) {
      const A = at(ID.chest, ID['humerus.' + n]),
        K = armL(),
        w_ = C.fuss * sin(t * 12 + i * PI),
        d = rot(-(12.6 + sv.a * 0.5 + (i ? 0.9 : 0)) * K, (6.8 + (i ? 1.2 : 0) + 2.4 * w_) * K, -b2 * 0.8 * sA + 0.05 * sin(t * 2.1 + i));
      return fore(n, mix(f[0], A[0] + d[0] + 1.6 * w_, hh), mix(f[1], A[1] + d[1], hh), mix(f[2], 1.0 + 0.3 * w_, hh), hh, 0.12 + 0.1 * w_, 0.35);
    }
    if (i == 0) armLow += ((goal == 'batup' || (C.act != 'bat' && armLow < 0.5) ? 0 : 1) - armLow) * (1 - exp(-dt * 9));
    if (bw > 0.01 && !o && hh < 0.02) {
      const A = at(ID.chest, ID['humerus.' + n]),
        K = armL(),
        PY = (C.y - ptr.y) / px,
        PZ = ((ptr.x - C.x) * C.dir) / px,
        u = (clock * 1.75 + i * 0.5) % 1,
        st = u < 0.22 ? S3(0, 0.22, u) : 1 - S3(0.42, 1, u),
        low = armLow,
        one = i == 0 ? 1 - armLow : 1,
        ty =
          mix(A[0] - mix(0.8, 1.5, low) * K, cl(PY, 0, A[0] + 12 * K), st) +
          3.2 * K * sin(PI * st) * (u < 0.42 ? 1 : 0.35) -
          (u < 0.22 ? 0 : u < 0.42 ? (u - 0.22) * 22 : 4.4 * st),
        tz = mix(A[1] + mix(10.4, 9.2, low) * K, max(A[1] + 6 * K, PZ), st),
        d = hypot(ty - A[0], tz - A[1]),
        q_ = min(1, (14.3 * K) / max(d, 0.1)),
        w_ = bw * one,
        dir = atan2(ty - A[0], tz - A[1]),
        fx =
          u < 0.22
            ? mix(0.85, -dir * 0.8 - 0.3, st)
            : u < 0.42
              ? mix(-dir * 0.8 - 0.3, 0.25 - dir * 0.6, (u - 0.22) / 0.2)
              : mix(0.85, 0.25 - dir * 0.6, st);
      return fore(
        n,
        mix(f[0], A[0] + (ty - A[0]) * q_, w_),
        mix(f[1], A[1] + (tz - A[1]) * q_, w_) + 30 * K * w_ * (1 - w_),
        mix(f[2], fx, w_),
        w_,
        mix(-0.12, mix(-0.4, -0.25, low), st),
        mix(0.35, u < 0.42 ? -0.25 : 0.2, st),
      );
    }
    if (aw > 0.01 && i == 1 && !o && hh < 0.02) {
      const A = at(ID.chest, ID['humerus.' + n]),
        K = armL();
      return fore(
        n,
        mix(f[0], A[0] + (-1.2 + 2.6 * wv) * K, aw),
        mix(f[1], A[1] + (11.2 - 1.0 * wv) * K, aw),
        mix(f[2], -1.15 - 0.35 * wv, aw),
        aw,
        -0.22 - 0.1 * wv,
        0.1,
      );
    }
    if (!o) return fore(n, ...f);
    const S = ID['scapula.' + n],
      A = at(ID.chest, ID['humerus.' + n]),
      K = armL(),
      y = A[0] + mix(-1.5, 12.2, o.h) * K,
      zz = gap() - o.off * K;
    C.top = A[0] + 12.2 * K;
    fore(n, mix(f[0], y, rr), mix(f[1], zz, rr) + 13 * K * 4 * rr * (1 - rr), mix(f[2], o.f, rr), rr, o.up, o.hook);
  });
  ['L', 'R'].forEach((n, i) => {
    const f = H[i];
    if (hh < 0.02) return hind(n, ...f);
    const A = at(ID.hips, ID['thigh.' + n]),
      L = hipY() / 19,
      w_ = C.fuss * sin(t * 11 + i * PI),
      d = rot(
        -(17.2 + sv.a - (i ? 1.3 : 0) - 2.6 * max(0, w_)) * L,
        (3.4 + (i ? 1.5 : 0) + 3.6 * w_) * L,
        -b2 * 0.9 * sA + 0.05 * sin(t * 1.7 + i * 2),
      );
    hind(n, mix(f[0], A[0] + d[0], hh), mix(f[1], A[1] + d[1], hh), mix(f[2], 1.05, hh), mix(f[3], 0.3 + 0.3 * w_, hh));
  });
  {
    tmp.set(0, 14, -2).applyMatrix4(U.B.value[ID.spine2]);
    const P = [tmp.x, tmp.y - C.y / px, tmp.z + (C.dir * C.x) / px],
      D = max(dt, 0.004),
      m = U.B.value[ID.spine2].elements,
      gl_ = [-m[1], -m[5], -m[9]],
      N = max(1, Math.ceil(dt / 0.008)),
      e = dt / N;
    for (let i = 0; i < 3; i++) {
      const vel = cl((P[i] - was[i]) / D, -900, 900),
        ac = cl((vel - was[i + 3]) / D, -5200, 5200);
      was[i] = P[i];
      was[i + 3] = mix(was[i + 3], vel, 0.6);
      const rest = (gl_[i] - (i == 1 ? -1 : 0)) * (i == 1 ? 0.5 : 1.7);
      for (let n = 0; n < N; n++) {
        jv[i] += (-260 * (jg[i] - rest) - 6.2 * jv[i] - ac * 0.2) * e;
        jg[i] = cl(jg[i] + jv[i] * e, -2.3, 2.3);
      }
    }
    U.jig.value.set(...jg);
  }
  [
    ['foretoes.L', 11.3],
    ['foretoes.R', 11.3],
    ['hindtoes.L', -12.8],
    ['hindtoes.R', -12.8],
  ].forEach(([n, z], i) => {
    const k = ID[n];
    tmp.set(J[k][0], 0.4, z).applyMatrix4(U.B.value[k]);
    paws4[i].set(tmp.x, tmp.y - 0.4, tmp.z);
  });
  if (t > nB && bt < 0 && goal != 'nap') {
    bt = 0;
    bk = /^(sit|stand|beg|pet)$/.test(C.act) && Math.random() < (pur > 0.05 ? 0.5 : 0.1) ? 1 : 0;
    nB = t + (Math.random() < 0.16 ? 0.42 : R_(3.5, 9));
  }
  {
    const nap = C.act == 'nap',
      T_ = C.t,
      rest = ask ? 0 : 0,
      heavy = nap ? S3(0.8, 2.1, T_) * (T_ > 5.5 ? 1 - S3(4.2, 4.5, (T_ - 5.5) % 7.5) * (1 - S3(5.6, 6.0, (T_ - 5.5) % 7.5)) : 1) : 0,
      want = max(rest, heavy, 0),
      v_ = want > lb ? 1.7 : C.act == 'held' || C.act == 'fall' ? 7 : nap ? 3.4 : 5;
    lb += cl((want - lb) * (1 - exp(-dt * 11)), -v_ * dt, v_ * dt);
    pur = max(0, pur - dt * 0.5);
    let k = 0;
    if (bt >= 0) {
      bt += max(dt, rawDt);
      if (bk) {
        k = 0.82 * S3(0, 0.3, bt) * (1 - S3(0.36, 0.85, bt));
        if (bt > 0.85) bt = -1;
      } else {
        k = S3(0, 0.075, bt) * (1 - S3(0.085, 0.24, bt) ** 0.8);
        if (bt > 0.24) bt = -1;
      }
    }
    k = max(k, slowB * 0.7);
    U.lid.value = 1 - (1 - lb) * (1 - k);
    lidMove = bt >= 0 || abs(want - lb) > 0.02 || slowB > 0.02;
  }
  U.pupil.value = 0.2 + G.pup + (C.prey ? 0.17 : 0) + 0.16 * ask + (run > 0.5 ? 0.12 : 0);
  U.breath.value = 0.16 + 0.16 * sin(t * 1.7);
  for (const e of eyes)
    e.u.eM.value
      .copy(U.B.value[HB])
      .multiply(e.rest.setPosition(e.c.x + sign(e.c.x) * U.eyeD.value, e.c.y - U.drop.value, e.c.z))
      .multiply(mR.makeRotationFromEuler(eu.set(-cl(look[1] - gz[1], -0.15, 0.15), cl(look[0] - gz[0], -0.2, 0.2), 0)))
      .multiply(((k) => mA.makeScale(k, k, k))(e.r * U.eyeS.value * (1 - 0.1 * min(1, U.lid.value * 1.1))));
}
function aim() {
  const a = q.az,
    el = 0.09;
  cam.position.set(sin(a) * cos(el) * DIST, WH / 2 - FOOT + sin(el) * DIST, cos(a) * cos(el) * DIST + ZC * abs(sin(a)));
  cam.lookAt(0, WH / 2 - FOOT, ZC * abs(sin(a)));
  cam.updateMatrixWorld();
}
const nape = () => {
  tmp
    .set(0, 25.2 - dropAt(25.2), 11.5)
    .applyMatrix4(U.B.value[ID.chest])
    .project(cam);
  return [(tmp.x * 0.5 + 0.5) * WW * px, (0.5 - tmp.y * 0.5) * WH * px];
};
function draw() {
  if (stale) {
    stale = false;
    bake();
  }
  aim();
  const a = q.az;
  U.L.value.set(sin(a + 0.5) * 0.62, 0.8, cos(a + 0.5) * 0.62).normalize();
  lc.position.copy(U.L.value).multiplyScalar(110);
  lc.position.y += 16;
  lc.lookAt(0, 16, 0);
  lc.updateMatrixWorld();
  U.SV.value.multiplyMatrices(lc.projectionMatrix, lc.matrixWorldInverse);
  blob.position.y = 0;
  shU.k.value = C.sup && !['held', 'leap', 'push', 'fall'].includes(C.act) ? 1 : 0;
  shU.len.value.set(8.5, goal == 'rear' ? 8 : /sit|beg/.test(goal) ? 11 : 19);
  shU.mid.value = goal == 'rear' ? -9 : /sit|beg/.test(goal) ? -5 : -1;
  gl.setRenderTarget(smt);
  gl.render(shScene, lc);
  gl.setRenderTarget(null);
  if (rigV) bones();
  gl.render(scene, cam);
}
let rigV = false;
const rgG = new T.BufferGeometry(),
  rgP = new Float32Array(NB * 6);
rgG.setAttribute('position', new T.BufferAttribute(rgP, 3));
const rg = new T.LineSegments(rgG, new T.LineBasicMaterial({ color: 0xff2200, depthTest: false, transparent: true }));
rg.frustumCulled = false;
rg.renderOrder = 9;
rg.visible = false;
scene.add(rg);
const bones = () => {
  rg.visible = true;
  info.bones.forEach((b, i) => {
    tmp
      .set(...J[i])
      .applyMatrix4(U.B.value[i])
      .toArray(rgP, 6 * i);
    tmp
      .set(b[3][0], b[3][1] - dropAt(b[3][1]), b[3][2])
      .applyMatrix4(U.B.value[i])
      .toArray(rgP, 6 * i + 3);
  });
  rgG.attributes.position.needsUpdate = true;
};

/* ---------- the world: ledges to stand on and walls to scratch, in overlay pixels ---------- */
let wins = []; // front to back: {id,x,y,w,h}
let ledges = [],
  walls = [];
const vis = (i, y, a, b) => {
  let s = [[a, b]];
  for (let k = 0; k < i; k++) {
    const r = wins[k];
    if (r.y < y - 2 && r.y + r.h > y + 2)
      s = s.flatMap(([l, m]) =>
        r.x >= m || r.x + r.w <= l
          ? [[l, m]]
          : [
              [l, r.x],
              [r.x + r.w, m],
            ].filter(([c, d]) => d - c > 1),
      );
  }
  return s;
};
let view = { t: 0, b: 1, w: 1 };
const mouse = { x: -1, y: -1 };
const here_ = (e) => {
  const r = root.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};
/** Everything is measured from the top left of `root`. a, b: where the ledge ends. i, j: how far the cat wanders on it. */
function world() {
  const o = root.getBoundingClientRect();
  view = { t: -o.top, b: innerHeight - o.top, w: o.width };
  if (mouse.x >= 0 && !grab) {
    ptr.x = mouse.x - o.left;
    ptr.y = mouse.y - o.top;
  }
  wins = [];
  walls = [
    { x: 0, d: -1, t: 0, b: o.height },
    { x: o.width, d: 1, t: 0, b: o.height },
  ];
  ledges = [{ id: 'end', y: o.height, a: 0, b: o.width, i: 0, j: o.width, x0: 0, wide: true }];
  const own = [];
  root.querySelectorAll('[data-ledge]').forEach((e, n) => {
    const r = e.getBoundingClientRect(),
      x = r.left - o.left,
      y = r.top - o.top;
    if (!r.width) return;
    if (e.dataset.ledge == 'wide') ledges.push({ id: 'l' + n, y, a: -70 * px, b: o.width + 70 * px, i: 0, j: o.width, x0: 0, wide: true });
    else own.push({ id: 'l' + n, x, y, w: r.width, h: r.height, z: +e.style.zIndex || 0 });
  });
  wins = own.sort((a, b) => b.z - a.z);
  wins.forEach((r, i) => {
    vis(i, r.y, max(r.x, 0), min(r.x + r.w, o.width)).forEach(([a, b], n) => {
      if (b - a > 34 * px) ledges.push({ id: r.id + (n ? '.' + n : ''), y: r.y, a, b, i: a, j: b, x0: r.x });
    });
    // a side to scratch, only where the whole cat fits on the page beside it
    if (r.x > 38 * px) walls.push({ x: r.x, d: 1, t: r.y, b: r.y + r.h, i });
    if (o.width - r.x - r.w > 38 * px) walls.push({ x: r.x + r.w, d: -1, t: r.y, b: r.y + r.h, i });
  });
}
/** The cat fits between this ledge and the top of the screen, and the ledge itself is on screen. */
const inView = (l) => l.id != 'end' && l.y - 34 * px > view.t && l.y < view.b - 4;
/** The ground under the cat. */
const below = () => ledges.filter((l) => l.wide && l.y >= C.y - 1).sort((a, b) => a.y - b.y)[0] || ledges[0];
/** When the reader has scrolled the cat away, it walks in from the side on an edge that is on screen. */
let away = 0;
function follow(dt) {
  if (/held|leap|push|fall/.test(C.act)) return;
  const seen_ = C.y > view.t + 26 * px && C.y - 30 * px < view.b;
  away = seen_ ? 0 : away + dt;
  if (away > 0.25) enter();
}
function enter() {
  const o = ledges.filter((l) => l.wide && inView(l)),
    // a window near the side of the page: it leaps onto it from outside
    near = ledges
      .filter((l) => !l.wide && inView(l) && min(l.a, view.w - l.b) < 40 * px)
      .map((l) => ({ l, left: l.a < view.w - l.b }));
  if (!calm && !abed && near.length && (!o.length || Math.random() < 0.6)) {
    const { l, left } = near[(Math.random() * near.length) | 0],
      x = left ? min(l.b - 16 * px, l.a + 34 * px) : max(l.a + 16 * px, l.b - 34 * px);
    away = 0;
    Object.assign(C, { x: left ? -30 * px : view.w + 30 * px, y: l.y + 6 * px, sup: null, dir: left ? 1 : -1, vx: 0, vy: 0, v: 0, prey: false });
    spring(l, x, () => act('sit', R(3, 6)));
    return true;
  }
  if (!o.length) return false;
  const l = o.sort((a, b) => b.y - a.y)[0],
    left = Math.random() < 0.5;
  away = 0;
  if (calm || abed) {
    Object.assign(C, { x: l.j * 0.7, y: l.y, sup: l, dir: -1, vx: 0, vy: 0, v: 0 });
    act(abed ? 'nap' : 'sit', 1e9);
    return true;
  }
  Object.assign(C, { x: left ? -34 * px : view.w + 34 * px, y: l.y, sup: l, dir: left ? 1 : -1, vx: 0, vy: 0, v: 0, prey: false });
  go(view.w * (left ? R(0.3, 0.6) : R(0.4, 0.7)), false);
  return true;
}

/* ---------- the cat's mind ---------- */
const C = { x: 0, y: 0, vx: 0, vy: 0, dir: 1, sup: null, act: 'fall', t: 0, dur: 0, to: 0, then: null },
  ptr = { x: -1, y: -1, t: 0 };
let pep = 1;
const R = (a, b) => a + Math.random() * (b - a),
  act = (a, dur = 0, o = {}) => {
    Object.assign(C, { act: a, t: 0, dur }, o);
    if (/^(sit|nap|stand|beg|pet|held|scratch)$/.test(a)) C.prey = false;
    C.set = a == 'sit' || a == 'nap' || a == 'beg';
    goal =
      {
        walk: 'move',
        run: 'move',
        scratch: 'rear',
        leap: 'air',
        push: 'push',
        crouch: 'crouch',
        fall: 'fall',
        land: 'crouch',
        held: 'held',
        hunt: 'stalk',
        bat: 'stalk',
        sit: 'sit',
        nap: 'nap',
        beg: 'beg',
        pet: /sit|nap|beg/.test(goal) ? goal : 'stand',
      }[a] || 'stand';
  };
const led = () => ledges.find((l) => l.id == C.sup?.id && C.x > l.a - 4 && C.x < l.b + 4),
  pad = () => 16 * px;
const hx_ = () => cl(-sin(q.az) / 0.97, -1, 1),
  tv_ = () => {
    const l = led();
    return l && min(C.x - l.a, l.b - C.x) > 70 ? (C.act == 'run' ? 26 : 15) * mix(0.6, 1, hipY() / 19) : 0;
  };
const go = (x, run, then) => {
  const l = led() || below(),
    w = pad();
  C.to = cl(x, min(l.i + w, (l.i + l.j) / 2), max(l.j - w, (l.i + l.j) / 2));
  if (abs(C.to - C.x) < 6) {
    then?.();
    if (!then) act('stand', 1);
    return;
  }
  act(run ? 'run' : 'walk', 0, { then });
};
const canScratch = () => {
  const l = led();
  if (!l) return [];
  return walls
    .filter(
      (w) =>
        w.t < l.y - 30 * px &&
        w.b > l.y - 22 * px &&
        (w.i === undefined ||
          !wins.slice(0, w.i).some((k) => k.x < w.x - 2 && k.x + k.w > w.x + 2 && k.y < l.y - 25 * px && k.y + k.h > l.y - 25 * px)),
    )
    .map((w) => ({ w, x: w.x - w.d * gap() * px }))
    .filter((s) => s.x > l.a + 6 * px - 1 && s.x < l.b - 6 * px + 1);
};
const scratch = () => {
  const s = canScratch();
  if (!s.length) {
    const f = below();
    if (f && led()?.id != f.id) {
      leap(f, cl(C.x + R(-200, 200), f.i + 90, f.j - 90), () => scratch());
      return true;
    }
    return false;
  }
  const near = s.sort((a, b) => abs(a.x - C.x) - abs(b.x - C.x)),
    k = near[Math.random() < 0.7 ? 0 : (Math.random() * s.length) | 0];
  C.to = k.x;
  const begin = () => {
    C.dir = k.w.d;
    act('turn', 0, { then: () => act('scratch', R(3, 5.5), { dir: k.w.d, wall: k.w, x: k.x, nm: 0.3 }) });
  };
  if (abs(k.x - C.x) < 4) begin();
  else act('walk', 0, { then: begin });
  return true;
};
const thud = (v) => {
  const c = cl(v / px, 0, 560);
  jolt(c * 0.3 * (1 + 0.2 * max(0, G.chonk)), c * 0.0042);
};
const GR = () => 981 * px; // 981 cm/s2 at the cat's own scale
const spring = (l, x, then, hop) => {
  const L = hipY() / 19,
    g = GR(),
    plan = (X, Y) => {
      const apex = min(Y, l.y) - (hop ?? (l.y > Y + 30 ? 2.5 + (0.03 * abs(x - X)) / px : 5 + (0.07 * abs(x - X)) / px)) * px,
        T = Math.sqrt((2 * (Y - apex)) / g) + Math.sqrt((2 * (l.y - apex)) / g);
      return { apex, T, vx: (x - X) / T, vy: -Math.sqrt(2 * g * (Y - apex)) };
    };
  const a = plan(C.x, C.y),
    v = hypot(a.vx, a.vy),
    S = min(11.5 * L * px, hop != null ? hop * px * 0.6 : 1e9),
    X = C.x + (a.vx / v) * S,
    Y = C.y + (a.vy / v) * S,
    b = plan(X, Y),
    vb = hypot(b.vx, b.vy);
  act('push', cl((2 * S) / vb, 0.11, 0.17), {
    x0: C.x,
    y0: C.y,
    X,
    Y,
    pl: { x: C.x, y: C.y },
    ang: atan2(-b.vy, abs(b.vx)),
    then: () => {
      act('leap', b.T, { x0: X, y0: Y, x1: x, lid: l.id, lx: x - l.x0, apex: b.apex, after: then });
    },
  });
};
const leap = (l, x, then) => {
  C.dir = sign(x - C.x) || 1;
  act('turn', 0, { then: () => act('crouch', 0.5 + 0.05 * max(0, G.chonk), { aim: l.y < C.y - 40 ? -0.45 : 0.1, then: () => spring(l, x, then) }) });
};
/* playing with the pointer: spot it, stalk it low, wiggle, pounce, bat at it. The cat lets clicks through the whole time. */
let nextPlay = 35,
  buzz = 0;
const plays = () => (calm ? 0 : 1),
  preyH = () => (C.y - ptr.y) / px,
  inReach = () => {
    const l = led();
    return l && ptr.x > l.a - 20 && ptr.x < l.b + 20 && preyH() > -6 && preyH() < 115;
  },
  hunt = () => {
    if (!C.sup || !inReach()) return false;
    nextPlay = clock + R(30, 80) / max(0.3, plays());
    act('hunt', R(9, 14), { ph: 'spot', pt: 0, n: 0, prey: true, v: 0 });
    return true;
  },
  done = () => {
    const d = C.x < ptr.x ? -1 : 1;
    go(C.x + d * R(26, 46) * px, false, () => act('sit', R(3, 6)));
  };
const jump = () => {
  const l = led(),
    o = ledges.filter((k) => k.id != l?.id && inView(k) && abs(k.y - C.y) < 760);
  if (!o.length) return false;
  const k = o[(Math.random() * o.length) | 0],
    w = pad();
  leap(k, cl(C.x + R(-260, 260), k.i + w, max(k.i + w, k.j - w)));
  return true;
};
let nextAsk = 22,
  lastPet = -99;
C.wait0 = 0.8;
C.n = 0;
const asks = () => 1;
const plead = () => {
  const b = () => act('beg', R(11, 15)),
    near = performance.now() - ptr.t < 15000 && abs(ptr.x - C.x) < 700 && abs(ptr.x - C.x) > 40 * px;
  near ? go(ptr.x - sign(ptr.x - C.x) * 24 * px, false, b) : b();
  return true;
};
function decide() {
  if (abed) return act('nap', 1e9);
  if (calm) return act('sit', 1e9);
  if (plays() > 0 && clock > nextPlay && performance.now() - ptr.t < 2500 && Math.random() < 0.6 && hunt()) return;
  if (asks() > 0 && clock > nextAsk && C.sup) {
    nextAsk = clock + R(90, 190) / asks() + (clock - lastPet < 60 ? 70 : 0);
    return plead();
  }
  const l = led() || below(),
    r = Math.random() * (1 + pep);
  if (r < 0.2) act('sit', R(4, 10) / pep);
  else if (r < 0.28) act('nap', R(8, 16) / pep);
  else if (r < 0.42) act('stand', R(1.5, 4));
  else if (r < 0.8) go(R(l.i, l.j), false);
  else if (r < 1.05) scratch() || go(R(l.i, l.j), true);
  else if (r < 1.45) jump() || go(R(l.i, l.j), true);
  else if (r < 1.75 && ptr.t && performance.now() - ptr.t < 6000) go(ptr.x, true, () => act('sit', 3));
  else go(R(l.i, l.j), true);
}
const claw = () => {
  const w = C.wall,
    h = (C.top + R(-1.5, 1.5)) * px,
    e = document.createElement('div');
  e.className = 'mark';
  const W = 15,
    Hh = R(9, 12) * armL() * px;
  e.style.cssText = `left:${w.x - (w.d > 0 ? 1 : W - 1)}px;top:${C.y - h}px;opacity:.85`;
  e.innerHTML =
    `<svg width="${W}" height="${Hh}">` +
    [2, 5.5, 9, 12.5]
      .map((x) => {
        const a = R(0, 6),
          b = Hh - R(0, 8),
          d = R(-1.5, 1.5);
        return `<path d="M${x} ${a}q${d} ${(b - a) / 2} ${d * 0.4} ${b - a}" fill="none" stroke="#1d1712" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round"/><path d="M${x + 1.1} ${a + 1}q${d} ${(b - a) / 2} ${d * 0.4} ${b - a - 2}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".7"/>`;
      })
      .join('') +
    '</svg>';
  stage.append(e);
  requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add('go')));
  setTimeout(() => e.remove(), 14500);
};
const NAME = {
  walk: 'strolling',
  run: 'zooming about',
  scratch: 'sharpening its claws',
  nap: 'napping',
  beg: 'asking to be petted',
  hunt: 'stalking your pointer',
  bat: 'batting at your pointer',
  sit: 'sitting pretty',
  stand: 'having a think',
  turn: 'turning round',
  pet: 'purring',
  held: 'being carried',
  leap: 'jumping',
  push: 'jumping',
  crouch: 'about to pounce',
  fall: 'falling, gracefully',
  land: 'landing',
};
let told = '';
function live(dt) {
  world();
  follow(dt);
  C.t += dt;
  let sp = 0;
  const l = led();
  buzz *= exp(-dt * 1.4);
  if (
    buzz > 700 &&
    plays() > 0 &&
    clock > nextPlay &&
    /^(sit|stand|walk|pet)$/.test(C.act) &&
    pur < 0.1 &&
    abs(ptr.x - C.x) < 150 * px &&
    Math.random() < dt * 1.1 * plays()
  )
    hunt();
  // ride a moving window; fall if it has gone
  if (C.sup && !['leap', 'push', 'fall', 'held'].includes(C.act)) {
    if (!l) {
      const m = ledges.find((k) => k.id == C.sup.id);
      if (m && abs(m.x0 - C.sup.x0) + abs(m.y - C.sup.y) < 170 && C.x + m.x0 - C.sup.x0 > m.a && C.x + m.x0 - C.sup.x0 < m.b) C.x += m.x0 - C.sup.x0;
      else {
        C.sup = null;
        act('fall');
      }
    } else {
      const mx = l.x0 - C.sup.x0;
      C.x += mx;
      if (mx) C.to += mx;
      if (C.act == 'scratch' && C.wall) C.wall = { ...C.wall, x: C.wall.x + mx };
    }
    const n = C.sup && ledges.find((k) => k.id == C.sup.id);
    if (n) {
      C.sup = n;
      C.y = n.y;
    }
  }
  switch (C.act) {
    case 'walk':
    case 'run': {
      const top = C.act == 'run' ? 185 + 22 * pep : 47 * Math.sqrt(max(0.3, hipY() / 19)) * (1 - 0.12 * max(0, G.chonk)),
        d = C.to - C.x,
        want =
          min(top, max(10, (abs(d) / px) * (C.act == 'run' ? 2.7 : 2.2))) * S3(0.35, 1.15, -q.az * C.dir) +
          tv_() * (1 - S3(0.35, 1.15, -q.az * C.dir));
      C.dir = sign(d) || C.dir;
      C.v =
        (C.v || 0) +
        cl((want - (C.v || 0)) * (1 - exp(-dt * (want < C.v ? 8 : 5))), -520 * dt, (C.act == 'run' ? 210 : 85) * (1 - 0.2 * max(0, G.chonk)) * dt);
      sp = C.v;
      const st = sp * px * dt;
      if (abs(d) <= st + 1) {
        C.x = C.to;
        C.v = 0;
        const f = C.then;
        C.then = null;
        f ? f() : act('stand', R(0.6, 2.5));
      } else C.x += hx_() * st;
      break;
    }
    case 'turn':
      if ((-q.az * C.dir > 0.8 && abs(spin) < 1.6) || C.t > 3) {
        const f = C.then;
        C.then = null;
        f ? f() : act('stand', 1);
      }
      break;
    case 'crouch':
      if (C.t > C.dur) {
        const f = C.then;
        C.then = null;
        f?.();
      }
      break;
    case 'push': {
      const u = min(1, C.t / C.dur);
      C.x = mix(C.x0, C.X, u * u);
      C.y = mix(C.y0, C.Y, u * u);
      q.pit += cl((-cl(C.ang * 0.8, 0.1, 1.12) - q.pit) * (1 - exp(-dt * 22)), -8.5 * dt, 8.5 * dt);
      if (u == 1) {
        const f = C.then;
        C.then = null;
        f();
      }
      break;
    }
    case 'leap': {
      const u = min(1, C.t / C.dur),
        k = ledges.find((m) => m.id == C.lid);
      if (!k) {
        C.sup = null;
        C.vx = (C.x1 - C.x0) / C.dur;
        C.vy = 0;
        act('fall');
        break;
      }
      const y1 = k.y,
        x1 = k.x0 + C.lx,
        h = C.apex,
        a = C.y0 - h,
        b = y1 - h,
        s = Math.sqrt(max(a, 1)),
        e = Math.sqrt(max(b, 1)),
        m = s / (s + e),
        oy = C.y;
      C.x = mix(C.x0, x1, u);
      C.y = h + (u < m ? a * (1 - u / m) ** 2 : b * ((u - m) / (1 - m)) ** 2);
      {
        const vy = (C.y - oy) / max(dt, 0.004),
          vx = abs(C.x1 - C.x0) / C.dur,
          rem = C.dur - C.t;
        C.vy = vy;
        const want = -cl(atan2(-vy, max(vx, 70 * px)) * 0.8, -0.62, 0.62) * S3(0, 0.2, rem);
        q.pit += (want - q.pit) * (1 - exp(-dt * (rem < 0.16 ? 17 : 11)));
        goal = rem < 0.15 ? 'reach' : rem < 0.3 || u > m * 0.8 ? 'tuck' : 'air';
      }
      if (u == 1) {
        C.sup = k;
        C.y = k.y;
        C.hit = C.vy;
        thud(C.vy);
        act('land', 0.26, { then: C.after });
      }
      break;
    }
    case 'fall': {
      C.vy += GR() * dt;
      const y0 = C.y;
      C.y += C.vy * dt;
      C.x = cl(C.x + C.vx * dt, ledges[0].a + 20, ledges[0].b - 20);
      C.vx *= exp(-dt);
      const k =
        ledges.filter((m) => m.y >= y0 - 1 && m.y <= C.y && C.x > m.a && C.x < m.b).sort((a, b) => a.y - b.y)[0] || (C.y > ledges[0].y && ledges[0]);
      if (k) {
        C.hit = C.vy;
        thud(C.vy);
        C.sup = k;
        C.y = k.y;
        C.vx = C.vy = 0;
        act('land', cl(0.2 + C.hit / 5000, 0.2, 0.5), { then: null });
      }
      break;
    }
    case 'land':
      if (C.t > C.dur) {
        const f = C.then;
        C.then = null;
        f ? f() : act('stand', R(0.8, 2));
      }
      break;
    case 'scratch':
      if (C.dig) {
        claw(C.dig);
        C.dig = 0;
      }
      if (C.t > C.dur) act('stand', 1.2);
      break;
    case 'beg':
      if ((C.t > 0.9 && C.t - (C.hint || 0) > 3.6) || (C.t < 0.1 && (C.hint = 0))) {
        C.hint = C.t;
        const h = document.createElement('div');
        h.className = 'heart ask';
        h.textContent = '♡';
        h.style.cssText = `left:${C.x + 11 * px}px;top:${C.y - 43 * px}px;font-size:${Math.round(5.2 * px)}px`;
        stage.append(h);
        setTimeout(() => h.remove(), 2200);
      }
      if (C.t > C.dur) {
        nextAsk += 20;
        go(C.x + (Math.random() < 0.5 ? -1 : 1) * R(120, 320), false);
      }
      break;
    case 'hunt': {
      const gap_ = (ptr.x - C.x) / px,
        far = abs(gap_),
        h = preyH(),
        L = hipY() / 19;
      C.pt += dt;
      if (!inReach() || C.t > C.dur + 6) {
        done();
        break;
      }
      if (far > 5) C.dir = sign(gap_);
      const to = (p) => {
        C.ph = p;
        C.pt = 0;
      };
      if (C.ph == 'spot') {
        goal = 'stalk';
        if (C.pt > 0.7 && -q.az * C.dir > 0.8) to(far > 34 ? 'stalk' : 'set');
      } else if (C.ph == 'stalk') {
        const chase = C.n > 0 || far > 120,
          creep = !chase && sin(clock * 2.3 + C.n) < -0.35,
          want = chase ? min(150, 40 + far * 1.3) : creep ? 0 : 15 * mix(0.6, 1, L);
        goal = chase && (C.v || 0) > 45 ? 'move' : 'stalk';
        C.v = (C.v || 0) + cl((want * S3(0.1, 0.95, -q.az * C.dir) - (C.v || 0)) * (1 - exp(-dt * 6)), -400 * dt, 200 * dt);
        sp = C.v;
        C.x += hx_() * sp * px * dt;
        const l = led();
        if (l) C.x = cl(C.x, l.a + 6 * px, l.b - 6 * px);
        if ((far < 30 && -q.az * C.dir > 0.8) || C.x <= l?.a + 7 * px || C.x >= l?.b - 7 * px) to('set');
      } else {
        C.v = max(0, (C.v || 0) - 650 * dt);
        sp = C.v;
        const g = led();
        C.x = cl(C.x + hx_() * sp * px * dt, g.a + 6 * px, g.b - 6 * px);
        goal = C.v > 25 ? 'stalk' : 'crouch';
        if (C.pt > C.wait0 && C.v < 1) {
          C.wait0 = R(0.55, 1.1);
          const l = led(),
            x = cl(ptr.x - C.dir * 12 * px, l.a + 8 * px, l.b - 8 * px);
          if (h < 17 && far < 17) act('bat', R(1.6, 3));
          else spring(l, x, () => act('bat', R(1.5, 3)), cl(h - 17, 5, max(5, min(78, (C.y - view.t) / px - 46))));
        }
      }
      break;
    }
    case 'bat': {
      const z = ((ptr.x - C.x) * C.dir) / px,
        h = preyH();
      if (!inReach()) {
        done();
        break;
      }
      goal = h > 17 ? 'batup' : 'stalk';
      if (z < -7 && abs(spin) < 0.5) C.dir *= -1;
      if (C.t > 0.7 && (z > 25 || h > (46 * hipY()) / 19 + 6) && C.n < 3 && C.t < C.dur) {
        const n = C.n + 1;
        act('hunt', R(6, 9), { ph: h > 46 && z < 25 ? 'set' : 'stalk', pt: 0, n, prey: true, v: 0 });
      } else if (C.t > C.dur) done();
      break;
    }
    case 'pet':
      if (pur < 0.05) act('sit', 4);
      break;
    case 'held': {
      if (!grab) {
        act('fall');
        break;
      }
      const ox = C.ax,
        oy = C.ay,
        N = max(1, Math.ceil(dt / 0.008)),
        e = dt / N,
        w = C.t < 0.3 ? 9 : 15.5;
      C.lx = C.lx || 0;
      C.ly = C.ly || 0;
      for (let i = 0; i < N; i++) {
        C.lx += (w * w * (grab.px - C.ax) - 1.5 * w * C.lx) * e;
        C.ly += (w * w * (grab.py - C.ay) - 1.35 * w * C.ly) * e;
        C.ax += C.lx * e;
        C.ay += C.ly * e;
      }
      const vx = (C.ax - ox) / max(dt, 0.004),
        vy = (C.ay - oy) / max(dt, 0.004);
      C.gx = cl((vx - C.vx) / max(dt, 0.004) / px, -5200, 5200);
      C.gy = cl((vy - C.vy) / max(dt, 0.004) / px, -5200, 5200);
      C.vx = vx;
      C.vy = vy;
      if (abs(C.gx) > 2600 && C.fuss < 0.5 && C.t > 0.8) C.fuss = 0.8;
      break;
    }
    default:
      if (C.t > C.dur) decide();
  }
  // look at the pointer when it is near, otherwise glance about
  const hx = C.x + C.dir * 16 * px,
    hy = C.y - 28 * px,
    near = C.prey || (performance.now() - ptr.t < 5000 && hypot(ptr.x - hx, ptr.y - hy) < 620),
    dx = near ? (ptr.x - hx) / px : C.dir * 30 + 26 * sin(clock * 0.37),
    dy = near ? (hy - ptr.y) / px : 4 * sin(clock * 0.5),
    a = q.az,
    wx = cos(a) * dx + sin(a) * 70,
    wz = -sin(a) * dx + cos(a) * 70;
  look = [cl(atan2(wx, wz), -0.95, 0.95), cl(atan2(dy, 70), -0.4, 0.5)];
  if (C.act == 'beg') {
    const e = sin(clock * 0.9) * 0.05;
    look = [cl(atan2(sin(a), cos(a)), -0.9, 0.9) + e, 0.13];
  }
  if (C.act != told) onAct((told = C.act), NAME[C.act]);
  const N = max(1, Math.ceil(dt / 0.008)),
    e = dt / N,
    on = C.act == 'held';
  for (let i = 0; i < N; i++) {
    for (const p of sw) {
      const w = on ? p.w : p.w * 1.5,
        z = on ? p.z : 0.75;
      p.v +=
        (-w * w * sin(p.a) - 2 * z * w * p.v + (on ? ((C.gx * 0.42) / p.l) * cos(p.a) : 0) - (abs(p.a) > 0.55 ? (p.a - sign(p.a) * 0.55) * 90 : 0)) *
        e;
      p.v = cl(p.v, -16, 16);
      p.a = cl(p.a + p.v * e, -1.25, 1.25);
    }
    sv.v += (-sv.w * sv.w * sv.a - 2 * sv.z * sv.w * sv.v + (on ? -C.gy * 0.35 : 0)) * e;
    sv.a = cl(sv.a + sv.v * e, -3.2, 1.2);
  }
  if (C.set && C.t > 0.36) {
    C.set = false;
    jolt(16 * (1 + 0.4 * max(0, G.chonk)), -0.12);
  }
  clock += dt;
  pose(dt, sp);
  const W = WW * px,
    H = WH * px;
  aim();
  const an = nape();
  if (on) {
    C.x = C.ax - an[0] + W / 2 - shift();
    C.y = C.ay - an[1] + H - FOOT * px;
  }
  cv.style.transform = `translate(${(C.x - W / 2 + C.dir * ZC * -1 * 0 + shift()).toFixed(1)}px,${(C.y - H + FOOT * px).toFixed(1)}px) rotate(${sw[0].a.toFixed(4)}rad)`;
  cv.style.transformOrigin = `${an[0].toFixed(1)}px ${an[1].toFixed(1)}px`;
  const hw = (goal == 'rear' || goal == 'held' || /sit|beg/.test(goal) ? 30 : 46) * px,
    hh = (goal == 'rear' || goal == 'held' ? 52 : goal == 'nap' ? 24 : 36) * px;
  Object.assign(hit.style, { width: hw + 'px', height: hh + 'px', transform: `translate(${C.x - hw / 2}px,${C.y - hh}px)` });
}
const shift = () => ZC * px * abs(sin(q.az)) * sin(q.az) * -1; // canvas is centred on z=ZC, the cat's own origin is z=0

/* ---------- hands: stroke, pick up, right-click ---------- */
let grab = null;
const seen = (x, y) => {
  buzz += hypot(x - ptr.x, y - ptr.y);
  ptr.x = x;
  ptr.y = y;
  ptr.t = performance.now();
};
on('pointermove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  const at = here_(e);
  seen(at.x, at.y);
  if (grab && e.pointerType == 'mouse' && !e.buttons) hit.onpointerup();
  if (grab) {
    const dx = e.clientX - grab.x,
      dy = e.clientY - grab.y;
    grab.px = at.x;
    grab.py = at.y;
    if (!grab.on && hypot(dx, dy) > 7) {
      grab.on = true;
      const m = nape();
      C.sup = null;
      Object.assign(C, {
        ax: C.x - (WW * px) / 2 + shift() + m[0],
        ay: C.y - WH * px + FOOT * px + m[1],
        vx: 0,
        vy: 0,
        lx: 0,
        ly: 0,
        gx: 0,
        gy: 0,
        fuss: 1,
      });
      act('held');
      hit.classList.add('held');
    }
  }
});
hit.onpointerdown = (e) => {
  if (e.button) return;
  e.preventDefault();
  hit.setPointerCapture(e.pointerId);
  grab = { x: e.clientX, y: e.clientY, t: performance.now(), on: false };
};
const love = () => {
  pur = 2.4;
  lastPet = clock;
  if (['walk', 'run', 'stand', 'sit', 'nap', 'beg', 'turn'].includes(C.act)) act('pet');
  const h = document.createElement('div');
  h.className = 'heart';
  h.textContent = '♥';
  h.style.cssText = `left:${C.x + C.dir * 14 * px + R(-14, 14)}px;top:${C.y - 38 * px}px;font-size:${R(14, 22)}px`;
  stage.append(h);
  setTimeout(() => h.remove(), 1500);
};
hit.onpointercancel = hit.onpointerup = () => {
  if (grab?.on) {
    C.vx = cl(C.vx, -1100, 1100);
    C.vy = cl(C.vy, -1100, 600);
    act('fall');
    hit.classList.remove('held');
  } else if (grab) love();
  grab = null;
};
let rub = 0;
hit.onpointermove = (e) => {
  if (!grab && C.act != 'run') {
    rub += abs(e.movementX) + abs(e.movementY);
    if (rub > 160) {
      rub = 0;
      love();
    }
  }
};
const DO = {
  play: () => hunt(),
  beg: () => plead(),
  scratch: () => scratch(),
  jump: () => jump(),
  run: () => {
    const l = led() || below();
    go(C.x < (l.i + l.j) / 2 ? l.j : l.i, true);
  },
  nap: () => act('nap', 25),
  come: () => ptr.x >= 0 && go(ptr.x, true, () => act('sit', 4)),
};
/* ---------- loop: full rate when busy, slower at rest, stopped when nobody can see the cat ---------- */
let last = 0,
  acc = 0,
  slow = 17,
  frame = 0;
const loop = (t) => {
  frame = requestAnimationFrame(loop);
  const raw = t - last,
    busy_ = !['sit', 'stand', 'pet', 'nap'].includes(C.act) || abs(spin) > 0.12 || C.t < 1.8 || C.act == 'pet' || aw > 0.02 || C.prey || lidMove,
    cap = busy_ ? 15 : 32;
  if (raw < cap || document.hidden) return;
  last = t;
  const dt = min(0.05, raw / 1000 || 0.016);
  rawDt = min(0.15, raw / 1000 || 0);
  live(dt);
  if (C.y < view.t - 20 * px || C.y - 90 * px > view.b) return;
  draw();
  if (busy_ && raw < 400) {
    slow = slow * 0.93 + raw * 0.07;
    if (slow > 23 && thin > 0.4 && ++acc > 25) {
      acc = 0;
      thin *= 0.8;
      lod();
      slow = 17;
    }
  } else slow = 17;
};
on('resize', () => {
  const p = scale();
  if (abs(p - px) < 0.05) return;
  px = p;
  size();
  lod();
});
/** Moves a visitor can ask for. The cat first comes on screen if it is not. */
const ask = (what) => {
  abed = false;
  world();
  const l = led();
  if (!l || !inView(l)) enter();
  if (!C.sup || C.act == 'held') return false;
  if (what == 'come') go(view.w / 2, abs(C.x - view.w / 2) > 60 * px, () => act('beg', 9));
  else if (what == 'play') {
    // no pointer near (a finger, or the pointer is on a button): it hunts something that is not there
    ptr.x = C.x + (C.x < view.w / 2 ? 1 : -1) * 60 * px;
    ptr.y = C.y - 8 * px;
    mouse.x = -1;
    hunt();
  } else if (what == 'lift') {
    const x = C.x,
      y = C.y,
      m = nape();
    grab = { px: x, py: y - 40 * px, on: true };
    C.sup = null;
    Object.assign(C, { ax: x - (WW * px) / 2 + shift() + m[0], ay: y - WH * px + FOOT * px + m[1], vx: 0, vy: 0, lx: 0, ly: 0, gx: 0, gy: 0, fuss: 1 });
    act('held');
    const mine = grab;
    let n = 0;
    const swing = setInterval(() => {
      if (grab != mine) return clearInterval(swing);
      mine.px = x + Math.sin(++n / 9) * 12 * px;
      if (n > 110) {
        grab = null;
        act('fall');
      }
    }, 20);
  } else if (what == 'jump') jump() || leap(led(), cl(C.x + (C.x < view.w / 2 ? 1 : -1) * 70 * px, 20 * px, view.w - 20 * px));
  else if (what == 'nap') act('nap', 12);
  else if (what == 'beg') act('beg', 12);
  else DO[what]?.();
  return true;
};
world();
{
  const l = ledges.filter((k) => k.wide && k.id != 'end' && k.y > view.t).sort((a, b) => a.y - b.y)[0] || ledges[0];
  Object.assign(C, { x: view.w * 0.5, y: l.y, sup: l, dir: 1 });
  act('sit', calm ? 1e9 : 3);
}
for (let i = 0; i < 40; i++) live(1 / 60);
draw();
frame = requestAnimationFrame(loop);
return {
  ask,
  load,
  random: () => load('cat-' + ((1 + Math.random() * 999999) | 0)),
  set: (o) => {
    G = { ...G, ...o };
    show();
  },
  look: () => G,
  bed: (v) => {
    abed = v;
    if (C.sup) act(v ? 'nap' : 'stand', v ? 1e9 : 1);
  },
  coats: Object.fromEntries(Object.entries(DYE).map(([k, v]) => [k, v.sw])),
  eyes: EYESW,
  state: () => ({ act: C.act, x: C.x, y: C.y, px, ledge: C.sup?.id, view }),
  stop: () => {
    cancelAnimationFrame(frame);
    gone.abort();
    gl.dispose();
  },
};
}
