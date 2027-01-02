/** Exact planar homography. Corners use original mockup layer-local coordinates;
 * order tl,tr,br,bl, no bow-tie or horizon-crossing degeneracy. */
export type MockupPoint = { x: number; y: number };
export type NativeMockupPerspective = {
  tl: MockupPoint;
  tr: MockupPoint;
  bl: MockupPoint;
  br: MockupPoint;
  /** Optional horizontal cylindrical wrap, 0 (flat) to 100 (semicircle). */
  curvature?: number;
  /** Signed center offset of each horizontal edge, in percent of source height. */
  bendTop?: number;
  bendBottom?: number;
};
/** Visible cylinder arc, with the edge-on limit avoided for stable sampling. */
export function mockupCurveAngle(curvature = 0) {
  if (!Number.isFinite(curvature) || curvature < 0 || curvature > 100)
    throw Error("Invalid cylindrical curvature");
  return (curvature / 100) * (Math.PI / 2 - 0.01);
}
/** Normalized arc coordinate -> screen coordinate; both edges remain fixed. */
export function projectCylinderX(x: number, curvature = 0) {
  const angle = mockupCurveAngle(curvature);
  if (angle < 1e-5) return x;
  const slope = angle / Math.tan(angle);
  if (x < 0) return x * slope;
  if (x > 1) return 1 + (x - 1) * slope;
  return (1 + Math.sin((2 * x - 1) * angle) / Math.sin(angle)) / 2;
}
export function inverseCylinderX(x: number, curvature = 0) {
  const angle = mockupCurveAngle(curvature);
  if (angle < 1e-5) return x;
  const slope = angle / Math.tan(angle);
  if (x < 0) return x / slope;
  if (x > 1) return 1 + (x - 1) / slope;
  return (1 + Math.asin(Math.max(-1, Math.min(1, (2 * x - 1) * Math.sin(angle)))) / angle) / 2;
}
export type SurfaceBend = Pick<NativeMockupPerspective, "curvature" | "bendTop" | "bendBottom">;
export type CurveHandle = "bendTop" | "bendBottom";
export function mockupBends(p: SurfaceBend) {
  const values = [p.bendTop ?? 0,p.bendBottom ?? 0];
  if (!values.every(v=>Number.isFinite(v)&&Math.abs(v)<=40)) throw Error("Invalid surface bend");
  return p.curvature ? values.map(v=>v/100) as [number,number] : [0,0] as [number,number];
}
const bow = (x:number) => 4 * Math.max(0,Math.min(1,x)) * (1-Math.max(0,Math.min(1,x)));
/** A smooth cylindrical horizontal map followed by independently curved top
 * and bottom edges. Vertical interpolation is monotone, so the inverse is exact. */
export function projectSurfaceLocal(point: MockupPoint,width:number,height:number,p:SurfaceBend) {
  const x=projectCylinderX(point.x/width,p.curvature);
  const [top,bottom]=mockupBends(p);
  const f=bow(x);
  return {x:x*width,y:point.y*(1+(bottom-top)*f)+height*top*f};
}
export function inverseSurfaceLocal(point: MockupPoint,width:number,height:number,p:SurfaceBend) {
  const [top,bottom]=mockupBends(p);
  const x=point.x/width,f=bow(x);
  return {x:inverseCylinderX(x,p.curvature)*width,y:(point.y-height*top*f)/(1+(bottom-top)*f)};
}
export function hasMockupBend(p:SurfaceBend) {
  return mockupBends(p).some(Boolean);
}
/** Unwarped perimeter samples, clockwise, used for projected outlines and raster bounds. */
export function mockupBoundary(width:number,height:number,steps=64):MockupPoint[] {
  return [
    ...Array.from({length:steps+1},(_,i)=>({x:i*width/steps,y:0})),
    ...Array.from({length:steps+1},(_,i)=>({x:(steps-i)*width/steps,y:height})),
  ];
}
export function updateMockupBend(p:NativeMockupPerspective, height:number, handle:CurveHandle, deltaY:number) {
  if (!(height>0) || !Number.isFinite(deltaY)) return p;
  return {...p,[handle]:Math.max(-40,Math.min(40,(p[handle]??0)+100*deltaY/height))};
}
export type Matrix3 = [number, number, number, number, number, number, number, number, number];
export function projectMockupPoint(m: Matrix3, p: MockupPoint): MockupPoint {
  const w = m[6] * p.x + m[7] * p.y + m[8];
  if (!Number.isFinite(w) || Math.abs(w) < 1e-10) throw Error("Invalid perspective horizon");
  return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
}
export function inverseMockupHomography(m: Matrix3): Matrix3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const cof: Matrix3 = [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
  const det = a * cof[0] + b * cof[3] + c * cof[6];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) throw Error("Singular perspective transform");
  const result = cof.map((v) => v / det) as Matrix3;
  if (!result.every(Number.isFinite)) throw Error("Invalid inverse perspective");
  return result;
}
export function mockupHomography(
  width: number,
  height: number,
  p: NativeMockupPerspective,
): Matrix3 {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw Error("Invalid perspective source dimensions");
  const pts = [p.tl, p.tr, p.br, p.bl];
  if (!pts.every((v) => Number.isFinite(v.x) && Number.isFinite(v.y)))
    throw Error("Invalid perspective corners");
  const minCross = Math.max(1e-8, width * height * 1e-7);
  for (let i = 0; i < 4; i++) {
    const a = pts[i],
      b = pts[(i + 1) % 4],
      c = pts[(i + 2) % 4];
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= minCross)
      throw Error("Perspective quadrilateral must be convex and nondegenerate");
  }
  const [p0, p1, p2, p3] = pts;
  const dx1 = p1.x - p2.x,
    dx2 = p3.x - p2.x,
    dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y,
    dy2 = p3.y - p2.y,
    dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < minCross) throw Error("Singular perspective corners");
  const g = (dx3 * dy2 - dx2 * dy3) / den,
    h = (dx1 * dy3 - dx3 * dy1) / den;
  if (Math.min(1, 1 + g, 1 + h, 1 + g + h) < 1e-5) throw Error("Perspective crosses horizon");
  const m: Matrix3 = [
    (p1.x - p0.x + g * p1.x) / width,
    (p3.x - p0.x + h * p3.x) / height,
    p0.x,
    (p1.y - p0.y + g * p1.y) / width,
    (p3.y - p0.y + h * p3.y) / height,
    p0.y,
    g / width,
    h / height,
    1,
  ];
  inverseMockupHomography(m);
  return m;
}
export function mockupProjectedBoundary(width:number,height:number,p:NativeMockupPerspective,m=mockupHomography(width,height,p)) {
  if (!hasMockupBend(p)) return [p.tl,p.tr,p.br,p.bl];
  const [top,bottom]=mockupBends(p);
  for (const x of [0,width]) for (const y of [Math.min(0,top)*height,(1+Math.max(0,bottom))*height]) {
    if (m[6]*x+m[7]*y+m[8]<1e-5) throw Error("Curved surface crosses perspective horizon");
  }
  return mockupBoundary(width,height).map(point=>projectMockupPoint(m,projectSurfaceLocal(point,width,height,p)));
}
/** CSS column-major matrix maps x,y,w identically to the WebGPU inverse sampler.
 * Use transform-origin:0 0; rotate in the parent around the original layer center. */
export function mockupPerspectiveCss(width: number, height: number, p: NativeMockupPerspective) {
  const [a, b, c, d, e, f, g, h, i] = mockupHomography(width, height, p);
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].join(",")})`;
}
export function identityMockupPerspective(width: number, height: number): NativeMockupPerspective {
  return {
    tl: { x: 0, y: 0 },
    tr: { x: width, y: 0 },
    bl: { x: 0, y: height },
    br: { x: width, y: height },
  };
}
