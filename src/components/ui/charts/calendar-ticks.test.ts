import { expect, it } from "vite-plus/test";
import { calendarTickIndices, completeHourlyAxis } from "./ticks";
it("日期刻度按实际绘图宽度留白并保留首尾", () => {
  for (const length of [2, 12, 24, 30, 31, 62])
    for (const width of [112, 160, 224, 545, 846, 1400]) {
      const positions = [...calendarTickIndices(length, width, 92)];
      expect(positions[0]).toBe(0);
      expect(positions.at(-1)).toBe(length - 1);
      for (let i = 1; i < positions.length; i++)
        expect(((positions[i] - positions[i - 1]) * width) / (length - 1)).toBeGreaterThanOrEqual(
          92,
        );
    }
  expect([...calendarTickIndices(0, 200, 52)]).toEqual([]);
  expect([...calendarTickIndices(1, 200, 52)]).toEqual([0]);
});

it("extends a partial shop day, without padding calendar dates or retention-clipped starts", () => {
  const rows = [
    { label: "00:00", value: 0, key: 0 },
    { label: "01:00", value: 2, key: 1 },
  ];
  const axis = completeHourlyAxis(rows, "pending");
  expect(axis).toHaveLength(24);
  expect(axis.at(-1)).toMatchObject({ label: "23:00", valueLabel: "pending" });
  expect(rows).toHaveLength(2);
  expect(completeHourlyAxis(rows.slice(1), "pending")).toHaveLength(1);
  expect(completeHourlyAxis([{ label: "2026-04", key: 1, value: 2 }], "pending")).toHaveLength(1);
});
