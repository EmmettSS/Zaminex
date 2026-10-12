import { describe, expect, it } from "vitest";
import { listingCardTarget } from "./listingCardTarget";

describe("listing card targets", () => {
  it.each([12, "34"])("opens private details only for an assigned listing: %s", (id) => {
    expect(listingCardTarget({ id, isMine: true })).toEqual({ kind: "listing-detail", id });
  });

  it.each([12, "34"])("opens the read-only modal for someone else's listing: %s", (id) => {
    const target = listingCardTarget({ id, isMine: false });
    expect(target).toEqual({ kind: "modal", id });
    expect(target.kind).not.toBe("listing-detail");
  });

  it("does not mutate the listing", () => {
    const listing = Object.freeze({ id: 12, isMine: false });
    expect(listingCardTarget(listing)).toEqual({ kind: "modal", id: 12 });
  });
});
