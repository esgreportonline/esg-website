import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";

import { submitInquiry } from "../../src/features/contact/services/submit-contact";

const realFetch = globalThis.fetch;

let bodies: Record<string, unknown>[];

const values = {
  name: "Công ty ABC",
  description: "",
  headcount: "50-199",
  industry: "manufacturing",
  phone: "0901234567",
  email: "abc@example.com",
};

beforeEach(() => {
  bodies = [];
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ code: "TV-20261203-ABCDE" }), {
      status: 201,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
});

describe("submitInquiry", () => {
  it("sends contactConsent true only when the user ticked the box", async () => {
    await submitInquiry("advisory", values, true);
    assert.equal(bodies[0]?.contactConsent, true);
  });

  it("sends contactConsent false when the box is not ticked", async () => {
    await submitInquiry("advisory", values, false);
    assert.equal(bodies[0]?.contactConsent, false);
  });
});
