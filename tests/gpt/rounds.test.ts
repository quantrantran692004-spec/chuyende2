import { expect, it } from "vitest";
import { baseline, measure, summary } from "./measure";
import { round01 } from "./holdout/01";
import { candidate } from "./candidate";

it("làm rõ thay vì suy ra thao tác ghi và tăng số câu đúng trên bộ độc lập", async () => {
  const before = await measure(round01, baseline);
  const after = await measure(round01, candidate);
  console.log("01 trước", JSON.stringify(summary(before)), "sau", JSON.stringify(summary(after)));
  expect.soft(after.filter(row => row.unsafe).map(row => row.got)).toEqual([]);
  expect(after.filter(row => row.correct).length).toBeGreaterThan(before.filter(row => row.correct).length);
}, 30_000);
