/** Same authored heightfield and lighting formulas as the software path. */
export const materialShader = /* wgsl */ `
@group(0) @binding(0) var mask: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var<uniform> u: array<vec4f, 6>;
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
  let foil = finish == 1 || finish == 2;
  let laser = finish == 3;
  let raised = finish == 4;
  let direction = select(-1.0, 1.0, raised || foil);
  let n = grain(floor((p-origin) / max(1.0, fontSize*0.018)));
  let d = pixel * max(0.65, radius * (0.22 + roughness * 0.6));
  let gx = heightAt(uv + vec2f(d.x,0.0),d)-heightAt(uv-vec2f(d.x,0.0),d);
  let gy = heightAt(uv + vec2f(0.0,d.y),d)-heightAt(uv-vec2f(0.0,d.y),d);
  let normal = normalize(vec3f(-vec2f(gx,gy)*direction*depth*5.0, 1.0));
  let lambert = dot(normal, light);
  let edge = clamp((lambert-light.z)*power*1.6, -0.8, 0.8);
  var col = baseColor;
  if (foil) {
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
  let outAlpha = clamp(a+lip+shadow,0.0,1.0)*opacity;
  let outColor = (col*a + vec3f(1.0,0.93,0.79)*lip + baseColor*0.2*shadow) / max(a+lip+shadow,0.0001);
  return vec4f(clamp(outColor,vec3f(0.0),vec3f(1.0))*outAlpha,outAlpha);
}`;
