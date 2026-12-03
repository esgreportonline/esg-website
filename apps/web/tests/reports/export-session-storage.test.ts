import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";

import {
  EXPORT_SESSION_TTL_MS,
  clearExportSession,
  loadExportSession,
  saveExportSession,
  subscribeExportSession,
} from "../../src/features/survey/lib/export-session-storage";

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value);
  },
  removeItem: (key: string) => {
    store.delete(key);
  },
};

beforeEach(() => {
  store.clear();
  Object.assign(globalThis, { window: { localStorage: storage } });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

describe("export session storage", () => {
  it("keeps the attach token for seven days", () => {
    saveExportSession("RX-1", "token", 1000);
    assert.deepEqual(loadExportSession(1000 + EXPORT_SESSION_TTL_MS - 1), {
      exportId: "RX-1",
      attachToken: "token",
      expiresAt: 1000 + EXPORT_SESSION_TTL_MS,
    });
  });

  it("drops an expired session", () => {
    saveExportSession("RX-1", "token", 1000);
    assert.equal(loadExportSession(1000 + EXPORT_SESSION_TTL_MS), null);
    assert.equal(store.size, 0);
  });

  it("clears the session when the report is already owned", () => {
    saveExportSession("RX-1", "token", 1000);
    saveExportSession("RX-2", null, 2000);
    assert.equal(loadExportSession(2000), null);
  });

  it("ignores corrupted data", () => {
    store.set("esg-studio:export-session", "{bad");
    assert.equal(loadExportSession(), null);
    clearExportSession();
    assert.equal(store.size, 0);
  });

  it("notifies subscribers when the session is cleared", () => {
    saveExportSession("RX-1", "token", 1000);
    let calls = 0;
    const unsubscribe = subscribeExportSession(() => {
      calls += 1;
    });
    clearExportSession();
    unsubscribe();
    clearExportSession();
    assert.equal(calls, 1);
  });
});
