import { describe, expect, it } from "vitest";
import { buildAssignableStaffOptions } from "./staffDomain";

describe("assignable staff options", () => {
  it("keeps one row per account and trims what the server sends", () => {
    const options = buildAssignableStaffOptions([
      { id: 4, full_name: "  مشاور یک ", role: "agent", branch: " دفتر ", profile_image: "" },
      { id: 4, full_name: "مشاور یک", role: "AGENT", branch: "دفتر" },
      { id: 2, full_name: "مدیر رنج", role: "RANGE_MANAGER", branch: "دفتر", profile_image: "/media/p.png" },
    ]);

    expect(options).toHaveLength(2);
    expect(options[0]).toEqual({
      id: 4,
      full_name: "مشاور یک",
      branch: "دفتر",
      profile_image: null,
      is_active: true,
      user: { id: 4, role: "AGENT" },
    });
    expect(options[1].user.role).toBe("RANGE_MANAGER");
    expect(options[1].profile_image).toBe("/media/p.png");
  });

  it("labels the signed-in user without changing assignment identity or other names", () => {
    const rows = [{ id: 2, full_name: "رضا رضایی", role: "RANGE_MANAGER" }, { id: 4, full_name: "سجاد احمدی", role: "AGENT" }];
    const options = buildAssignableStaffOptions(rows, "2");
    expect(options[0].full_name).toBe("خودم (رضا رضایی)");
    expect(options[0].id).toBe(2);
    expect(options[0].user.id).toBe(2);
    expect(options[1].full_name).toBe("سجاد احمدی");
    expect(buildAssignableStaffOptions(rows)[0].full_name).toBe("رضا رضایی");
  });

  it("tolerates a missing or malformed payload", () => {
    expect(buildAssignableStaffOptions(undefined)).toEqual([]);
    expect(buildAssignableStaffOptions(null)).toEqual([]);
    expect(buildAssignableStaffOptions({} as never)).toEqual([]);
    expect(buildAssignableStaffOptions([{ id: "" } as never])).toEqual([]);
  });
});

it("preserves active range names for the shared picker", () => {
  const [option] = buildAssignableStaffOptions([{id: 8, role: "AGENT", range_names: ["فروش", "اجاره", "فروش"]}]);
  expect(option.range_names).toEqual(["فروش", "اجاره"]);
});
