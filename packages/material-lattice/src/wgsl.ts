/** WGSL equivalent of optics.ts; reusable inside either a 2D or 3D renderer. */
export const pbrWgsl = /* wgsl */ `
fn pbrF0(ior:f32)->f32 { return pow((ior-1.0)/(ior+1.0),2.0); }
fn pbrFresnel(cosine:f32,f0:vec3f)->vec3f {
  return f0+(vec3f(1.0)-f0)*pow(1.0-clamp(cosine,0.0,1.0),5.0);
}
fn pbrPattern(kind:i32,x:vec2f,scale:f32,angle:f32)->f32 {
  let a=angle*0.017453292519943295;
  let u=(x.x*cos(a)+x.y*sin(a))*scale/100.0;
  let v=(-x.x*sin(a)+x.y*cos(a))*scale/100.0;
  let wave=sin(u*13.0+sin(v*5.0)*2.0);
  let fine=sin(u*78.0+v*49.0)*sin(v*89.0-u*53.0);
  var value=0.5;
  switch(kind) {
    case 1: {value=0.54+wave*0.22+fine*0.18+sin(u*39.0-v*27.0)*0.08;}
    case 2: {value=0.54+0.37*sin(u*2.0+v*29.0+2.5*sin(u*4.0))+0.07*fine;}
    case 3: {value=0.65+fine*0.23;}
    case 4: {value=0.55+0.28*sin(u*58.0+sin(v*23.0))*cos(v*61.0)+fine*0.12;}
    case 5: {value=0.55+0.35*sin(u*88.0)*sin(v*88.0);}
    default: {}
  }
  return clamp(value,0.0,1.0);
}
fn pbrLinear(c:vec3f)->vec3f {return select(pow((c+0.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(0.04045));}
fn pbrSrgb(c:vec3f)->vec3f {let v=max(c,vec3f(0.0));return select(1.055*pow(v,vec3f(1.0/2.4))-0.055,v*12.92,v<=vec3f(0.0031308));}
fn pbrShade(baseSrgb:vec3f,n:vec3f,l:vec3f,v:vec3f,metal:f32,rough:f32,optics:vec4f,effects:vec4f,emission:vec4f,power:f32)->vec3f {
  let base=pbrLinear(clamp(baseSrgb,vec3f(0.0),vec3f(1.0)));
  let h=normalize(l+v);
  let nl=max(0.0,dot(n,l));let nv=max(0.001,dot(n,v));let nh=max(0.0,dot(n,h));let vh=max(0.0,dot(v,h));
  let m=clamp(metal,0.0,1.0);let r=max(0.045,clamp(rough,0.0,1.0));let a=r*r;let a2=a*a;
  let anis=emission.w/100.0;let ax=max(0.001,a*(1.0+anis*0.65));let ay=max(0.001,a*(1.0-anis*0.65));
  let distribution=select(a2/(3.14159265*pow(nh*nh*(a2-1.0)+1.0,2.0)+0.00001),1.0/(3.14159265*ax*ay*pow(h.x*h.x/(ax*ax)+h.y*h.y/(ay*ay)+nh*nh,2.0)+0.00001),anis>0.0);
  let k=pow(r+1.0,2.0)/8.0;
  let geometry=(nl/(nl*(1.0-k)+k))*(nv/(nv*(1.0-k)+k));
  let reflection=pbrF0(optics.y)*optics.x/50.0;
  let f=pbrFresnel(vh,mix(vec3f(clamp(reflection,0.0,1.0)),base,m));
  let spec=distribution*geometry*f/max(0.001,4.0*nl*nv);
  let ao=1.0-effects.x/100.0*0.65;
  let trans=optics.w/100.0;let sss=effects.w/100.0;
  let diffuse=(vec3f(1.0)-f)*(1.0-m)*base*(1.0-trans)*(nl+sss*(1.0-nl)*0.45);
  let coat=effects.z/100.0*pbrFresnel(vh,vec3f(0.04)).x*pow(nh,max(8.0,80.0*(1.0-r)));
  return clamp(pbrSrgb(base*0.38*ao*(1.0-trans*0.65)+power*(diffuse+spec*nl+vec3f(coat))+pbrLinear(emission.xyz)*effects.y/100.0),vec3f(0.0),vec3f(1.0));
}
`;
