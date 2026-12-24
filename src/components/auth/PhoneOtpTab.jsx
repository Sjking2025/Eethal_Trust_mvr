import React from "react";
import { Phone } from "lucide-react";

export function PhoneOtpTab({
  copy,
  recaptchaRef,
  confirmationResult,
  sentPhone,
  phoneInput,
  setPhoneInput,
  otpInput,
  setOtpInput,
  busy,
  onSendOtp,
  onVerifyOtp,
  onChangePhone,
}) {
  return (
    <div className="stack-sm">
      <div ref={recaptchaRef} id="auth-recaptcha-container" />
      {!confirmationResult ? (
        <form className="stack-sm" onSubmit={onSendOtp} noValidate>
          <div className="field-group">
            <label htmlFor="auth-phone" className="field-label">
              {copy.phoneLabel}
            </label>
            <input
              id="auth-phone"
              type="tel"
              className="input tabular"
              required
              aria-required="true"
              placeholder="+91 98765 43210"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              autoComplete="tel"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Phone size={15} aria-hidden="true" /> {copy.sendOtpBtn}
          </button>
        </form>
      ) : (
        <form className="stack-sm" onSubmit={onVerifyOtp} noValidate>
          <div className="field-group">
            <label htmlFor="auth-otp" className="field-label">
              {copy.otpLabel} <strong className="tabular">{sentPhone}</strong>
            </label>
            <input
              id="auth-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              aria-required="true"
              className="input tabular"
              placeholder="123456"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              autoComplete="one-time-code"
            />
          </div>
          <div className="flex-between" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busy}
              onClick={onChangePhone}
            >
              {copy.changePhone}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {copy.verifyOtpBtn}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
