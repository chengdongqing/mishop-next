import { IPerspectiveTransform } from "@pod/types/campaign";
import { cloneDeep } from "lodash";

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
  // 1. 应用缩放
  corners = cloneDeep(corners);
  if (zoom !== 1) {
    (Object.keys(corners) as (keyof typeof corners)[]).forEach((key) => {
      corners[key].x *= zoom;
      corners[key].y *= zoom;
    });
  }

  // 2. 初始化中心偏移量和矩阵
  const a = -0.5 * width;
  const n = -0.5 * height;

  // 8x8 变换矩阵
  const o = [
    [0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0, 1, 0, 0],
  ];

  // 8x1 结果向量
  const l = [0, 0, 0, 0, 0, 0, 0, 0];

  // 目标点数组 (注意顺序: tl, tr, bl, br)
  const c = [corners.tl, corners.tr, corners.bl, corners.br];

  // 索引向量 (用于高斯消元中的列交换)
  const u = [0, 1, 2, 3, 4, 5, 6, 7];

  // 3. 填充矩阵 (构建 8x8 线性方程组)
  for (let S = 0; S < 4; S++) {
    // 源点 (中心化坐标)
    const sourceX = S & 1 ? width + a : a;
    const sourceY = S > 1 ? height + n : n;

    // 目标点 (中心化坐标)
    const targetX = c[S].x + a;
    const targetY = c[S].y + n;

    // 填充矩阵 o (前 4 行)
    o[S][0] = sourceX;
    o[S][1] = sourceY;
    o[S][2] = 1;
    o[S][3] = 0;
    o[S][4] = 0;
    o[S][5] = 0;
    o[S][6] = -targetX * sourceX;
    o[S][7] = -targetX * sourceY;

    // 填充矩阵 o (后 4 行)
    o[S + 4][0] = 0;
    o[S + 4][1] = 0;
    o[S + 4][2] = 0;
    o[S + 4][3] = sourceX;
    o[S + 4][4] = sourceY;
    o[S + 4][5] = 1;
    o[S + 4][6] = -targetY * sourceX;
    o[S + 4][7] = -targetY * sourceY;

    // 填充向量 l
    l[S] = targetX;
    l[S + 4] = targetY;
  }

  // 4. 高斯消元法 (求解 8x8 方程组)
  const m: number[] = [];
  let h: number[], _: number, y: number, v: number, k: number, C: number;

  for (let S = 0; S < 8; S++) {
    for (let E = 0; E < 8; E++) {
      m[E] = o[E][S];
    }

    for (v = 0; v < 8; v++) {
      h = o[v];
      _ = v < S ? v : S;
      y = 0;
      for (let E = 0; E < _; E++) {
        y += h[E] * m[E];
      }
      h[S] = m[v] -= y;
    }

    // 寻找主元 (Pivoting)
    let P = S;
    for (v = S + 1; v < 8; v++) {
      if (Math.abs(m[v]) > Math.abs(m[P])) {
        P = v;
      }
    }

    // 交换行和索引
    if (P != S) {
      for (k = 0; k < 8; k++) {
        C = o[P][k];
        o[P][k] = o[S][k];
        o[S][k] = C;
      }
      C = u[P];
      u[P] = u[S];
      u[S] = C;
    }

    // 归一化
    if (o[S][S] != 0) {
      for (v = S + 1; v < 8; v++) {
        o[v][S] /= o[S][S];
      }
    }
  }

  // 5. 回代求解 (Substitution)
  // 应用置换 (Permutation)
  for (v = 0; v < 8; v++) {
    u[v] = l[u[v]];
  }

  // 前向替换
  for (k = 0; k < 8; k++) {
    for (v = k + 1; v < 8; v++) {
      u[v] -= u[k] * o[v][k];
    }
  }

  // 后向替换
  for (k = 7; k > -1; k--) {
    u[k] /= o[k][k];
    for (v = 0; v < k; v++) {
      u[v] -= u[k] * o[v][k];
    }
  }

  // 6. 格式化为 CSS matrix3d() 字符串
  // u[0] = m11, u[1] = m12, u[2] = m13 (平移)
  // u[3] = m21, u[4] = m22, u[5] = m23 (平移)
  // u[6] = m31, u[7] = m32
  return `matrix3d(
    ${u[0].toFixed(9)}, ${u[3].toFixed(9)}, 0, ${u[6].toFixed(9)},
    ${u[1].toFixed(9)}, ${u[4].toFixed(9)}, 0, ${u[7].toFixed(9)},
    0, 0, 1, 0,
    ${u[2].toFixed(9)}, ${u[5].toFixed(9)}, 0, 1
  )`;
}
