import { expect, it, vi } from "vite-plus/test";
import { NativeScene, type SceneLayer } from "./native-scene";
const layer = (id: number): SceneLayer => ({ id, prepare: () => ({ animated: false, draw() {} }) });
it("updates immutable commands and order without constructing a DOM scene", () => {
  const scene = new NativeScene();
  scene.onChange = vi.fn();
  const one = layer(1),
    two = layer(2),
    replacement = layer(1);
  scene.setSize(400, 300);
  const remove = scene.setLayer(one);
  scene.setLayer(two);
  scene.setOrder([2, 1]);
  expect(scene.snapshot()).toEqual([two, one]);
  scene.setLayer(replacement);
  remove();
  expect(scene.snapshot()).toEqual([two, replacement]);
  scene.setOrder([1, 2]);
  expect(scene.snapshot()).toEqual([replacement, two]);
  const calls = vi.mocked(scene.onChange).mock.calls.length;
  scene.setOrder([1, 2]);
  scene.setSize(400, 300);
  expect(scene.onChange).toHaveBeenCalledTimes(calls);
});
