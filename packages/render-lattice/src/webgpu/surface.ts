/** One asynchronously initialized device; each painter owns its canvas,
 * texture and uniform storage, while independent effects share the device. */
let device: GPUDevice | undefined;
let pending: Promise<GPUDevice | undefined> | undefined;
const programs = new Map<string, Promise<GPUProgram | undefined>>();
const available = new Map<string, GPUProgram>();

async function acquireDevice(): Promise<GPUDevice | undefined> {
  if (device) return device;
  if (pending) return pending;
  if (typeof navigator === "undefined" || !navigator.gpu) return undefined;
  pending = (async () => {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) return undefined;
      const acquired = await adapter.requestDevice();
      device = acquired;
      void acquired.lost.then(() => {
        if (device !== acquired) return;
        device = undefined;
        pending = undefined;
        programs.clear();
        available.clear();
      });
      return acquired;
    } catch {
      return undefined;
    }
  })();
  return pending;
}

export type GPUProgram = {
  device: GPUDevice;
  pipeline: GPURenderPipeline;
  format: GPUTextureFormat;
};
const fullscreenVertex = `
@vertex fn vertexMain(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let vertices = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(vertices[i], 0.0, 1.0);
}`;

export function readyGPUProgram(fragment: string): GPUProgram | undefined {
  return available.get(fragment);
}
/** Keep initial rendering responsive even on a driver that never answers.
 * The underlying pipeline may still become available for later frames. */
function bounded<T>(promise: Promise<T | undefined>): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), 2000);
    void promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      },
    );
  });
}
export async function prepareGPUProgram(fragment: string): Promise<GPUProgram | undefined> {
  const ready = available.get(fragment);
  if (ready) return ready;
  const cached = programs.get(fragment);
  if (cached) return cached;
  const promise = (async () => {
    const gpu = await acquireDevice();
    if (!gpu) return undefined;
    try {
      const format = navigator.gpu.getPreferredCanvasFormat();
      const module = gpu.createShaderModule({ code: fullscreenVertex + "\n" + fragment });
      const pipeline = await gpu.createRenderPipelineAsync({
        layout: "auto",
        vertex: { module, entryPoint: "vertexMain" },
        fragment: { module, entryPoint: "fragmentMain", targets: [{ format }] },
        primitive: { topology: "triangle-list" },
      });
      if (gpu !== device) return undefined;
      const result = { device: gpu, pipeline, format };
      available.set(fragment, result);
      return result;
    } catch {
      return undefined;
    }
  })();
  const result = bounded(promise);
  programs.set(fragment, result);
  return result;
}

/** Render a prepared external raster via a WGSL fragment shader. The canvas
 * remains compatible with drawImage; no asynchronous CPU readback is needed. */
export class GPUTextureSurface {
  private readonly context: GPUCanvasContext;
  private readonly uniform: GPUBuffer;
  private readonly sampler: GPUSampler;
  private texture?: GPUTexture;
  private bind?: GPUBindGroup;
  private auxTexture?: GPUTexture;
  private uploadedAuxiliary?: HTMLCanvasElement;
  private disposed = false;
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly program: GPUProgram,
    uniformBytes: number,
  ) {
    const context = canvas.getContext("webgpu");
    if (!context) throw Error("WebGPU canvas unavailable");
    this.context = context;
    const { device, format } = program;
    context.configure({ device, format, alphaMode: "premultiplied" });
    this.uniform = device.createBuffer({
      size: uniformBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this.sampler = device.createSampler({
      minFilter: "linear",
      magFilter: "linear",
      addressModeU: "clamp-to-edge",
      addressModeV: "clamp-to-edge",
    });
  }
  draw(
    source: HTMLCanvasElement,
    width: number,
    height: number,
    uniforms: Float32Array<ArrayBuffer>,
    auxiliary?: HTMLCanvasElement,
  ) {
    if (this.disposed || this.program.device !== device) throw Error("Render device unavailable");
    const { device: gpu, pipeline } = this.program;
    const max = gpu.limits.maxTextureDimension2D;
    if (Math.max(width, height, source.width, source.height) > max)
      throw Error("Texture exceeds GPU limits");
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const auxiliaryChanged =
      !!auxiliary &&
      (!this.auxTexture ||
        this.auxTexture.width !== auxiliary.width ||
        this.auxTexture.height !== auxiliary.height);
    if (auxiliary && auxiliaryChanged) {
      this.auxTexture?.destroy();
      this.uploadedAuxiliary = undefined;
      this.auxTexture = gpu.createTexture({
        size: [auxiliary.width, auxiliary.height],
        format: "rgba8unorm",
        usage:
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.bind = undefined;
    }
    if (
      !this.texture ||
      this.texture.width !== source.width ||
      this.texture.height !== source.height
    ) {
      this.texture?.destroy();
      this.texture = gpu.createTexture({
        size: [source.width, source.height],
        format: "rgba8unorm",
        usage:
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.bind = undefined;
    }
    if (!this.bind) {
      this.bind = gpu.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: this.texture!.createView() },
          { binding: 1, resource: this.sampler },
          { binding: 2, resource: { buffer: this.uniform } },
          ...(this.auxTexture ? [{ binding: 3, resource: this.auxTexture.createView() }] : []),
        ],
      });
    }
    gpu.queue.copyExternalImageToTexture(
      { source },
      { texture: this.texture, premultipliedAlpha: false },
      [source.width, source.height],
    );
    if (auxiliary && this.auxTexture && this.uploadedAuxiliary !== auxiliary) {
      gpu.queue.copyExternalImageToTexture(
        { source: auxiliary },
        { texture: this.auxTexture, premultipliedAlpha: false },
        [auxiliary.width, auxiliary.height],
      );
      this.uploadedAuxiliary = auxiliary;
    }
    gpu.queue.writeBuffer(this.uniform, 0, uniforms);
    const encoder = gpu.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: "clear",
          storeOp: "store",
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, this.bind!);
    pass.draw(3);
    pass.end();
    gpu.queue.submit([encoder.finish()]);
    return this.canvas;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.texture?.destroy();
    this.auxTexture?.destroy();
    this.uniform.destroy();
    this.context.unconfigure();
    this.canvas.width = this.canvas.height = 0;
  }
}
