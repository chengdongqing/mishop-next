import {
  buildVehicle,
  vehicleUniforms,
  vehicleVertexData,
  type VehicleRenderer,
  type VehicleWheel,
} from "./scene";

const vehicleShader = /* wgsl */ `
struct Settings { size:vec2f,angles:vec2f,paint:vec3f,leftDoor:f32,seat:vec3f,rightDoor:f32 }
@group(0) @binding(0) var<uniform> view:Settings;
struct VertexOut { @builtin(position) position:vec4f, @location(0) world:vec3f, @location(1) normal:vec3f, @location(2) @interpolate(flat) material:f32 }
fn turnY(p:vec3f,a:f32)->vec3f{let c=cos(a);let s=sin(a);return vec3f(p.x*c+p.z*s,p.y,-p.x*s+p.z*c);}
fn door(p:vec3f,part:f32,isNormal:bool)->vec3f{
 if(part<.5){return p;}
 let side=select(1.,-1.,part<1.5);
 let opened=select(view.rightDoor,view.leftDoor,part<1.5);
 let hinge=vec3f(side*.86,0.,.475);
 let a=-side*opened*1.04;
 if(isNormal){return turnY(p,a);}
 return turnY(p-hinge,a)+hinge;
}
fn camera(p:vec3f,isNormal:bool)->vec3f{
 let a=turnY(p-select(vec3f(0.,.70,0.),vec3f(0.),isNormal),view.angles.x);
 let c=cos(view.angles.y);let s=sin(view.angles.y);
 return vec3f(a.x,a.y*c-a.z*s,a.y*s+a.z*c);
}
@vertex fn vs(@location(0) point:vec4f,@location(1) normal:vec3f,@location(2) material:f32)->VertexOut{
 let p=camera(door(point.xyz,point.w,false),false);
 let aspect=view.size.x/view.size.y;
 let scale=min(.43,aspect*.36);
 let w=1.-p.z/11.;
 var out:VertexOut;
 out.position=vec4f(p.x*scale/aspect,p.y*scale,.5-p.z*.055,w);
 out.world=p;out.normal=camera(door(normal,point.w,true),true);out.material=material;return out;
}
fn base(m:f32)->vec3f{
 if(m<.5){return view.paint;}
 if(m<1.5){return vec3f(.12,.14,.16);}
 if(m<2.5){return vec3f(.15,.30,.40);}
 if(m<3.5){return vec3f(.055,.06,.065);}
 if(m<4.5){return vec3f(.60,.65,.70);}
 if(m<5.5){return view.seat;}
 if(m<6.5){return vec3f(.18,.19,.20);}
 if(m<7.5){return vec3f(.86,.94,1.);}
 return vec3f(.80,.065,.09);
}
@fragment fn fs(in:VertexOut)->@location(0) vec4f{
 let eye=normalize(vec3f(0.,0.,11.)-in.world);
 var n=normalize(in.normal);
 if(dot(n,eye)<0.){n=-n;}
 let light=normalize(vec3f(-.58,.76,.9));
 let h=normalize(light+eye);
 let reflection=reflect(-eye,n);
 let diffuse=.42+.56*max(dot(n,light),0.);
 let spec=pow(max(dot(n,h),0.),25.);
 let rim=pow(1.-max(dot(n,eye),0.),3.);
 let metallic=select(.1,.78,in.material<.5||(in.material>3.5&&in.material<4.5));
 let band=exp(-15.*pow(abs(reflection.x+.28*reflection.y+.16),2.));
 var result=base(in.material)*diffuse+vec3f(.88,.93,1.)*(spec*metallic+metallic*band*.32+rim*.16);
 if(in.material>1.5&&in.material<2.5){result=base(in.material)*(.7+.25*diffuse)+vec3f(.6,.8,1.)*(band*.27+rim*.25+spec*.38);}
 if(in.material>6.5){result=base(in.material)*(.87+.25*diffuse)+vec3f(.12)*spec;}
 return vec4f(clamp(result,vec3f(0),vec3f(1)),1.);
}
`;

export async function createVehicleGpu(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  onLost: () => void,
): Promise<VehicleRenderer | undefined> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" });
  if (!adapter || signal.aborted) return;
  const device = await adapter.requestDevice();
  let context: GPUCanvasContext | null = null,
    uniform: GPUBuffer | undefined,
    vertices: GPUBuffer | undefined,
    depth: GPUTexture | undefined,
    msaa: GPUTexture | undefined,
    disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    uniform?.destroy();
    vertices?.destroy();
    depth?.destroy();
    msaa?.destroy();
    context?.unconfigure();
    device.destroy();
  }
  try {
    if (signal.aborted) {
      dispose();
      return;
    }
    context = canvas.getContext("webgpu");
    if (!context) throw Error("Vehicle WebGPU canvas unavailable");
    const surface = context,
      format = navigator.gpu.getPreferredCanvasFormat();
    surface.configure({ device, format, alphaMode: "premultiplied" });
    device.pushErrorScope("validation");
    const program = device.createShaderModule({ code: vehicleShader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: {
        module: program,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: 32,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x4" },
              { shaderLocation: 1, offset: 16, format: "float32x3" },
              { shaderLocation: 2, offset: 28, format: "float32" },
            ],
          },
        ],
      },
      fragment: { module: program, entryPoint: "fs", targets: [{ format }] },
      depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
      multisample: { count: 4 },
    });
    uniform = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const buffer = uniform;
    const bind = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer } }],
    });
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
    let wheel: VehicleWheel | undefined,
      vertexCount = 0;
    return {
      dispose,
      draw(view) {
        if (disposed) return;
        if (wheel !== view.wheel || !vertices) {
          wheel = view.wheel;
          const data = vehicleVertexData(buildVehicle(wheel));
          vertices?.destroy();
          vertices = device.createBuffer({
            size: data.byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
          });
          device.queue.writeBuffer(vertices, 0, data);
          vertexCount = data.length / 8;
        }
        if (!depth || depth.width !== canvas.width || depth.height !== canvas.height) {
          depth?.destroy();
          msaa?.destroy();
          depth = device.createTexture({
            size: [canvas.width, canvas.height],
            format: "depth24plus",
            sampleCount: 4,
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
          });
          msaa = device.createTexture({
            size: [canvas.width, canvas.height],
            format,
            sampleCount: 4,
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
          });
        }
        device.queue.writeBuffer(buffer, 0, vehicleUniforms(view, canvas.width, canvas.height));
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: msaa!.createView(),
              resolveTarget: surface.getCurrentTexture().createView(),
              clearValue: [0, 0, 0, 0],
              loadOp: "clear",
              storeOp: "store",
            },
          ],
          depthStencilAttachment: {
            view: depth.createView(),
            depthClearValue: 1,
            depthLoadOp: "clear",
            depthStoreOp: "discard",
          },
        });
        pass.setPipeline(pipeline);
        pass.setVertexBuffer(0, vertices);
        pass.setBindGroup(0, bind);
        pass.draw(vertexCount);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
