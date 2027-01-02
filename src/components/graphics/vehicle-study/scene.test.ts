import { expect, it } from "vite-plus/test";
import {
  buildVehicle,
  defaultVehicle,
  doorTransform,
  cameraTransform,
  vehicleVertexData,
  vehicleUniforms,
  vehicleColor,
} from "./scene";
it("creates different wheel geometry and valid 3D vertex data", () => {
  const sport = buildVehicle("sport"),
    blade = buildVehicle("blade");
  expect(sport.length).toBeGreaterThan(800);
  expect(blade.length).toBeGreaterThan(sport.length);
  expect(vehicleVertexData(sport).length).toBe(sport.length * 24);
  expect(Array.from(vehicleVertexData(blade)).every(Number.isFinite)).toBe(true);
  expect(vehicleUniforms(defaultVehicle, 800, 500).byteLength).toBe(48);
  expect(vehicleColor(defaultVehicle, 0)).not.toEqual(
    vehicleColor({ ...defaultVehicle, paint: "blue" }, 0),
  );
});
it("rotates open doors out around the hinges and preserves the car body", () => {
  const closed = doorTransform([0.86, 0.7, -0.6], 2, defaultVehicle);
  expect(closed[0]).toBeCloseTo(0.86);
  const opened = doorTransform([0.86, 0.7, -0.6], 2, { ...defaultVehicle, rightDoor: 1 });
  expect(opened[0]).toBeGreaterThan(0.86);
  expect(opened[1]).toBeCloseTo(0.7);
  const left = doorTransform([-0.86, 0.7, -0.6], 1, { ...defaultVehicle, leftDoor: 1 });
  expect(left[0]).toBeLessThan(-0.86);
  expect(doorTransform([1, 2, 3], 0, { ...defaultVehicle, leftDoor: 1 })).toEqual([1, 2, 3]);
  expect(cameraTransform([1, 2, 3], defaultVehicle)).not.toEqual([1, 2, 3]);
});
