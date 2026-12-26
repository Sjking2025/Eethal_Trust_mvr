import { afterEach, describe, expect, it } from "vitest";
import {
  flushActiveSessionStorage,
  getDonations,
  getEnquiries,
  saveDonation,
  saveEnquiry,
} from "../src/lib/storage.js";

function installMemoryStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: {
      ...mockStorage,
      clear: () => store.delete("__session__"),
    },
    configurable: true,
    writable: true,
  });

  return store;
}

describe("Active Session Flush on Logout", () => {
  afterEach(() => {
    delete (globalThis as Record<string, unknown>)["localStorage"];
    delete (globalThis as Record<string, unknown>)["sessionStorage"];
  });

  it("flushes donor receipts, enquiries, and emailForSignIn while preserving language prefs", () => {
    const store = installMemoryStorage();
    store.set("ankur_lang_v1", "ta");
    store.set("emailForSignIn", "donor@example.org");

    saveDonation({ receiptNo: "AST/2026-27/1234", paymentRef: "435812349876", amount: 1850 });
    saveEnquiry({ ticketId: "ENQ-54321", email: "donor@example.org" });
    expect(getDonations()).toHaveLength(1);
    expect(getEnquiries()).toHaveLength(1);

    flushActiveSessionStorage();

    expect(getDonations()).toEqual([]);
    expect(getEnquiries()).toEqual([]);
    expect(store.get("emailForSignIn")).toBeUndefined();
    expect(store.get("ankur_lang_v1")).toBe("ta");
  });
});
