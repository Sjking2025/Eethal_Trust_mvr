import React from "react";
import {
  findCountryByCode,
  INDIA_COUNTRY,
  INTERNATIONAL_COUNTRIES,
} from "../data/countryDialCodes.ts";
import { EditorialSelect } from "./EditorialSelect";

/**
 * Currency-aware phone number field pairing either a locked India (+91)
 * domestic badge on INR or a selectable international country dial-code
 * dropdown on USD, with WCAG 2.2 AA labels and error linking.
 */
export function DonorPhoneField({
  id,
  currency = "INR",
  countryCode = "US",
  localPhone = "",
  onCountryChange,
  onLocalPhoneChange,
  error = "",
  isTa = false,
}) {
  const isUsd = currency === "USD";
  const activeCountry = isUsd ? findCountryByCode(countryCode) : INDIA_COUNTRY;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? `${errorId} ${hintId}` : hintId;

  const countryOptions = INTERNATIONAL_COUNTRIES.map((c) => ({
    value: c.code,
    label: c.code === "OTHER" ? "Intl (+)" : `${c.code} (${c.dialCode})`,
    hint: isTa ? c.nameTa : c.nameEn,
  }));

  return (
    <div className="field-group">
      <label htmlFor={id} className="field-label">
        {isUsd
          ? isTa
            ? "சர்வதேச WhatsApp / தொலைபேசி"
            : "International WhatsApp / Phone"
          : isTa
            ? "இந்திய மொபைல் / WhatsApp (+91)"
            : "Indian Mobile / WhatsApp (+91)"}{" "}
        <span aria-hidden="true">*</span>
      </label>

      <div className={`phone-composite${isUsd ? " is-intl" : ""}`}>
        {isUsd ? (
          <EditorialSelect
            id={`${id}-country`}
            value={activeCountry.code}
            onChange={(nextCode) => onCountryChange?.(nextCode)}
            options={countryOptions}
            ariaLabel={isTa ? "நாட்டுக் குறியீடு" : "Country dial code"}
            className="phone-country-select"
          />
        ) : (
          <span
            className="phone-dial-fixed tabular"
            aria-label={isTa ? "இந்தியக் குறியீடு +91" : "India dial code +91"}
          >
            IN +91
          </span>
        )}

        <input
          id={id}
          type="tel"
          inputMode="tel"
          required
          aria-required="true"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="input tabular phone-local-input"
          autoComplete={isUsd ? "tel" : "tel-national"}
          placeholder={activeCountry.placeholder}
          value={localPhone}
          onChange={(e) => onLocalPhoneChange?.(e.target.value)}
        />
      </div>

      <span id={hintId} className="field-hint">
        {isUsd
          ? activeCountry.code === "OTHER"
            ? isTa
              ? "நாட்டுக் குறியீட்டுடன் முழு எண்ணையும் உள்ளிடவும் (எ.கா. +81 90 1234 5678)."
              : "Include full country dial code + number (e.g. +81 90 1234 5678)."
            : isTa
              ? `${activeCountry.nameTa} (${activeCountry.dialCode}) உள்ளூர் இலக்கங்களை உள்ளிடவும்.`
              : `Enter ${activeCountry.nameEn} local digits (${activeCountry.dialCode} added automatically).`
          : isTa
            ? "10 இலக்க இந்திய மொபைல் எண் (எ.கா. 98400 12345)."
            : "10-digit Indian mobile number (+91 applied automatically)."}
      </span>

      {error && (
        <span id={errorId} className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
