export interface DonorCountry {
  readonly code: string;
  readonly dialCode: string;
  readonly nameEn: string;
  readonly nameTa: string;
  readonly minDigits: number;
  readonly maxDigits: number;
  readonly placeholder: string;
}

export const INDIA_COUNTRY: DonorCountry = {
  code: "IN",
  dialCode: "+91",
  nameEn: "India",
  nameTa: "இந்தியா",
  minDigits: 10,
  maxDigits: 10,
  placeholder: "98400 12345",
};

export const INTERNATIONAL_COUNTRIES: readonly DonorCountry[] = [
  {
    code: "US",
    dialCode: "+1",
    nameEn: "United States",
    nameTa: "அமெரிக்கா",
    minDigits: 10,
    maxDigits: 10,
    placeholder: "415 555 0192",
  },
  {
    code: "GB",
    dialCode: "+44",
    nameEn: "United Kingdom",
    nameTa: "இங்கிலாந்து",
    minDigits: 10,
    maxDigits: 10,
    placeholder: "7700 900123",
  },
  {
    code: "SG",
    dialCode: "+65",
    nameEn: "Singapore",
    nameTa: "சிங்கப்பூர்",
    minDigits: 8,
    maxDigits: 8,
    placeholder: "9123 4567",
  },
  {
    code: "AE",
    dialCode: "+971",
    nameEn: "United Arab Emirates",
    nameTa: "ஐக்கிய அரபு அமீரகம்",
    minDigits: 9,
    maxDigits: 9,
    placeholder: "50 123 4567",
  },
  {
    code: "MY",
    dialCode: "+60",
    nameEn: "Malaysia",
    nameTa: "மலேசியா",
    minDigits: 9,
    maxDigits: 10,
    placeholder: "12 345 6789",
  },
  {
    code: "AU",
    dialCode: "+61",
    nameEn: "Australia",
    nameTa: "ஆஸ்திரேலியா",
    minDigits: 9,
    maxDigits: 9,
    placeholder: "412 345 678",
  },
  {
    code: "CA",
    dialCode: "+1",
    nameEn: "Canada",
    nameTa: "கனடா",
    minDigits: 10,
    maxDigits: 10,
    placeholder: "416 555 0148",
  },
  {
    code: "DE",
    dialCode: "+49",
    nameEn: "Germany",
    nameTa: "ஜெர்மனி",
    minDigits: 10,
    maxDigits: 12,
    placeholder: "1512 3456789",
  },
  {
    code: "FR",
    dialCode: "+33",
    nameEn: "France",
    nameTa: "பிரான்ஸ்",
    minDigits: 9,
    maxDigits: 9,
    placeholder: "6 12 34 56 78",
  },
  {
    code: "LK",
    dialCode: "+94",
    nameEn: "Sri Lanka",
    nameTa: "இலங்கை",
    minDigits: 9,
    maxDigits: 9,
    placeholder: "71 234 5678",
  },
  {
    code: "OTHER",
    dialCode: "+",
    nameEn: "Other Country",
    nameTa: "பிற நாடுகள்",
    minDigits: 7,
    maxDigits: 15,
    placeholder: "+81 90 1234 5678",
  },
];

export const DONOR_COUNTRIES: readonly DonorCountry[] = [
  INDIA_COUNTRY,
  ...INTERNATIONAL_COUNTRIES,
];

const DEFAULT_INTL_COUNTRY: DonorCountry =
  INTERNATIONAL_COUNTRIES[0] ?? INDIA_COUNTRY;

export function findCountryByCode(code: string): DonorCountry {
  const normalized = String(code || "").trim().toUpperCase();
  const match = DONOR_COUNTRIES.find((c) => c.code === normalized);
  return match ?? DEFAULT_INTL_COUNTRY;
}

export function getDefaultCountryForCurrency(currency: "INR" | "USD"): DonorCountry {
  return currency === "USD" ? DEFAULT_INTL_COUNTRY : INDIA_COUNTRY;
}

export function digitsOnly(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

/**
 * Formats a country dial code and local phone digits into clean E.164 format.
 * Returns empty string if no local digits are supplied.
 */
export function formatE164Phone(dialCode: string, localNumber: string): string {
  const raw = String(localNumber || "").trim();
  const localDigits = digitsOnly(raw);
  if (!localDigits) return "";

  const dialDigits = digitsOnly(dialCode);
  if (!dialDigits) {
    // "Other Country" where donor enters full +CC number or raw digits
    return `+${localDigits.slice(0, 15)}`;
  }

  // Avoid doubling the dial code if user pasted +<dialCode>... into the local field
  const cleanLocal =
    raw.startsWith("+") && localDigits.startsWith(dialDigits)
      ? localDigits.slice(dialDigits.length)
      : localDigits.replace(/^0+/, "");

  const combined = `${dialDigits}${cleanLocal}`.slice(0, 15);
  return `+${combined}`;
}

export interface ParsedPhoneSelection {
  countryCode: string;
  dialCode: string;
  localNumber: string;
}

/**
 * Extracts matching country selector state and national digits from a raw or
 * Firebase-prefilled E.164 phone number without losing user input.
 */
export function extractLocalPhoneAndCountry(
  rawPhone: string,
  currency: "INR" | "USD"
): ParsedPhoneSelection {
  const trimmed = String(rawPhone || "").trim();
  const allDigits = digitsOnly(trimmed);

  if (currency === "INR") {
    let national = allDigits;
    if (national.length === 12 && national.startsWith("91")) {
      national = national.slice(2);
    } else if (national.length === 11 && national.startsWith("0")) {
      national = national.slice(1);
    }
    return {
      countryCode: INDIA_COUNTRY.code,
      dialCode: INDIA_COUNTRY.dialCode,
      localNumber: national,
    };
  }

  if (!trimmed) {
    return {
      countryCode: DEFAULT_INTL_COUNTRY.code,
      dialCode: DEFAULT_INTL_COUNTRY.dialCode,
      localNumber: "",
    };
  }

  if (trimmed.startsWith("+")) {
    // Match longest dial code first (+971 before +1, etc.)
    const byLongestDial = [...INTERNATIONAL_COUNTRIES]
      .filter((c) => digitsOnly(c.dialCode).length > 0)
      .sort((a, b) => digitsOnly(b.dialCode).length - digitsOnly(a.dialCode).length);

    for (const c of byLongestDial) {
      const codeDigits = digitsOnly(c.dialCode);
      if (allDigits.startsWith(codeDigits)) {
        return {
          countryCode: c.code,
          dialCode: c.dialCode,
          localNumber: allDigits.slice(codeDigits.length),
        };
      }
    }
    if (allDigits.startsWith("91") && allDigits.length > 10) {
      // Signed-in Indian user temporarily viewing USD form: keep fallback Other or US cleanly
      return {
        countryCode: "OTHER",
        dialCode: "+",
        localNumber: allDigits,
      };
    }
    return {
      countryCode: "OTHER",
      dialCode: "+",
      localNumber: allDigits,
    };
  }

  return {
    countryCode: DEFAULT_INTL_COUNTRY.code,
    dialCode: DEFAULT_INTL_COUNTRY.dialCode,
    localNumber: allDigits,
  };
}
