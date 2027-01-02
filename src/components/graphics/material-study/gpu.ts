import { materialUniforms, type MaterialRenderer } from "./surface";

const shader = /* wgsl */ `
struct Settings {
  size: vec2f,
  light: vec2f,
  color: vec3f,
  mode: f32,
}
@group(0) @binding(0) var<uniform> settings: Settings;

@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let vertices = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(vertices[i],0,1);
}
fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p,vec2f(127.1,311.7)))*43758.5453);
}
fn roundedBox(p: vec2f, extent: vec2f, r: f32) -> f32 {
  let q = abs(p)-extent+vec2f(r);
  return length(max(q,vec2f(0)))+min(max(q.x,q.y),0.)-r;
}
@fragment fn fs(@builtin(position) pix: vec4f) -> @location(0) vec4f {
  let uv=pix.xy/settings.size;
  let aspect=settings.size.x/settings.size.y;
  let p=(uv-.5)*vec2f(aspect,1.);
  let extent=vec2f(min(aspect*.40,.58),.335);
  let radius=min(.09,extent.x*.3);
  let d=roundedBox(p,extent,radius);
  let antialias=max(fwidth(d),.0007);
  let coverage=1.-smoothstep(-antialias,antialias,d);
  let background=vec3f(.045,.058,.079)+vec3f(.037,.052,.073)*
    exp(-3.2*dot(p,p));
  let shadow=exp(-32.*max(d+.035,0.))*.54;
  let under=background*(1.-shadow);
  let local=p/extent;
  let tex=local*.5+.5;
  let grainLine=hash(vec2f(floor(tex.y*900.),12.));
  let grain=hash(floor(tex*vec2f(100.,730.)));
  let fine=hash(floor(pix.xy));
  // Elongated tiny variations suggest machining marks without bitmap assets.
  let brushing=(grainLine-.5)*.09+(grain-.5)*.055+(fine-.5)*.024;
  let angle=vec2f(.72,.34);
  let band=dot(local,angle)-dot(settings.light,vec2f(.73,.41));
  let broad=exp(-4.3*pow(abs(band),2.));
  let glint=exp(-65.*pow(abs(band-.22),2.));
  let second=exp(-28.*pow(abs(band+.55),2.));
  let lit=normalize(vec3f(settings.light.x,settings.light.y,.85));
  let bevel=1.-smoothstep(.005,.028,-d);
  let edgeDirection=normalize(vec3f(local,.6));
  let rim=max(dot(edgeDirection,lit),0.);
  var color=settings.color*(.70+.38*broad+.18*second+brushing);
  color+=vec3f(.90,.94,1.)*(.22*broad+.12*glint);
  if(settings.mode>.5 && settings.mode<1.5){
    color=settings.color*(.67+.50*broad+.17*second+brushing);
    color+=vec3f(.78,.86,.99)*(.10*broad+.13*glint);
  }
  if(settings.mode>1.5){
    // Thin-film style interference: wavelength bands shift with the light angle.
    let phase=dot(local,vec2f(.52,.23))+dot(settings.light,vec2f(.64,-.31));
    let spectrum=.64+.22*cos(6.283185*(phase+vec3f(0.,.333333,.666667)));
    let diffraction=pow(.5+.5*cos(6.283185*(phase*2.7+.14*grain)),7.);
    color=mix(settings.color*.68,spectrum,.66)*(.69+.36*broad+brushing);
    color+=vec3f(.84,.91,1.)*(.19*glint+.10*diffraction+.10*broad);
  }
  let rimColor=mix(settings.color*.43,vec3f(.94,.97,1.),.12+.64*rim);
  color=mix(color,rimColor,bevel*.83);
  let outline=exp(-190.*abs(d+.008));
  color+=vec3f(.68,.76,.87)*outline*.12;
  return vec4f(mix(under,clamp(color,vec3f(0),vec3f(1)),coverage),1.);
}
`;

export async function createMaterialGpu(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  onLost: () => void,
): Promise<MaterialRenderer | undefined> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" });
  if (!adapter || signal.aborted) return;
  const device = await adapter.requestDevice();
  let context: GPUCanvasContext | null = null;
  let uniform: GPUBuffer | undefined;
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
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
    if (!context) throw Error("Material WebGPU canvas unavailable");
    const surface = context;
    const format = navigator.gpu.getPreferredCanvasFormat();
    surface.configure({ device, format, alphaMode: "opaque" });
    device.pushErrorScope("validation");
    const program = device.createShaderModule({ code: shader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: program, entryPoint: "vs" },
      fragment: { module: program, entryPoint: "fs", targets: [{ format }] },
    });
    uniform = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const buffer = uniform;
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer } }],
    });
    if (await device.popErrorScope()) throw Error("Invalid material pipeline");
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
      draw(finish, light) {
        if (disposed) return;
        device.queue.writeBuffer(
          buffer,
          0,
          materialUniforms(canvas.width, canvas.height, light, finish),
        );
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
        pass.setBindGroup(0, group);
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
