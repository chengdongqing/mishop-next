import { pbrWgsl } from "material-lattice";
/** Same authored heightfield and lighting formulas as the software path. */
export const materialShader = /* wgsl */ `
@group(0) @binding(0) var mask: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var<uniform> u: array<vec4f, 11>;
@group(0) @binding(3) var atlas: texture_2d<f32>;
fn sampleMap(slot:i32,uv:vec2f)->vec3f {
  let dimensions=vec2f(textureDimensions(atlas));
  let tile=dimensions.x/4.0;
  let ij=vec2f(f32(slot%4),f32(slot/4));
  return textureSampleLevel(atlas,linearSampler,(ij*tile+vec2f(0.5)+fract(uv)*(tile-1.0))/dimensions,0.0).rgb;
}
fn coverage(p: vec2f) -> f32 {
  return textureSampleLevel(mask, linearSampler, clamp(p, vec2f(0.0), vec2f(1.0)), 0.0).a;
}
fn heightAt(p: vec2f, d: vec2f) -> f32 {
  return (coverage(p)*4.0 + coverage(p+d) + coverage(p-d)
    + coverage(p+vec2f(d.x,-d.y)) + coverage(p+vec2f(-d.x,d.y))) / 8.0;
}
fn grain(p: vec2f) -> f32 {
  let cell = p - floor(p / 251.0) * 251.0;
  return fract(sin(dot(cell, vec2f(12.9898,78.233))) * 437.58545);
}
${pbrWgsl}
@fragment fn fragmentMain(@builtin(position) fragment: vec4f) -> @location(0) vec4f {
  let resolution = u[0].xy;
  let origin = u[0].zw;
  let baseColor = u[1].xyz;
  let power = u[1].w;
  let strokeColor = u[2].xyz;
  let opacity = u[2].w;
  let light = u[3].xyz;
  let depth = u[3].w;
  let roughness = u[4].x;
  let textureAmount = u[4].y;
  let radius = u[4].z;
  let fontSize = u[4].w;
  let finish = i32(u[5].x);
  let pixel = 1.0 / resolution;
  let p = fragment.xy;
  let uv = p * pixel;
  let glyph = textureSampleLevel(mask, linearSampler, uv, 0.0);
  var a = glyph.a;
  let procedural = finish >= 5;
  let foil = finish == 1 || finish == 2 || procedural;
  let laser = finish == 3;
  let raised = finish == 4;
  let direction = select(select(-1.0, 1.0, raised || foil), u[5].y, finish == 8);
  let n = grain(floor((p-origin) / max(1.0, fontSize*0.018)));
  let d = pixel * max(0.65, radius * (0.22 + roughness * 0.6));
  let gx = heightAt(uv + vec2f(d.x,0.0),d)-heightAt(uv-vec2f(d.x,0.0),d);
  let gy = heightAt(uv + vec2f(0.0,d.y),d)-heightAt(uv-vec2f(0.0,d.y),d);
  var normal = normalize(vec3f(-vec2f(gx,gy)*direction*depth*5.0, 1.0));
  let pbr = finish == 8 && u[9].w > 0.5;
  let local = (p-origin)/max(fontSize,1.0);
  let angle=u[9].z*0.017453292519943295;
  let uvMap=vec2f(local.x*cos(angle)+local.y*sin(angle),-local.x*sin(angle)+local.y*cos(angle))*u[9].y/100.0;
  let pattern=i32(u[9].x);
  let grainValue=pbrPattern(pattern,local,u[9].y,u[9].z);
  if(pbr && pattern!=0){
    let delta=1.0/max(fontSize,1.0);
    let sx=pbrPattern(pattern,local+vec2f(delta,0.0),u[9].y,u[9].z)-pbrPattern(pattern,local-vec2f(delta,0.0),u[9].y,u[9].z);
    let sy=pbrPattern(pattern,local+vec2f(0.0,delta),u[9].y,u[9].z)-pbrPattern(pattern,local-vec2f(0.0,delta),u[9].y,u[9].z);
    normal=normalize(normal+vec3f(-sx,-sy,0.0)*u[10].y/100.0*textureAmount*1.8);
  }
  if(pbr && u[10].z>0.5){
    let normalMap=sampleMap(1,uvMap)*2.0-1.0;
    let delta=4.0/f32(textureDimensions(atlas).x);
    let dx=sampleMap(2,uvMap+vec2f(delta,0.0)).r-sampleMap(2,uvMap-vec2f(delta,0.0)).r;
    let dy=sampleMap(2,uvMap+vec2f(0.0,delta)).r-sampleMap(2,uvMap-vec2f(0.0,delta)).r;
    normal=normalize(normal+vec3f(normalMap.xy*u[10].x/100.0-vec2f(dx,dy)*u[10].y/40.0,0.0));
  }
  let lambert = dot(normal, light);
  let edge = clamp((lambert-light.z)*power*1.6, -0.8, 0.8);
  var col = baseColor;
  if (pbr) {
    let maps=u[10].z>0.5;
    let base=baseColor*select(vec3f(1.0),sampleMap(0,uvMap),maps)*(1.0+(grainValue-0.5)*textureAmount*1.15);
    var effects=u[7];effects.x=100.0*(1.0-(1.0-effects.x/100.0)*select(1.0,sampleMap(5,uvMap).r,maps));
    var emitted=u[8];emitted=vec4f(emitted.xyz*select(vec3f(1.0),sampleMap(6,uvMap),maps),emitted.w);
    col=pbrShade(base,normal,light,vec3f(0.0,0.0,1.0),u[5].z*select(1.0,sampleMap(4,uvMap).r,maps),roughness*select(1.0,sampleMap(3,uvMap).r,maps),u[6],effects,emitted,power);
    let phase=dot(local,vec2f(0.52,0.23))+dot(light.xy,vec2f(0.64,-0.31));
    let spectrum=0.64+0.22*cos(6.283185*(phase+vec3f(0.0,0.333333,0.666667)));
    col=mix(col,spectrum,u[5].w*power*0.6);
  } else if (procedural) {
    let local = (p-origin) / max(fontSize,1.0);
    let band = dot(local, vec2f(0.72,0.34)) - dot(light.xy,vec2f(0.73,0.41));
    let broad = exp(-4.3*band*band);
    let glint = exp(-mix(65.0,18.0,roughness)*pow(abs(band-0.22),2.0));
    let second = exp(-28.0*pow(abs(band+0.55),2.0));
    let line = fract(sin(floor((p.y-origin.y)/max(1.0,fontSize/180.0))*12.9898)*437.58545);
    let brush = (line-0.5)*0.15*textureAmount;
    let titanium = finish == 6;
    col = baseColor*(select(0.70,0.67,titanium)+select(0.38,0.50,titanium)*broad+0.18*second+brush)
      + select(vec3f(0.90,0.94,1.0),vec3f(0.78,0.86,0.99),titanium)*(select(0.22,0.10,titanium)*broad+0.12*glint);
    if (finish == 8) {
      col = mix(baseColor, col, u[5].z);
    }
    if (finish == 7 || finish == 8) {
      let phase = dot(local,vec2f(0.52,0.23))+dot(light.xy,vec2f(0.64,-0.31));
      let spectrum = 0.64+0.22*cos(6.283185*(phase+vec3f(0.0,0.333333,0.666667)));
      let diffraction = pow(0.5+0.5*cos(6.283185*(phase*2.7+brush*0.14)),7.0);
      let rainbow = mix(baseColor*0.68,spectrum,0.66)*(0.69+0.36*broad+brush)
        + vec3f(0.84,0.91,1.0)*(0.19*glint+0.10*diffraction+0.10*broad);
      col = select(rainbow, mix(col, rainbow, u[5].w), finish == 8);
    }
    col = clamp(mix(baseColor,col,power)*(1.0+edge*0.7),vec3f(0.0),vec3f(1.0));
  } else if (foil) {
    let halfVector = normalize(light+vec3f(0.0,0.0,1.0));
    let highlight = pow(max(0.0,dot(normal, halfVector)), mix(36.0,5.0,roughness));
    let axis = normalize(light.xy + vec2f(0.00001,0.0));
    let t = dot((p-origin)/max(fontSize,1.0), axis) + light.z*0.55;
    let bands = pow(0.5+0.5*cos(t*10.0 + edge*0.6), mix(4.0,1.0,roughness));
    col = mix(col, col*mix(0.62,1.0,0.45+0.55*bands), power);
    col = mix(col, vec3f(1.0,0.98,0.94), clamp(power*(bands*0.56 + highlight*0.42)*(1.0-roughness*0.65),0.0,0.88));
    col *= 1.0 + edge*0.7;
  } else if (laser) {
    col *= 0.78 + 0.23*n + edge*0.48;
  } else {
    col = mix(col, vec3f(1.0,0.91,0.76), max(0.0,edge)*0.56);
    col *= 1.0 + min(0.0,edge)*0.85;
  }
  col *= 1.0 + (n-0.5)*textureAmount*select(0.23,0.65,laser);
  col = mix(strokeColor * (1.0+edge*0.4),col,glyph.r);
  let relief = radius * clamp(length(light.xy)*1.414,0.0,1.414);
  let shift = pixel * light.xy * relief * direction;
  let displaced = heightAt(uv-shift,d);
  let lip = displaced * (1.0-a) * power * depth * select(0.64,0.45,foil);
  let shadow = select(0.0,heightAt(uv+shift*1.4,d)*(1.0-a)*power*depth*0.55,raised || laser);
  if (laser) { a *= 1.0-textureAmount*0.22*n; }
  let surfaceAlpha=select(1.0,u[6].z/100.0*(1.0-u[6].w/100.0*(1.0-pbrFresnel(max(0.0,normal.z),vec3f(pbrF0(u[6].y))).x)),pbr);
  let outAlpha = clamp(a+lip+shadow,0.0,1.0)*opacity*surfaceAlpha*select(1.0,sampleMap(7,uvMap).r,pbr&&u[10].z>0.5);
  let outColor = (col*a + vec3f(1.0,0.93,0.79)*lip + baseColor*0.2*shadow) / max(a+lip+shadow,0.0001);
  return vec4f(clamp(outColor,vec3f(0.0),vec3f(1.0))*outAlpha,outAlpha);
}`;
