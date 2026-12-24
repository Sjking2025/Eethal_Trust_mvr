import { describe, expect, it } from "vitest";
import {
  isSyntheticPaymentRef,
  isValidEmail,
  isValidPan,
  isValidPhoneDigits,
  isValidUtr,
} from "../src/lib/validators.js";

describe("Shared Client Validators", () => {
  it("validates email addresses accurately", () => {
    expect(isValidEmail("donor@eethal.org")).toBe(true);
    expect(isValidEmail("bad-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
  });

  it("validates phone digit counts (8..15)", () => {
    expect(isValidPhoneDigits("+91 98200 12345")).toBe(true);
    expect(isValidPhoneDigits("1234567")).toBe(false);
  });

  it("validates Indian PAN format", () => {
    expect(isValidPan("ABCDE1234F")).toBe(true);
    expect(isValidPan("INVALID")).toBe(false);
  });

  it("validates UTR format and rejects synthetic prefixes", () => {
    expect(isValidUtr("435812349876")).toBe(true);
    expect(isValidUtr("IDIBN26356412345")).toBe(true);
    expect(isValidUtr("12345")).toBe(false);
    expect(isSyntheticPaymentRef("UPI-VXIPLS")).toBe(true);
    expect(isValidUtr("UPI-VXIPLS")).toBe(false);
  });
});
