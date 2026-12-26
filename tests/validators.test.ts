import { describe, expect, it } from "vitest";
import {
  extractLocalPhoneAndCountry,
  formatE164Phone,
} from "../src/data/countryDialCodes.ts";
import {
  isSyntheticPaymentRef,
  isValidCountryPhone,
  isValidEmail,
  isValidIndianMobile,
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

  it("validates Indian mobile (+91) vs international USD country phones", () => {
    expect(isValidIndianMobile("98400 12345")).toBe(true);
    expect(isValidIndianMobile("+91 98400 12345")).toBe(true);
    expect(isValidIndianMobile("1234567890")).toBe(false); // must start 6-9
    expect(isValidIndianMobile("984001234")).toBe(false); // 9 digits invalid for India

    expect(isValidCountryPhone("US", "415 555 0192")).toBe(true);
    expect(isValidCountryPhone("SG", "9123 4567")).toBe(true);
    expect(isValidCountryPhone("SG", "9123456")).toBe(false);

    expect(formatE164Phone("+91", "98400 12345")).toBe("+919840012345");
    expect(formatE164Phone("+65", "9123 4567")).toBe("+6591234567");
    expect(extractLocalPhoneAndCountry("+6591234567", "USD")).toEqual({
      countryCode: "SG",
      dialCode: "+65",
      localNumber: "91234567",
    });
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
