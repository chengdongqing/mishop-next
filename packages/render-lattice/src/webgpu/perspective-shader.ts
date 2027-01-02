/** Inverse homography: one output pixel maps to the original texture. */
export const perspectiveShader = /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var<uniform> u: array<vec4f, 5>;
@fragment fn fragmentMain(@builtin(position) fragment: vec4f) -> @location(0) vec4f {
  let dst = fragment.xy/u[1].z+u[0].zw;
  let point = vec3f(dst,1.0);
  let divisor = dot(u[4].xyz,point);
  if(abs(divisor)<0.000001) { discard; }
  var src = vec2f(dot(u[2].xyz,point),dot(u[3].xyz,point))/divisor;
  let localSize = u[1].xy;
  if(src.x<0.0||src.x>=localSize.x) { discard; }
  let x=src.x/localSize.x;
  let bow=4.0*x*(1.0-x);
  let top=u[2].w;
  let bottom=u[3].w;
  src.y=(src.y-localSize.y*top*bow)/(1.0+(bottom-top)*bow);
  if(src.y<0.0||src.y>=localSize.y) { discard; }
  let angle = u[1].w;
  if(angle > 0.00001) {
    let normalized = 2.0*src.x/localSize.x-1.0;
    src.x = (1.0+asin(clamp(normalized*sin(angle),-1.0,1.0))/angle)*0.5*localSize.x;
  }
  let c = textureSampleLevel(tex,linearSampler,src/localSize,0.0);
  return vec4f(c.rgb*c.a,c.a);
}`;
