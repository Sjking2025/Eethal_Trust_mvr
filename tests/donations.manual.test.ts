import { describe, expect, it } from "vitest";
import { manualDonationSchema } from "../src/lib/donationValidation.ts";

describe("Manual QR / Bank / FCRA Donation Validation", () => {
  const validUpiPayload = {
    receiptNo: "AST/2026-27/1234",
    paymentRef: "435812349876",
    donorName: "Meena Sundaram",
    email: "meena@example.org",
    phone: "+91 98200 12345",
    pan: "ABCDE1234F",
    city: "",
    currency: "INR",
    amount: 1850,
    frequency: "once",
    fundId: "general",
    fundLabel: "Where Needed Most",
    modeLabel: "Direct UPI Transfer (QR / VPA)",
  };

  it("accepts a complete UPI QR donation with valid 12-digit UTR and optional PAN", () => {
    const parsed = manualDonationSchema.parse({ ...validUpiPayload, pan: "" });
    expect(parsed.paymentRef).toBe("435812349876");
    expect(parsed.pan).toBe("");
  });

  it("rejects missing or short UTR references", () => {
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, paymentRef: "" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, paymentRef: "12345" })
    ).toThrow();
  });

  it("rejects auto-generated placeholder prefixes like UPI-ABCDEF or ANK-123456", () => {
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, paymentRef: "UPI-VXIPLS" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, paymentRef: "NEFT-ABC123" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, paymentRef: "ANK-998877" })
    ).toThrow();
  });

  it("requires Country / City for FCRA USD transfers and validates PAN format for INR", () => {
    expect(() =>
      manualDonationSchema.parse({
        ...validUpiPayload,
        currency: "USD",
        amount: 25,
        city: "",
        paymentRef: "SBININBB2612098",
      })
    ).toThrow();

    const fcra = manualDonationSchema.parse({
      ...validUpiPayload,
      currency: "USD",
      amount: 25,
      phone: "+6591234567",
      countryCode: "SG",
      city: "Singapore",
      pan: "",
      paymentRef: "SBININBB2612098",
      modeLabel: "FCRA International Wire (SWIFT)",
    });
    expect(fcra.city).toBe("Singapore");
    expect(fcra.phone).toBe("+6591234567");

    // Reject invalid 9-digit Indian mobile on INR
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, phone: "+91982001234" })
    ).toThrow();

    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, pan: "INVALIDPAN" })
    ).toThrow();
  });

  it("rejects missing mandatory donor name, email, phone, or under-minimum amount", () => {
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, donorName: "A" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, email: "bad-email" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, phone: "12345" })
    ).toThrow();
    expect(() =>
      manualDonationSchema.parse({ ...validUpiPayload, amount: 50 })
    ).toThrow();
  });
});
