import { IPerspectiveTransform } from "@pod/types/campaign";
import { perspectiveCssForOrigin } from "render-lattice/editor";

/**
 * 角度转弧度
 *
 * @param degrees 角度
 * @returns 弧度
 */
export function degreesToRadians(degrees: number) {
  return degrees * (Math.PI / 180);
}

/**
 * 根据角度计算cos、sin值
 *
 * @param degrees 角度
 * @returns {cosTheta, sinTheta}
 */
export function calculateCosSinValues(degrees: number): {
  cosTheta: number;
  sinTheta: number;
} {
  const radians = degreesToRadians(degrees);
  const cosTheta = Math.cos(radians);
  const sinTheta = Math.sin(radians);
  return { cosTheta, sinTheta };
}

/**
 * 创建曲线路径
 *
 * @param curveRadius 曲线半径
 * @param fontSize 字体大小
 * @param alignCenter - 是否对齐中心
 */
/** Circle layout shared by SVG paths and native canvas glyph placement. */
export function curveCircle(curveRadius: number, fontSize: number, alignCenter: boolean) {
  const signedRadius = Math.round((2.4 * fontSize * 100) / curveRadius);
  const radius = Math.abs(signedRadius);
  const direction = signedRadius < 0 ? -1 : 1;
  const startAngle = ((alignCenter ? direction : -direction) * Math.PI) / 2;
  return {
    signedRadius,
    radius,
    direction,
    startAngle,
    centerY: direction * radius,
    length: 2 * Math.PI * radius,
  };
}

export function createCurvePath(curveRadius: number, fontSize: number, alignCenter: boolean) {
  const { signedRadius, radius } = curveCircle(curveRadius, fontSize, alignCenter);
  return createCurvePathBase(radius, signedRadius, alignCenter);
}

/**
 * 创建曲线路径
 *
 * @param realRadius - 实际半径
 * @param radius - 曲线半径
 * @param alignCenter - 是否对齐中心
 * @returns 曲线路径
 */
function createCurvePathBase(realRadius: number, radius: number, alignCenter: boolean) {
  const diameter = 2 * realRadius;
  let startPointY = diameter;
  let largeArcFlag = 0;
  let sweepFlag = 1;
  let endPointY = -diameter;

  if (radius < 0) {
    startPointY = -diameter;
    largeArcFlag = 1;
    sweepFlag = 0;
    endPointY = diameter;
  }

  if (!alignCenter) {
    startPointY = 0;
    endPointY = -endPointY;
  }

  return `
        M 0 ${startPointY}
        a ${realRadius} ${realRadius} 0 ${largeArcFlag} ${sweepFlag} 0 ${endPointY}
        a ${realRadius} ${realRadius} 0 ${largeArcFlag} ${sweepFlag} 0 ${-endPointY}
    `;
}

/**
 * 创建透视3d矩阵
 */
export function createPerspectiveMatrix3D(
  width: number,
  height: number,
  corners: IPerspectiveTransform,
  zoom = 1,
) {
  // CSS transforms use the model layer's center as transform-origin.
  // The shared homography consumes the same display-scaled original corners
  // as the Canvas renderer and pointer mapper, with no duplicate solver.
  const scale = ({ x, y }: IPerspectiveTransform["tl"]) => ({ x: x * zoom, y: y * zoom });
  const scaled: IPerspectiveTransform = {
    tl: scale(corners.tl),
    tr: scale(corners.tr),
    bl: scale(corners.bl),
    br: scale(corners.br),
  };
  try {
    return perspectiveCssForOrigin(width, height, scaled);
  } catch {
    // Old malformed persisted quadrilaterals must not crash the editor.
    // Pointer updates themselves reject invalid candidates in both modes.
    return "";
  }
}
