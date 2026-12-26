import React, { useEffect, useRef, useState } from "react";
import { LogOut, Mail, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";
import { isValidEmail } from "../lib/validators";
import { useToast } from "./Shell";
import { EmailAuthTab } from "./auth/EmailAuthTab";
import { PhoneOtpTab } from "./auth/PhoneOtpTab";
import { VerifiedSessionCard } from "./auth/VerifiedSessionCard";

const AUTH_COPY = {
  en: {
    kicker: "Donor & Staff Account",
    title: "Sign in to Eethal Trust",
    sub: "Save 80G receipts, claim past guest contributions, or open Staff CMS.",
    tabs: { google: "Google", email: "Email", phone: "Phone OTP" },
    googleDesc: "Fastest one-click sign-in with verified Google identity.",
    googleBtn: "Continue with Google",
    googleRedirectBtn: "Try redirect sign-in instead",
    emailModes: { signin: "Sign in", signup: "Create account", reset: "Reset password" },
    fullName: "Full name",
    emailLabel: "Email address",
    passwordLabel: "Password",
    forgotLink: "Forgot password?",
    backToSignIn: "Back to sign in",
    signInBtn: "Sign in with email",
    signUpBtn: "Create account & send verification",
    resetBtn: "Send password reset link",
    phoneLabel: "Mobile number (India +91 or country code)",
    sendOtpBtn: "Send 6-digit OTP",
    otpLabel: "Enter 6-digit OTP sent to",
    verifyOtpBtn: "Verify OTP & sign in",
    changePhone: "Change number",
    verifyBannerTitle: "Verify your email to unlock receipts",
    verifyBannerBody: "We sent a confirmation link to",
    resendVerifyBtn: "Resend link",
    refreshVerifyBtn: "I verified — refresh",
    claimBannerTitle: "Unclaimed guest receipts found",
    claimBtn: "Claim receipts to my account",
    signedInAs: "Signed in as",
    verifiedBadge: "Verified",
    signOutBtn: "Sign out",
    doneBtn: "Continue",
  },
  ta: {
    kicker: "நன்கொடையாளர் & நிர்வாக கணக்கு",
    title: "ஈதல் அறக்கட்டளையில் உள்நுழைக",
    sub: "80G ரசீதுகளைச் சேமிக்கவும், முந்தைய நன்கொடைகளை இணைக்கவும் அல்லது நிர்வாகப் பக்கத்தைத் திறக்கவும்.",
    tabs: { google: "Google", email: "மின்னஞ்சல்", phone: "தொலைபேசி OTP" },
    googleDesc: "சரிபார்க்கப்பட்ட Google கணக்கு மூலம் விரைவான உள்நுழைவு.",
    googleBtn: "Google மூலம் தொடர்க",
    googleRedirectBtn: "பக்கத் திருப்பு வழியில் உள்நுழைக",
    emailModes: { signin: "உள்நுழைக", signup: "புதிய கணக்கு", reset: "கடவுச்சொல் மீட்பு" },
    fullName: "முழுப் பெயர்",
    emailLabel: "மின்னஞ்சல் முகவரி",
    passwordLabel: "கடவுச்சொல்",
    forgotLink: "கடவுச்சொல் மறந்துவிட்டதா?",
    backToSignIn: "உள்நுழைவுக்குத் திரும்புக",
    signInBtn: "மின்னஞ்சலில் உள்நுழைக",
    signUpBtn: "கணக்கு தொடங்கி சரிபார்ப்பு அனுப்பு",
    resetBtn: "மீட்டமைப்பு இணைப்பை அனுப்பு",
    phoneLabel: "கைபேசி எண் (இந்தியா +91 அல்லது நாட்டுக் குறியீடு)",
    sendOtpBtn: "6 இலக்க OTP அனுப்புக",
    otpLabel: "அனுப்பப்பட்ட 6 இலக்க OTP:",
    verifyOtpBtn: "OTP சரிபார்த்து உள்நுழைக",
    changePhone: "எண்ணை மாற்றுக",
    verifyBannerTitle: "ரசீதுகளைப் பெற மின்னஞ்சலைச் சரிபார்க்கவும்",
    verifyBannerBody: "உறுதிப்படுத்தல் இணைப்பு அனுப்பப்பட்டது:",
    resendVerifyBtn: "மீண்டும் அனுப்புக",
    refreshVerifyBtn: "சரிபார்த்துவிட்டேன் — புதுப்பி",
    claimBannerTitle: "இணைக்கப்படாத நன்கொடை ரசீதுகள் உள்ளன",
    claimBtn: "என் கணக்கில் ரசீதுகளை இணை",
    signedInAs: "உள்நுழைந்துள்ள கணக்கு",
    verifiedBadge: "சரிபார்க்கப்பட்டது",
    signOutBtn: "வெளியேறு",
    doneBtn: "தொடர்க",
  },
};

export function AuthModal() {
  const { lang } = useLang();
  const isTa = lang === "ta";
  const c = isTa ? AUTH_COPY.ta : AUTH_COPY.en;
  const showToast = useToast();

  const {
    user,
    sessionEpoch,
    isVerified,
    unclaimedCount,
    authModalOpen,
    authModalOptions,
    closeAuthModal,
    signInGoogle,
    signInEmail,
    signUpEmail,
    resendVerificationEmail,
    sendPasswordReset,
    sendPhoneOtp,
    confirmPhoneOtp,
    refreshAuthUser,
    claimGuestDonations,
    signOutUser,
  } = useAuth();

  const dialogRef = useRef(null);
  const recaptchaRef = useRef(null);

  const [providerTab, setProviderTab] = useState("google");
  const [emailMode, setEmailMode] = useState("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [sentPhone, setSentPhone] = useState("");
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (sessionEpoch === 0) return;
    setDisplayName("");
    setEmail("");
    setPassword("");
    setPhoneInput("");
    setOtpInput("");
    setConfirmationResult(null);
    setSentPhone("");
    setPopupBlocked(false);
    setFeedback(null);
    setEmailMode("signin");
  }, [sessionEpoch]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (authModalOpen && !dialog.open) {
      if (authModalOptions?.tab) setProviderTab(authModalOptions.tab);
      setFeedback(null);
      setPopupBlocked(false);
      dialog.showModal();
    } else if (!authModalOpen && dialog.open) {
      dialog.close();
    }
  }, [authModalOpen, authModalOptions]);

  useEffect(() => {
    if (!authModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (prevActive && typeof prevActive.focus === "function") {
        prevActive.focus();
      }
    };
  }, [authModalOpen]);

  function finishAuthSuccess() {
    if (typeof authModalOptions?.onAuthenticated === "function") {
      authModalOptions.onAuthenticated();
    }
    closeAuthModal();
  }

  function localizedMsg(res) {
    if (!res) return "";
    return isTa ? res.messageTa || res.message : res.messageEn || res.message;
  }

  async function handleGoogle(useRedirect = false) {
    setBusy(true);
    setFeedback(null);
    const res = await signInGoogle({ useRedirect });
    setBusy(false);
    if (res.ok) {
      if (!useRedirect) {
        showToast(isTa ? "Google மூலம் உள்நுழைந்துவிட்டீர்கள்" : "Signed in with Google");
        finishAuthSuccess();
      }
      return;
    }
    if (res.status === "blocked") {
      setPopupBlocked(true);
    }
    setFeedback({ type: res.status === "cancelled" ? "info" : "error", text: localizedMsg(res) });
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setFeedback(null);
    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setFeedback({
        type: "error",
        text: isTa ? "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்." : "Enter a valid email address.",
      });
      return;
    }

    if (emailMode === "reset") {
      setBusy(true);
      const res = await sendPasswordReset(cleanEmail);
      setBusy(false);
      if (res.ok) {
        setFeedback({
          type: "success",
          text: isTa
            ? `${cleanEmail} முகவரிக்கு கடவுச்சொல் மீட்பு இணைப்பு அனுப்பப்பட்டது.`
            : `Password reset link sent to ${cleanEmail}.`,
        });
        setEmailMode("signin");
      } else {
        setFeedback({ type: "error", text: localizedMsg(res) });
      }
      return;
    }

    if (password.length < 6) {
      setFeedback({
        type: "error",
        text: isTa
          ? "கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்."
          : "Password must be at least 6 characters.",
      });
      return;
    }

    setBusy(true);
    const res =
      emailMode === "signup"
        ? await signUpEmail(cleanEmail, password, displayName)
        : await signInEmail(cleanEmail, password);
    setBusy(false);

    if (!res.ok) {
      setFeedback({ type: "error", text: localizedMsg(res) });
      return;
    }
    if (res.needsVerification) {
      setFeedback({
        type: "info",
        text: isTa
          ? "உங்கள் மின்னஞ்சலுக்குச் சரிபார்ப்பு இணைப்பு அனுப்பப்பட்டுள்ளது."
          : "Verification link sent — verify your email to unlock receipts.",
      });
      return;
    }
    showToast(isTa ? "மின்னஞ்சல் மூலம் உள்நுழைந்துவிட்டீர்கள்" : "Signed in with email");
    finishAuthSuccess();
  }

  async function handleSendOtp(e) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await sendPhoneOtp(phoneInput, recaptchaRef.current);
    setBusy(false);
    if (res.ok) {
      setConfirmationResult(res.confirmationResult);
      setSentPhone(res.phoneNumber);
      setFeedback({
        type: "success",
        text: isTa
          ? `${res.phoneNumber} எண்ணிற்கு OTP அனுப்பப்பட்டது.`
          : `OTP sent to ${res.phoneNumber}.`,
      });
      return;
    }
    setFeedback({ type: "error", text: localizedMsg(res) });
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (!confirmationResult) return;
    setFeedback(null);
    setBusy(true);
    const res = await confirmPhoneOtp(confirmationResult, otpInput);
    setBusy(false);
    if (res.ok) {
      setConfirmationResult(null);
      setOtpInput("");
      showToast(isTa ? "தொலைபேசி எண் சரிபார்க்கப்பட்டது" : "Phone number verified & signed in");
      finishAuthSuccess();
      return;
    }
    setFeedback({ type: "error", text: localizedMsg(res) });
  }

  async function handleResendVerification() {
    setBusy(true);
    const res = await resendVerificationEmail();
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: "success", text: isTa ? "சரிபார்ப்பு இணைப்பு மீண்டும் அனுப்பப்பட்டது." : "Verification link re-sent." }
        : { type: "error", text: localizedMsg(res) }
    );
  }

  async function handleRefreshVerification() {
    setBusy(true);
    const res = await refreshAuthUser();
    setBusy(false);
    if (res.ok && res.isVerified) {
      showToast(isTa ? "மின்னஞ்சல் சரிபார்க்கப்பட்டது!" : "Email verified!");
      if (unclaimedCount === 0) finishAuthSuccess();
      return;
    }
    setFeedback(
      res.ok
        ? {
            type: "info",
            text: isTa
              ? "இன்னும் சரிபார்க்கப்படவில்லை. உங்கள் மின்னஞ்சல் இணைப்பைத் திறந்து மீண்டும் முயலவும்."
              : "Not verified yet — please click the link in your inbox, then refresh.",
          }
        : { type: "error", text: localizedMsg(res) }
    );
  }

  async function handleClaim() {
    setBusy(true);
    const res = await claimGuestDonations();
    setBusy(false);
    if (res.ok) {
      showToast(
        isTa
          ? `${res.claimedDonations} நன்கொடை ரசீது(கள்) உங்கள் கணக்கில் இணைக்கப்பட்டன`
          : `Claimed ${res.claimedDonations} guest receipt(s) to your account`
      );
      finishAuthSuccess();
      return;
    }
    setFeedback({ type: "error", text: res.message });
  }

  return (
    <dialog
      ref={dialogRef}
      className="auth-modal-dialog"
      aria-labelledby="auth-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        closeAuthModal();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) closeAuthModal();
      }}
    >
      <div className="auth-modal-shell">
        <div className="auth-modal-head">
          <div style={{ minWidth: 0, flex: 1 }}>
            <span className="kicker kicker-accent">{c.kicker}</span>
            <h2 id="auth-modal-title" className="h-section mt-2" style={{ fontSize: 24 }}>
              {c.title}
            </h2>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>{c.sub}</p>
          </div>
          <button
            type="button"
            className="drawer-close"
            style={{ flexShrink: 0 }}
            aria-label="Close sign in dialog"
            onClick={closeAuthModal}
          >
            <X size={18} />
          </button>
        </div>

        <div className="auth-modal-body stack-md">

        {user && !isVerified && (
          <div className="surface-ochre stack-sm" role="status" aria-live="polite">
            <div className="flex-row" style={{ fontWeight: 600, fontSize: 14 }}>
              <Mail size={16} aria-hidden="true" style={{ color: "var(--terracotta)" }} />
              {c.verifyBannerTitle}
            </div>
            <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>
              {c.verifyBannerBody} <strong>{user.email}</strong>
            </p>
            <div className="flex-row" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={handleRefreshVerification}>
                <RefreshCw size={14} aria-hidden="true" /> {c.refreshVerifyBtn}
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={handleResendVerification}>
                {c.resendVerifyBtn}
              </button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={signOutUser}>
                <LogOut size={14} aria-hidden="true" /> {c.signOutBtn}
              </button>
            </div>
          </div>
        )}

        {user && isVerified ? (
          <VerifiedSessionCard
            copy={c}
            user={user}
            unclaimedCount={unclaimedCount}
            busy={busy}
            onClaim={handleClaim}
            onSignOut={signOutUser}
            onDone={finishAuthSuccess}
          />
        ) : (
          <>
            <div className="segmented" role="tablist" aria-label="Authentication providers">
              {["google", "email", "phone"].map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={providerTab === key}
                  className={`seg-btn${providerTab === key ? " active" : ""}`}
                  onClick={() => {
                    setProviderTab(key);
                    setFeedback(null);
                  }}
                >
                  {c.tabs[key]}
                </button>
              ))}
            </div>

            {feedback && (
              <div
                className="surface-soft"
                role={feedback.type === "error" ? "alert" : "status"}
                aria-live="polite"
                style={{
                  padding: "10px 14px",
                  fontSize: 13,
                  borderLeft: `3px solid ${
                    feedback.type === "error" ? "var(--terracotta)" : "var(--forest-accent)"
                  }`,
                }}
              >
                {feedback.text}
              </div>
            )}

            {providerTab === "google" && (
              <div className="stack-sm">
                <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>
                  {c.googleDesc}
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => handleGoogle(false)}
                >
                  <ShieldCheck size={16} aria-hidden="true" /> {c.googleBtn}
                </button>
                {popupBlocked && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busy}
                    onClick={() => handleGoogle(true)}
                  >
                    {c.googleRedirectBtn}
                  </button>
                )}
              </div>
            )}

            {providerTab === "email" && (
              <EmailAuthTab
                copy={c}
                emailMode={emailMode}
                setEmailMode={setEmailMode}
                displayName={displayName}
                setDisplayName={setDisplayName}
                email={email}
                setEmail={setEmail}
                password={password}
                setPassword={setPassword}
                busy={busy}
                onClearFeedback={() => setFeedback(null)}
                onSubmit={handleEmailSubmit}
              />
            )}

            {providerTab === "phone" && (
              <PhoneOtpTab
                copy={c}
                recaptchaRef={recaptchaRef}
                confirmationResult={confirmationResult}
                sentPhone={sentPhone}
                phoneInput={phoneInput}
                setPhoneInput={setPhoneInput}
                otpInput={otpInput}
                setOtpInput={setOtpInput}
                busy={busy}
                onSendOtp={handleSendOtp}
                onVerifyOtp={handleVerifyOtp}
                onChangePhone={() => {
                  setConfirmationResult(null);
                  setOtpInput("");
                }}
              />
            )}
          </>
        )}
        </div>
      </div>
    </dialog>
  );
}
