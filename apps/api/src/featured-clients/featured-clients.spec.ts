import { describe, expect, it } from "vitest";
import {
  collectFeaturedClientTexts,
  featuredClientLogoIds,
  featuredClientsDisplaySchema,
  featuredClientsInputSchema,
} from "@esg/shared/node";

const FILE = "/api/v1/files/01a28d1e-7366-7760-a1e4-853ceac84a4e";

const logo = (id: string, logoUrl = FILE) => ({ id, name: `Đơn vị ${id}`, logoUrl });
const tab = (id: string, logos = [logo(`${id}-l1`)]) => ({ id, name: `Ngành ${id}`, logos });

describe("featuredClientsInputSchema", () => {
  it("accepts tabs with logos and does not cap their number", () => {
    const tabs = Array.from({ length: 30 }, (_, index) =>
      tab(`tab-${index}`, Array.from({ length: 40 }, (_, position) => logo(`logo-${index}-${position}`))),
    );
    expect(featuredClientsInputSchema.safeParse({ tabs }).success).toBe(true);
  });

  it("accepts an empty configuration", () => {
    expect(featuredClientsInputSchema.safeParse({ tabs: [] }).success).toBe(true);
  });

  it("rejects duplicate tab and logo ids", () => {
    expect(featuredClientsInputSchema.safeParse({ tabs: [tab("a"), tab("a")] }).success).toBe(false);
    expect(
      featuredClientsInputSchema.safeParse({
        tabs: [tab("a", [logo("x"), logo("x")])],
      }).success,
    ).toBe(false);
    expect(
      featuredClientsInputSchema.safeParse({ tabs: [tab("a", [logo("x")]), tab("b", [logo("x")])] }).success,
    ).toBe(false);
  });

  it("rejects missing names, missing logos and unsafe addresses", () => {
    expect(featuredClientsInputSchema.safeParse({ tabs: [{ ...tab("a"), name: " " }] }).success).toBe(false);
    expect(featuredClientsInputSchema.safeParse({ tabs: [tab("a", [logo("x", "")])] }).success).toBe(false);
    expect(
      featuredClientsInputSchema.safeParse({ tabs: [tab("a", [logo("x", "javascript:alert(1)")])] }).success,
    ).toBe(false);
    expect(
      featuredClientsInputSchema.safeParse({ tabs: [tab("a", [{ ...logo("x"), name: "" }])] }).success,
    ).toBe(false);
  });

  it("keeps translated tab names longer than the admin limit readable on the site", () => {
    const config = { tabs: [{ ...tab("a"), name: "x".repeat(90) }] };
    expect(featuredClientsInputSchema.safeParse(config).success).toBe(false);
    expect(featuredClientsDisplaySchema.safeParse(config).success).toBe(true);
  });

  it("rejects external logo urls because logos must be stored files", () => {
    expect(
      featuredClientsInputSchema.safeParse({ tabs: [tab("a", [logo("x", "https://example.com/a.png")])] }).success,
    ).toBe(false);
  });

  it("collects tab names and internal logo ids", () => {
    const config = featuredClientsInputSchema.parse({
      tabs: [tab("a", [logo("x")])],
    });
    expect(collectFeaturedClientTexts(config)).toEqual(["Ngành a"]);
    expect(featuredClientLogoIds(config)).toEqual(["01a28d1e-7366-7760-a1e4-853ceac84a4e"]);
  });
});
