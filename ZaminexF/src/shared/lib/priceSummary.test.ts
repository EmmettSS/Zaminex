import { describe, expect, it } from "vitest";
import { fmtShort } from "./utils";
describe("shared compact price precision", () => {
  it.each([
    [1_200_000, "۱٫۲ میلیون تومان"],
    [1_234_567, "حدود ۱٫۲ میلیون تومان"],
    [18_000_000, "۱۸ میلیون تومان"],
    [1_200_000_000, "۱٫۲ میلیارد تومان"],
    [1_234_567_890, "حدود ۱٫۲ میلیارد تومان"],
    [120_000, "۱۲۰٬۰۰۰ تومان"],
  ])("formats %s consistently without silently discarding precision", (amount, expected) => {
    expect(fmtShort(Number(amount))).toBe(expected);
  });
});
