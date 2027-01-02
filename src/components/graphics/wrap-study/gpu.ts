import { textureWidth, textureHeight, wrapUniforms, type WrapRenderer } from "./surface";

const wrapShader = /* wgsl */ `
struct Settings { size: vec2f, rotation: f32, curvature: f32 }
@group(0) @binding(0) var<uniform> settings: Settings;
@group(0) @binding(1) var printTexture: texture_2d<f32>;
@group(0) @binding(2) var printSampler: sampler;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
  let p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[i],0,1);
}
fn ellipse(p:vec2f, center:vec2f, radius:vec2f)->f32{
  return (length((p-center)/radius)-1.)*min(radius.x,radius.y);
}
@fragment fn fs(@builtin(position) pixel:vec4f)->@location(0) vec4f{
  let uv=pixel.xy/settings.size;
  let aspect=settings.size.x/settings.size.y;
  let p=(uv-.5)*vec2f(aspect,1.);
  let radius=min(.195,aspect*.33);
  let top=-.29;
  let bottom=.29;
  let edge=max(fwidth(p.x),fwidth(p.y));
  let bodyD=max(abs(p.x)-radius,max(top-p.y,p.y-bottom));
  let bottomD=ellipse(p,vec2f(0,bottom),vec2f(radius,.036));
  let topD=ellipse(p,vec2f(0,top),vec2f(radius,.048));
  let silhouetteD=min(bodyD,min(bottomD,topD));
  let coverage=1.-smoothstep(-edge,edge,silhouetteD);
  let bg=vec3f(.065,.083,.103)+vec3f(.055,.072,.085)*exp(-3.*dot(p,p));
  let shadow=.48*exp(-24.*length((p-vec2f(.05,.32))*vec2f(.75,2.)));
  let nx=clamp(p.x/radius,-1.,1.);
  let theta=asin(nx);
  let u=fract(.5+mix(nx*.25,theta/6.283185,settings.curvature)+settings.rotation/6.283185);
  let v=clamp((p.y-top)/(bottom-top),0.,1.);
  let normal=vec3f(nx,0.,sqrt(max(0.,1.-nx*nx)));
  let light=normalize(vec3f(-.65,-.45,1.));
  let shading=.43+.57*max(dot(normal,light),0.);
  let reflection=.15*exp(-34.*pow(abs(nx+.37),2.));
  let edgeReflection=.19*pow(abs(nx),7.);
  let textureColor=textureSample(printTexture,printSampler,vec2f(u,v)).rgb;
  let printMask=smoothstep(.08,.095,v)*(1.-smoothstep(.905,.92,v));
  let shell=vec3f(.58,.65,.69);
  var side=mix(shell,textureColor,printMask)*shading+vec3f(reflection+edgeReflection);
  if(topD<0.){
    let inner=ellipse(p,vec2f(0,top-.003),vec2f(radius*.88,.033));
    side=mix(vec3f(.58,.65,.69),vec3f(.095,.13,.15),1.-smoothstep(-edge,edge,inner));
    side+=vec3f(.09)*exp(-80.*pow(abs(nx+.42),2.));
  }
  if(p.y>bottom){side=shell*shading*.76+vec3f(reflection);}
  return vec4f(mix(bg*(1.-shadow),clamp(side,vec3f(0),vec3f(1)),coverage),1.);
}
`;

export async function createWrapGpu(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
  signal: AbortSignal,
  onLost: () => void,
): Promise<WrapRenderer | undefined> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" });
  if (!adapter || signal.aborted) return;
  const device = await adapter.requestDevice();
  let context: GPUCanvasContext | null = null,
    texture: GPUTexture | undefined,
    uniform: GPUBuffer | undefined;
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    texture?.destroy();
    uniform?.destroy();
    context?.unconfigure();
    device.destroy();
  }
  try {
    if (signal.aborted) {
      dispose();
      return;
    }
    context = canvas.getContext("webgpu");
    if (!context) throw Error("WebGPU canvas unavailable");
    const surface = context,
      format = navigator.gpu.getPreferredCanvasFormat();
    surface.configure({ device, format, alphaMode: "opaque" });
    device.pushErrorScope("validation");
    const program = device.createShaderModule({ code: wrapShader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: program, entryPoint: "vs" },
      fragment: { module: program, entryPoint: "fs", targets: [{ format }] },
    });
    uniform = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    texture = device.createTexture({
      size: [textureWidth, textureHeight],
      format: "rgba8unorm",
      usage:
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const tex = texture,
      buffer = uniform;
    const sampler = device.createSampler({
      magFilter: "linear",
      minFilter: "linear",
      addressModeU: "repeat",
      addressModeV: "clamp-to-edge",
    });
    const binding = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: tex.createView() },
        { binding: 2, resource: sampler },
      ],
    });
    const upload = (image: HTMLCanvasElement) => {
      if (!disposed)
        device.queue.copyExternalImageToTexture({ source: image }, { texture: tex }, [
          textureWidth,
          textureHeight,
        ]);
    };
    upload(source);
    const validation = await device.popErrorScope();
    if (validation) throw Error(validation.message);
    if (signal.aborted) {
      dispose();
      return;
    }
    void device.lost.then(() => {
      if (!disposed) onLost();
    });
    device.onuncapturederror = () => {
      if (!disposed) onLost();
    };
    return {
      dispose,
      updateTexture: upload,
      draw(state) {
        if (disposed) return;
        device.queue.writeBuffer(buffer, 0, wrapUniforms(canvas.width, canvas.height, state));
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: surface.getCurrentTexture().createView(),
              clearValue: [0, 0, 0, 1],
              loadOp: "clear",
              storeOp: "store",
            },
          ],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, binding);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
