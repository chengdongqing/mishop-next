import { camera, outline, type Part, type Pose } from "./scene";

const shader = /* wgsl */ `
struct Camera { rotation: vec4f, size: vec2f, bottom: vec2f, top: vec4f }
@group(0) @binding(0) var<uniform> cam: Camera;
struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) color: vec4f,
  @location(2) world: vec3f,
  @location(3) local: vec2f
}
fn rotate(p:vec3f)->vec3f{
  let r=cam.rotation;
  let y=p.x*r.y+p.y*r.x;
  return vec3f(p.x*r.x-p.y*r.y,y*r.z-p.z*r.w,y*r.w+p.z*r.z);
}
@vertex fn vs(@location(0) pos:vec4f,@location(1) n:vec3f,@location(2) color:vec4f,@location(3) uv:vec2f)->Vertex{
  let lifts=array<f32,5>(cam.bottom.x,cam.bottom.y,cam.top.x,cam.top.y,cam.top.z);
  let p=rotate(vec3f(pos.xy,pos.z-.34+lifts[u32(pos.w)]));
  let w=1.-p.z/16.;
  var out:Vertex;
  out.position=vec4f(p.xy*vec2f(2.,-2.)*cam.size,.5-p.z*.085,w);
  out.normal=rotate(n);
  out.color=color;
  out.world=p;
  out.local=uv;
  return out;
}
@fragment fn fs(v:Vertex)->@location(0) vec4f{
  let n=normalize(v.normal);
  let eye=normalize(vec3f(0.,0.,16.)-v.world);
  let reflection=reflect(-eye,n);
  let rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
  let key=max(dot(n,normalize(vec3f(-.4,-.55,1.))),0.);
  let stripe=reflection.x+.24*reflection.y+.17*v.world.x+.08*v.world.y;
  let box=exp(-12.*pow(abs(stripe+.36),2.));
  let trim=exp(-580.*pow(abs(stripe-.27),2.));
  let metal=v.color.w;
  let grain=fract(sin(dot(floor(v.position.xy),vec2f(12.98,78.23)))*43758.54)-.5;
  var c=v.color.rgb*(.56+.39*key+.11*reflection.y+.14*box+.024*grain);
  c+=vec3f(.86,.93,1.)*(.35*rim+.05*box);
  if(metal>.5){c+=vec3f(.86,.95,1.)*(.16*box+.15*trim+.25*rim);}
  if(metal>1.5){c=v.color.rgb*(.77+.28*key)+vec3f(.7,.83,1.)*(.10*box+.055*trim+.28*rim);}
  if(metal>2.5){
    let d=length(v.local);
    let ring=exp(-220.*pow(abs(d-.75),2.));
    let shine=exp(-7.*dot(v.local+vec2f(.38,.44),v.local+vec2f(.38,.44)));
    c=vec3f(.018,.035,.075)+vec3f(.13,.18,.34)*ring+vec3f(.21,.37,.63)*shine+
      vec3f(.09,.05,.20)*smoothstep(.3,.92,d)+vec3f(.11,.14,.21)*box;
  }
  return vec4f(c,1.);
}`;

function mesh(parts: Part[]) {
  const data: number[] = [];
  for (const part of parts) {
    const { x, y, w, h, z, thickness: t, layer, color, finish } = part;
    const rgb = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
    const bevel = Math.min(t * 0.34, 0.024, part.r * 0.45);
    const ring = outline(part, w > 0.6 ? 16 : 5);
    function point(a: number, b: number, height: number, nx: number, ny: number, nz: number) {
      data.push(
        a,
        b,
        height,
        layer,
        nx,
        ny,
        nz,
        ...rgb,
        finish,
        (2 * (a - x)) / w,
        (2 * (b - y)) / h,
      );
    }
    ring.forEach(([a, b], i) => {
      const [c, d] = ring[(i + 1) % ring.length];
      const length = Math.hypot(c - a, d - b);
      if (length < 1e-7) return;
      const nx = (d - b) / length,
        ny = (a - c) / length;
      // Parallel shoulder and top contours keep the chamfer continuous at corners.
      const inset = (v: number, center: number, span: number) =>
        v - Math.max(-1, Math.min(1, (v - center) / (span / 2))) * bevel;
      const ax = inset(a, x, w),
        ay = inset(b, y, h),
        bx = inset(c, x, w),
        by = inset(d, y, h);
      const top = z + t,
        ledge = top - bevel;
      point(x, y, top, 0, 0, 1);
      point(ax, ay, top, 0, 0, 1);
      point(bx, by, top, 0, 0, 1);
      for (const k of [0, 1]) {
        const low = k ? ledge : z,
          high = k ? top : ledge;
        const endX = k ? bx : c,
          endY = k ? by : d;
        point(a, b, low, nx, ny, k);
        point(c, d, low, nx, ny, k);
        point(endX, endY, high, nx, ny, k);
        point(a, b, low, nx, ny, k);
        point(endX, endY, high, nx, ny, k);
        point(k ? ax : a, k ? ay : b, high, nx, ny, k);
      }
    });
  }
  return new Float32Array(data);
}

export async function createGPU(
  canvas: HTMLCanvasElement,
  parts: Part[],
  signal: AbortSignal,
  onLost: () => void,
) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" });
  if (!adapter || signal.aborted) return;
  const device = await adapter.requestDevice();
  let depth: GPUTexture | undefined,
    disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    device.destroy();
  };
  try {
    if (signal.aborted) {
      dispose();
      return;
    }
    const context = canvas.getContext("webgpu");
    if (!context) throw Error("WebGPU canvas unavailable");
    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: "premultiplied" });
    device.pushErrorScope("validation");
    const program = device.createShaderModule({ code: shader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: {
        module: program,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: 52,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x4" },
              { shaderLocation: 1, offset: 16, format: "float32x3" },
              { shaderLocation: 2, offset: 28, format: "float32x4" },
              { shaderLocation: 3, offset: 44, format: "float32x2" },
            ],
          },
        ],
      },
      fragment: { module: program, entryPoint: "fs", targets: [{ format }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    });
    if (signal.aborted) {
      dispose();
      return;
    }
    const vertices = mesh(parts);
    const buffer = device.createBuffer({
      size: vertices.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, vertices);
    const uniform = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: uniform } }],
    });
    if (await device.popErrorScope()) throw Error("Invalid pipeline");
    void device.lost.then(() => {
      if (!disposed) onLost();
    });
    device.onuncapturederror = () => {
      if (!disposed) onLost();
    };
    return {
      dispose,
      draw(view: Pose) {
        const { width, height } = canvas;
        if (!depth || depth.width !== width || depth.height !== height) {
          depth?.destroy();
          depth = device.createTexture({
            size: [width, height],
            format: "depth24plus",
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
          });
        }
        device.queue.writeBuffer(uniform, 0, new Float32Array(camera(view, width, height)));
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              clearValue: [0, 0, 0, 0],
              loadOp: "clear",
              storeOp: "store",
            },
          ],
          depthStencilAttachment: {
            view: depth.createView(),
            depthLoadOp: "clear",
            depthStoreOp: "discard",
            depthClearValue: 1,
          },
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setVertexBuffer(0, buffer);
        pass.draw(vertices.length / 13);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
