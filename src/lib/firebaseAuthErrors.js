const AUTH_ERROR_MAP = {
  "auth/popup-closed-by-user": {
    status: "cancelled",
    message: "Sign-in was cancelled before finishing.",
    messageTa: "உள்நுழைவு முடியும் முன் ரத்து செய்யப்பட்டது.",
  },
  "auth/cancelled-popup-request": {
    status: "cancelled",
    message: "Sign-in request was cancelled.",
    messageTa: "உள்நுழைவு கோரிக்கை ரத்து செய்யப்பட்டது.",
  },
  "auth/popup-blocked": {
    status: "blocked",
    message: "Pop-up was blocked by your browser. Allow pop-ups or use redirect sign-in below.",
    messageTa: "உலாவியில் பாப்-அப் தடுக்கப்பட்டது. பாப்-அப் அனுமதித்து மீண்டும் முயலவும் அல்லது திருப்பு வழி உள்நுழைவைப் பயன்படுத்தவும்.",
  },
  "auth/unauthorized-domain": {
    status: "error",
    message: "This domain is not yet added to Firebase Authorized Domains.",
    messageTa: "இந்த இணைய முகவரி Firebase அங்கீகரிக்கப்பட்ட பட்டியலில் இல்லை.",
  },
  "auth/invalid-credential": {
    status: "error",
    message: "Incorrect email or password. Please check and try again.",
    messageTa: "தவறான மின்னஞ்சல் அல்லது கடவுச்சொல். சரிபார்த்து மீண்டும் முயலவும்.",
  },
  "auth/wrong-password": {
    status: "error",
    message: "Incorrect password. Please try again or reset your password.",
    messageTa: "கடவுச்சொல் தவறானது. மீண்டும் முயலவும் அல்லது கடவுச்சொல்லை மீட்டமைக்கவும்.",
  },
  "auth/user-not-found": {
    status: "error",
    message: "No account found with this email. Switch to Create Account to register.",
    messageTa: "இந்த மின்னஞ்சலில் கணக்கு இல்லை. புதிய கணக்கு உருவாக்கவும்.",
  },
  "auth/email-already-in-use": {
    status: "error",
    message: "An account with this email already exists. Please sign in instead.",
    messageTa: "இந்த மின்னஞ்சலில் ஏற்கனவே கணக்கு உள்ளது. உள்நுழையவும்.",
  },
  "auth/weak-password": {
    status: "error",
    message: "Use a stronger password (at least 8 characters recommended).",
    messageTa: "குறைந்தது 8 எழுத்துகள் கொண்ட வலுவான கடவுச்சொல்லைப் பயன்படுத்தவும்.",
  },
  "auth/invalid-email": {
    status: "error",
    message: "Please enter a valid email address.",
    messageTa: "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.",
  },
  "auth/too-many-requests": {
    status: "rate_limited",
    message: "Too many sign-in attempts. Please wait a few minutes and try again.",
    messageTa: "அதிக முறை முயற்சி செய்யப்பட்டது. சில நிமிடங்கள் கழித்து முயலவும்.",
  },
  "auth/invalid-phone-number": {
    status: "error",
    message: "Enter a valid phone number with country code (e.g., +91 98765 43210).",
    messageTa: "நாட்டுக் குறியீட்டுடன் சரியான தொலைபேசி எண்ணை உள்ளிடவும் (+91...).",
  },
  "auth/missing-phone-number": {
    status: "error",
    message: "Please enter your mobile number first.",
    messageTa: "முதலில் உங்கள் தொலைபேசி எண்ணை உள்ளிடவும்.",
  },
  "auth/invalid-verification-code": {
    status: "error",
    message: "Incorrect 6-digit OTP code. Please check and try again.",
    messageTa: "தவறான 6 இலக்க OTP குறியீடு. சரிபார்த்து மீண்டும் முயலவும்.",
  },
  "auth/code-expired": {
    status: "error",
    message: "This OTP has expired. Please request a new code.",
    messageTa: "OTP காலாவதியாகிவிட்டது. புதிய குறியீட்டைப் பெறவும்.",
  },
  "auth/captcha-check-failed": {
    status: "error",
    message: "Security verification could not complete. Please retry.",
    messageTa: "பாதுகாப்பு சரிபார்ப்பு தோல்வியடைந்தது. மீண்டும் முயலவும்.",
  },
  "auth/account-exists-with-different-credential": {
    status: "error",
    message: "An account already exists with this email using a different sign-in method (such as Google).",
    messageTa: "இந்த மின்னஞ்சலில் வேறு உள்நுழைவு முறையில் (Google போன்ற) ஏற்கனவே கணக்கு உள்ளது.",
  },
  "auth/operation-not-allowed": {
    status: "error",
    message: "This sign-in provider is not enabled yet in the Firebase Console.",
    messageTa: "இந்த உள்நுழைவு முறை இன்னும் Firebase அமைப்பில் இயக்கப்படவில்லை.",
  },
  "auth/network-request-failed": {
    status: "error",
    message: "Network issue while contacting Firebase Auth. Check your connection.",
    messageTa: "இணைய இணைப்புச் சிக்கல். உங்கள் இணையத்தைச் சரிபார்த்து மீண்டும் முயலவும்.",
  },
};

export function mapFirebaseAuthError(error, lang = "en") {
  const code = typeof error?.code === "string" ? error.code : "";
  const matched = AUTH_ERROR_MAP[code];
  if (matched) {
    return {
      ok: false,
      status: matched.status,
      code,
      message: lang === "ta" ? matched.messageTa : matched.message,
      messageTa: matched.messageTa,
      messageEn: matched.message,
    };
  }

  return {
    ok: false,
    status: "error",
    code: code || "auth/unknown",
    message:
      lang === "ta"
        ? "தற்போது உள்நுழைய முடியவில்லை. மீண்டும் முயலவும்."
        : "Unable to sign in right now. Please try again.",
    messageEn: "Unable to sign in right now. Please try again.",
    messageTa: "தற்போது உள்நுழைய முடியவில்லை. மீண்டும் முயலவும்.",
  };
}
