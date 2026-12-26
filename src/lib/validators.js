import {
  digitsOnly,
  findCountryByCode,
  formatE164Phone,
  INDIA_COUNTRY,
} from "../data/countryDialCodes.ts";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PAN_REGEX = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const UTR_FORMAT_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_/]{5,39}$/;
export const SYNTHETIC_REF_REGEX = /^(UPI|NEFT|WIRE|ANK)-[A-Z0-9]{4,10}$/i;

export function isValidEmail(value) {
  return EMAIL_REGEX.test(String(value || "").trim());
}

export function isValidPhoneDigits(value, minDigits = 8, maxDigits = 15) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= minDigits && digits.length <= maxDigits;
}

/**
 * Validates Indian mobile numbers (10 national digits starting 6-9,
 * optionally prefixed with +91 or leading 0).
 */
export function isValidIndianMobile(value) {
  let digits = digitsOnly(value);
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  return INDIAN_MOBILE_REGEX.test(digits);
}

/**
 * Validates national phone digits for a specific donor country alongside the
 * E.164 8-15 total digit boundary required by the backend API.
 */
export function isValidCountryPhone(countryCode, localNumber) {
  const cleanCode = String(countryCode || "").trim().toUpperCase();
  const country = cleanCode === "IN" ? INDIA_COUNTRY : findCountryByCode(cleanCode);
  if (country.code === "IN") {
    return isValidIndianMobile(localNumber);
  }
  const raw = String(localNumber || "").trim();
  const dialDigits = digitsOnly(country.dialCode);
  let national = digitsOnly(raw);
  if (raw.startsWith("+") && dialDigits && national.startsWith(dialDigits)) {
    national = national.slice(dialDigits.length);
  } else if (dialDigits) {
    national = national.replace(/^0+/, "");
  }
  if (national.length < country.minDigits || national.length > country.maxDigits) {
    return false;
  }
  const e164 = formatE164Phone(country.dialCode, localNumber);
  return isValidPhoneDigits(e164, 8, 15);
}

export function isValidPan(value) {
  return PAN_REGEX.test(String(value || "").trim());
}

export function isSyntheticPaymentRef(value) {
  return SYNTHETIC_REF_REGEX.test(String(value || "").trim());
}

export function isValidUtr(value) {
  const clean = String(value || "").trim();
  return (
    clean.length >= 6 &&
    UTR_FORMAT_REGEX.test(clean) &&
    !SYNTHETIC_REF_REGEX.test(clean)
  );
}
