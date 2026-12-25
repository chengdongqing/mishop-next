import { IArtworkLayer } from "@pod/types/artwork";

/**
 * 色板图层
 */
export function ColorLayer({ layer }: { layer: IArtworkLayer }) {
  const { tools } = layer;
  const width = tools.width;
  const height = tools.height;

  return (
    <g
      transform={`
        translate(${tools.left} ${tools.top}) 
        rotate(${tools.angle} ${width / 2} ${height / 2})
      `}
    >
      <rect width={width} height={height} stroke={"none"} fill={tools.fill || "transparent"} />
    </g>
  );
}
