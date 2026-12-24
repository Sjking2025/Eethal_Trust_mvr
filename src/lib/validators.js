export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PAN_REGEX = /^[A-Za-z]{5}\d{4}[A-Za-z]$/;
export const UTR_FORMAT_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-_/]{5,39}$/;
export const SYNTHETIC_REF_REGEX = /^(UPI|NEFT|WIRE|ANK)-[A-Z0-9]{4,10}$/i;

export function isValidEmail(value) {
  return EMAIL_REGEX.test(String(value || "").trim());
}

export function isValidPhoneDigits(value, minDigits = 8, maxDigits = 15) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= minDigits && digits.length <= maxDigits;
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
