// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {render, cleanup, fireEvent, screen, within, waitFor} from '@testing-library/react';
import { PartyRoleRuleFields } from "./components/PartyRoleRuleFields";
import { AccessibleModal } from "./components/AccessibleModal";
import { emptyBehavior } from "./lib/dealBehavior";

afterEach(cleanup);
it("opens help in read-only role details without toggling a value or closing its parent", async () => {
  const change = vi.fn(), close = vi.fn();
  const role = { code: "seller", label: "فروشنده", group: "supplier" as const, source: "owners" as const, minimum: 1, maximum: null, signature: true, required_at: "contract" as const, required_fields: [], locked: false, allow_multiple_groups: false };
  render(<AccessibleModal open title="جزئیات نقش" onClose={close}><PartyRoleRuleFields role={role} disabled onChange={change} /></AccessibleModal>);
  const button = screen.getByRole("button", { name: "راهنمای نیاز به امضا" });
  await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  button.focus();
  fireEvent.click(button);
  const help = screen.getByRole("dialog", { name: "راهنمای نیاز به امضا" });
  expect(within(help).getByText(/افراد این نقش باید/)).toBeTruthy();
  fireEvent.keyDown(help, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "راهنمای نیاز به امضا" })).toBeNull();
  expect(screen.getByRole("dialog", { name: "جزئیات نقش" })).toBeTruthy();
  expect(close).not.toHaveBeenCalled();
  expect(change).not.toHaveBeenCalled();
  expect((screen.getByRole("checkbox", { name: "نیاز به امضا" }) as HTMLButtonElement).disabled).toBe(true);
  await waitFor(() => expect(document.activeElement).toBe(button));
});

it("has explanation for every role setting, including advanced options", () => {
  const role = { ...emptyBehavior().roles[0], code: "seller", label: "فروشنده", group: "supplier" as const, source: "owners" as const, minimum: 1, maximum: null, signature: true, required_at: "contract" as const, required_fields: [], locked: false, allow_multiple_groups: false };
  render(<PartyRoleRuleFields role={role} onChange={vi.fn()} />);
  fireEvent.click(screen.getByText("تنظیمات بیشتر"));
  const triggers = screen.getAllByRole("button", { name: /^راهنمای / });
  expect(triggers).toHaveLength(9);
  for (const trigger of triggers) {
    fireEvent.click(trigger);
    const help = screen.getByRole("dialog");
    expect(help.querySelector("p")?.textContent?.length).toBeGreaterThan(30);
    fireEvent.click(within(help).getByRole("button", { name: "متوجه شدم" }));
  }
});
