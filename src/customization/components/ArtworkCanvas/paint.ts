/** Engine-independent drawing command consumed by the Canvas backend. */
export type Paint = (context: CanvasRenderingContext2D, time?: number) => void;
export type LayerPaint = {
  draw: Paint;
  animated: boolean;
  retainedAnimation?: boolean;
  dispose?: () => void;
};
