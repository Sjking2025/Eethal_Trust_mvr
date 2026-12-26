import React from "react";
import { KeyRound, Mail } from "lucide-react";

export function EmailAuthTab({
  copy,
  emailMode,
  setEmailMode,
  displayName,
  setDisplayName,
  email,
  setEmail,
  password,
  setPassword,
  busy,
  onClearFeedback,
  onSubmit,
}) {
  return (
    <form className="stack-sm" onSubmit={onSubmit} noValidate>
      <div className="flex-row" style={{ gap: 8 }}>
        {["signin", "signup"].map((modeKey) => (
          <button
            key={modeKey}
            type="button"
            className={`btn btn-sm ${emailMode === modeKey ? "btn-dark" : "btn-outline"}`}
            onClick={() => {
              setEmailMode(modeKey);
              onClearFeedback();
            }}
          >
            {copy.emailModes[modeKey]}
          </button>
        ))}
      </div>

      {emailMode === "signup" && (
        <div className="field-group">
          <label htmlFor="auth-name" className="field-label">
            {copy.fullName}
          </label>
          <input
            id="auth-name"
            type="text"
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="name"
          />
        </div>
      )}

      <div className="field-group">
        <label htmlFor="auth-email" className="field-label">
          {copy.emailLabel}
        </label>
        <input
          id="auth-email"
          type="email"
          className="input"
          required
          aria-required="true"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
      </div>

      {emailMode !== "reset" && (
        <div className="field-group">
          <label htmlFor="auth-password" className="field-label">
            {copy.passwordLabel}
          </label>
          <input
            id="auth-password"
            type="password"
            className="input"
            required
            aria-required="true"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={emailMode === "signup" ? "new-password" : "current-password"}
          />
        </div>
      )}

      <div className="flex-between" style={{ gap: 8, flexWrap: "wrap", marginTop: 4 }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() =>
            setEmailMode((prev) => (prev === "reset" ? "signin" : "reset"))
          }
        >
          <KeyRound size={13} aria-hidden="true" />
          {emailMode === "reset" ? copy.backToSignIn : copy.forgotLink}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Mail size={15} aria-hidden="true" />
          {emailMode === "signup"
            ? copy.signUpBtn
            : emailMode === "reset"
              ? copy.resetBtn
              : copy.signInBtn}
        </button>
      </div>
    </form>
  );
}
