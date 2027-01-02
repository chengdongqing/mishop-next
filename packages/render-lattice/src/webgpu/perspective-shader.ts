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
  let src = vec2f(dot(u[2].xyz,point),dot(u[3].xyz,point))/divisor;
  let localSize = u[1].xy;
  if(any(src<vec2f(0.0))||any(src>=localSize)) { discard; }
  let c = textureSampleLevel(tex,linearSampler,src/localSize,0.0);
  return vec4f(c.rgb*c.a,c.a);
}`;
