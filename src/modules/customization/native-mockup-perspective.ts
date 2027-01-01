/** Private compatibility import path; RenderLattice is the sole geometry implementation. */
export {
  projectMockupPoint,
  inverseMockupHomography,
  mockupHomography,
  mockupPerspectiveCss,
  identityMockupPerspective,
} from "render-lattice/core";
export type { MockupPoint, NativeMockupPerspective, Matrix3 } from "render-lattice/core";
