import React from "react";
import { Lock, LogOut, ShieldAlert } from "lucide-react";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";

/**
 * Reusable bilingual authentication gate displayed before any online or direct
 * donation submission until the donor holds a verified identity session.
 *
 * @nist ia-2 "Identification and authentication"
 * @nist ac-3 "Access enforcement"
 */
export function DonationAuthGate({ compact = false }) {
  const { user, authReady, isVerified, openAuthModal, signOutUser } = useAuth();
  const { lang } = useLang();
  const isTa = lang === "ta";

  if (!authReady) {
    return (
      <div className="donation-auth-gate" aria-busy="true" role="status">
        <span className="kicker">
          {isTa ? "உங்கள் கணக்கு நிலை சரிபார்க்கப்படுகிறது…" : "Checking session verification…"}
        </span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="donation-auth-gate" role="region" aria-label={isTa ? "நன்கொடை உள்நுழைவு" : "Donor sign in required"}>
        <div className="flex-row" style={{ gap: 10 }}>
          <Lock size={18} aria-hidden="true" style={{ color: "var(--forest-accent)", flexShrink: 0 }} />
          <strong style={{ fontSize: compact ? 14 : 15.5 }}>
            {isTa ? "நன்கொடை அளிக்க உள்நுழையவும்" : "Sign in required to make a donation"}
          </strong>
        </div>
        <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.55 }}>
          {isTa
            ? "80G வரி ரசீதுகள், பாதுகாப்பான நன்கொடைப் பதிவு மற்றும் குழந்தை ஆதரவு முன்னேற்றத் தகவல்களைப் பெற Google, மின்னஞ்சல் அல்லது Phone OTP மூலம் உள்நுழையவும்."
            : "Sign in with Google, Email, or Phone OTP to unlock secure contributions, Section 80G tax receipts, and verified impact updates on your sponsorship."}
        </p>
        <div className="flex-row" style={{ gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            aria-haspopup="dialog"
            onClick={() => openAuthModal()}
          >
            {isTa ? "தொடர உள்நுழைக" : "Sign in to Donate"}
          </button>
        </div>
      </div>
    );
  }

  if (!isVerified) {
    return (
      <div className="donation-auth-gate" role="alert">
        <div className="flex-row" style={{ gap: 10 }}>
          <ShieldAlert size={18} aria-hidden="true" style={{ color: "var(--terracotta)", flexShrink: 0 }} />
          <strong style={{ fontSize: compact ? 14 : 15.5 }}>
            {isTa ? "மின்னஞ்சல் சரிபார்ப்பு தேவை" : "Verify your email to donate"}
          </strong>
        </div>
        <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.55 }}>
          {isTa
            ? `${user.email} முகவரிக்கு அனுப்பப்பட்ட இணைப்பைத் தட்டி சரிபார்க்கவும் — அல்லது Google / Phone OTP மூலம் உள்நுழையவும்.`
            : `Please verify ${user.email || "your account"} (or sign in via Google / Phone OTP) before making a contribution or generating an 80G receipt.`}
        </p>
        <div className="flex-row" style={{ gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openAuthModal({ tab: "email" })}
          >
            {isTa ? "மின்னஞ்சலைச் சரிபார்க்கவும்" : "Verify Email"}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={signOutUser}
          >
            <LogOut size={14} aria-hidden="true" />
            {isTa ? "கணக்கு மாற்று" : "Switch Account"}
          </button>
        </div>
      </div>
    );
  }

  return null;
}
