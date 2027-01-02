import { particleFrame, particleStride, sparseParticles } from "./particles.ts";

export type ParticleBackend = {
  name: "webgpu" | "canvas2d";
  count: number;
  draw(progress: number): void;
  replaceParticles(data: Float32Array): void;
  dispose(): void;
};

const computeSource = /* wgsl */ `
struct Particle { motion: vec4f, color: vec4f, config: vec4f };
@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<storage, read_write> frames: array<vec4f>;
@group(0) @binding(2) var<uniform> time: vec4f;
@compute @workgroup_size(128)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= u32(time.y)) { return; }
  let p = particles[i];
  let t = clamp((time.x - p.config.x) / (1.0 - p.config.x), 0.0, 1.0);
  let eased = 1.0 - (1.0-t)*(1.0-t)*(1.0-t);
  let d = p.motion.zw - p.motion.xy;
  let swirl = sin(3.14159265*t)*(1.0-t)*p.config.y;
  let xy = p.motion.xy + d * eased + vec2f(-d.y, d.x) * swirl;
  let radius = p.config.z * (0.56 + 0.55*eased);
  let alpha = p.color.a * (0.22 + 0.78*smoothstep(0.0, 1.0, t));
  frames[i] = vec4f(xy, radius, alpha);
}`;
const renderSource = /* wgsl */ `
struct Particle { motion: vec4f, color: vec4f, config: vec4f };
struct VertexOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) color: vec4f };
@group(0) @binding(0) var<storage, read> particles: array<Particle>;
@group(0) @binding(1) var<storage, read> frames: array<vec4f>;
@vertex fn vertexMain(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> VertexOut {
  let corners = array<vec2f, 6>(vec2f(-1,-1),vec2f(1,-1),vec2f(-1,1),vec2f(-1,1),vec2f(1,-1),vec2f(1,1));
  let corner = corners[v];
  let f = frames[i];
  let p = f.xy + corner*f.z;
  var out: VertexOut;
  out.pos = vec4f(p.x*2.0-1.0, 1.0-p.y*2.0, 0, 1);
  out.uv = corner;
  out.color = vec4f(particles[i].color.rgb, f.w);
  return out;
}
@fragment fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let edge = 1.0-smoothstep(0.72,1.0,length(in.uv));
  return vec4f(in.color.rgb, in.color.a*edge);
}`;

export async function webgpuBackend(
  canvas: HTMLCanvasElement,
  data: Float32Array,
  signal: AbortSignal,
  lost: () => void,
): Promise<ParticleBackend | null> {
  if (!navigator.gpu || signal.aborted) return null;
  let device: GPUDevice | undefined;
  let context: GPUCanvasContext | null = null;
  let disposed = false;
  const buffers: GPUBuffer[] = [];
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const buffer of buffers) buffer.destroy();
    context?.unconfigure();
    device?.destroy();
  };
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "low-power" });
    if (!adapter || signal.aborted) return null;
    device = await adapter.requestDevice();
    if (signal.aborted) {
      dispose();
      return null;
    }
    const gpu = device;
    context = canvas.getContext("webgpu");
    if (!context) {
      dispose();
      return null;
    }
    const surface = context;
    const format = navigator.gpu.getPreferredCanvasFormat();
    surface.configure({ device: gpu, format, alphaMode: "opaque" });
    const count = data.length / particleStride;
    const buffer = (size: number, usage: GPUBufferUsageFlags) => {
      const value = gpu.createBuffer({ size, usage });
      buffers.push(value);
      return value;
    };
    const positions = buffer(data.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    // The typed array is created locally and has a concrete ArrayBuffer backing.
    gpu.queue.writeBuffer(positions, 0, data as Float32Array<ArrayBuffer>);
    const frames = buffer(count * 16, GPUBufferUsage.STORAGE);
    const time = buffer(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    gpu.pushErrorScope("validation");
    const compute = gpu.createComputePipeline({
      layout: "auto",
      compute: { module: gpu.createShaderModule({ code: computeSource }), entryPoint: "main" },
    });
    const render = gpu.createRenderPipeline({
      layout: "auto",
      vertex: { module: gpu.createShaderModule({ code: renderSource }), entryPoint: "vertexMain" },
      fragment: {
        module: gpu.createShaderModule({ code: renderSource }),
        entryPoint: "fragmentMain",
        targets: [
          {
            format,
            blend: {
              color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
              alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
            },
          },
        ],
      },
      primitive: { topology: "triangle-list" },
    });
    const computeBind = gpu.createBindGroup({
      layout: compute.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: positions } },
        { binding: 1, resource: { buffer: frames } },
        { binding: 2, resource: { buffer: time } },
      ],
    });
    const renderBind = gpu.createBindGroup({
      layout: render.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: positions } },
        { binding: 1, resource: { buffer: frames } },
      ],
    });
    if ((await gpu.popErrorScope()) || signal.aborted) {
      dispose();
      return null;
    }
    void gpu.lost.then(() => {
      if (!disposed) {
        dispose();
        lost();
      }
    });
    const uniform = new Float32Array([0, count, 0, 0]);
    return {
      name: "webgpu",
      count,
      dispose,
      replaceParticles(next) {
        if (disposed || next.length !== data.length) return;
        gpu.queue.writeBuffer(positions, 0, next as Float32Array<ArrayBuffer>);
      },
      draw(progress) {
        if (disposed) return;
        uniform[0] = progress;
        gpu.queue.writeBuffer(time, 0, uniform);
        const encoder = gpu.createCommandEncoder();
        const calculation = encoder.beginComputePass();
        calculation.setPipeline(compute);
        calculation.setBindGroup(0, computeBind);
        calculation.dispatchWorkgroups(Math.ceil(count / 128));
        calculation.end();
        const drawing = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: surface.getCurrentTexture().createView(),
              clearValue: { r: 1, g: 1, b: 1, a: 1 },
              loadOp: "clear",
              storeOp: "store",
            },
          ],
        });
        drawing.setPipeline(render);
        drawing.setBindGroup(0, renderBind);
        drawing.draw(6, count);
        drawing.end();
        gpu.queue.submit([encoder.finish()]);
      },
    };
  } catch {
    dispose();
    return null;
  }
}

export function canvasBackend(
  canvas: HTMLCanvasElement,
  source: Float32Array,
  frameAt = particleFrame,
): ParticleBackend | null {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;
  let data = sparseParticles(source);
  const count = data.length / particleStride;
  const w = canvas.width,
    h = canvas.height;
  const colors = Array.from({ length: count }, (_, i) => {
    const p = i * particleStride;
    return `rgb(${Math.round(data[p + 4] * 255)} ${Math.round(data[p + 5] * 255)} ${Math.round(data[p + 6] * 255)})`;
  });
  return {
    name: "canvas2d",
    count,
    dispose() {},
    replaceParticles(next) {
      const replacement = sparseParticles(next);
      if (replacement.length === data.length) data = replacement;
    },
    draw(progress) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      for (let n = 0; n < count; n++) {
        const p = frameAt(data, n * particleStride, progress);
        const radius = p.radius * Math.min(w, h) * 1.5;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = colors[n];
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
