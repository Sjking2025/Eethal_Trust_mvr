import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  createPhoneRecaptchaVerifier,
  db,
  googleProvider,
} from "./firebase";
import { mapFirebaseAuthError } from "./firebaseAuthErrors";
import { apiJson } from "./apiClient";
import { flushActiveSessionStorage } from "./storage";
import { StatusErrorPage, inferStatusCode } from "../components/StatusErrorPage";

const AuthContext = createContext({
  user: null,
  dbUser: null,
  authReady: false,
  sessionEpoch: 0,
  isAdmin: false,
  isStaff: false,
  isVerified: false,
  unclaimedCount: 0,
  donationsSyncVersion: 0,
  authModalOpen: false,
  authModalOptions: {},
  openAuthModal: () => {},
  closeAuthModal: () => {},
  signInGoogle: async () => ({ ok: false }),
  signInEmail: async () => ({ ok: false }),
  signUpEmail: async () => ({ ok: false }),
  resendVerificationEmail: async () => ({ ok: false }),
  sendPasswordReset: async () => ({ ok: false }),
  sendPhoneOtp: async () => ({ ok: false }),
  confirmPhoneOtp: async () => ({ ok: false }),
  refreshAuthUser: async () => ({ ok: false }),
  claimGuestDonations: async () => ({ ok: false }),
  signOutUser: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function normalizeIndianPhone(raw) {
  const trimmed = String(raw || "").trim();
  if (trimmed.startsWith("+")) {
    return `+${trimmed.slice(1).replace(/\D/g, "")}`;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return trimmed;
}

function isUserIdentityVerified(firebaseUser) {
  if (!firebaseUser) return false;
  if (firebaseUser.emailVerified) return true;
  return Boolean(firebaseUser.phoneNumber);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [dbUser, setDbUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isStaff, setIsStaff] = useState(false);
  const [unclaimedCount, setUnclaimedCount] = useState(0);
  const [donationsSyncVersion, setDonationsSyncVersion] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalOptions, setAuthModalOptions] = useState({});

  const recaptchaRef = useRef(null);
  const prevUidRef = useRef(null);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore already-cleared widget
      }
      recaptchaRef.current = null;
    }
  }, []);

  const syncBackendSession = useCallback(async (firebaseUser, method = "POST") => {
    if (!firebaseUser) {
      setDbUser(null);
      setIsAdmin(false);
      setIsStaff(false);
      setUnclaimedCount(0);
      return null;
    }

    const emailLower = (firebaseUser.email || "").toLowerCase();
    const bootstrapped =
      Boolean(firebaseUser.emailVerified) && emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

    try {
      const res = await apiJson("/api/v1/auth/session", {
        method,
      });
      const payload = res?.data;
      if (payload?.user) {
        setDbUser(payload.user);
        setIsAdmin(Boolean(payload.user.isAdmin || bootstrapped));
        setIsStaff(Boolean(payload.user.isStaff || bootstrapped));
        setUnclaimedCount(Number(payload.unclaimedCount || 0));
        return payload;
      }
    } catch (syncError) {
      console.warn(
        "[auth] Backend session sync unavailable, falling back to role check:",
        syncError instanceof Error ? syncError.message : syncError
      );
    }

    if (bootstrapped) {
      setIsAdmin(true);
      setIsStaff(true);
      return null;
    }

    try {
      const uidSnap = await getDoc(doc(db, "admins", firebaseUser.uid));
      if (uidSnap.exists() && firebaseUser.emailVerified) {
        setIsAdmin(true);
        setIsStaff(true);
        return null;
      }
      if (firebaseUser.email && firebaseUser.emailVerified) {
        const emailSnap = await getDoc(doc(db, "admins", emailLower));
        const allowed = emailSnap.exists();
        setIsAdmin(allowed);
        setIsStaff(allowed);
        return null;
      }
    } catch (lookupError) {
      console.warn(
        "[auth] Firestore admin fallback lookup failed:",
        lookupError instanceof Error ? lookupError.message : lookupError
      );
    }

    setIsAdmin(false);
    setIsStaff(false);
    return null;
  }, []);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      console.warn("[auth] Redirect sign-in completion failed:", err?.code || err?.message || err);
    });

    let active = true;
    const unsub = onIdTokenChanged(auth, async (nextUser) => {
      if (!active) return;
      const prevUid = prevUidRef.current;

      if (!nextUser) {
        if (prevUid !== null) {
          flushActiveSessionStorage();
          setSessionEpoch((prev) => prev + 1);
        }
        prevUidRef.current = null;
        setUser(null);
        setDbUser(null);
        setIsAdmin(false);
        setIsStaff(false);
        setUnclaimedCount(0);
        setAuthReady(true);
        return;
      }

      if (prevUid !== null && prevUid !== nextUser.uid) {
        flushActiveSessionStorage();
        setSessionEpoch((prev) => prev + 1);
      }
      prevUidRef.current = nextUser.uid;
      setUser(nextUser);

      await syncBackendSession(nextUser, "POST");
      if (active) {
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      clearRecaptcha();
      unsub();
    };
  }, [clearRecaptcha, syncBackendSession]);

  const openAuthModal = useCallback((options = {}) => {
    setAuthModalOptions(options);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    clearRecaptcha();
    setAuthModalOpen(false);
    setAuthModalOptions({});
  }, [clearRecaptcha]);

  const signInGoogle = useCallback(async ({ useRedirect = false } = {}) => {
    try {
      if (useRedirect) {
        await signInWithRedirect(auth, googleProvider);
        return { ok: true, status: "redirecting" };
      }
      const cred = await signInWithPopup(auth, googleProvider);
      return { ok: true, status: "signed_in", user: cred.user };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, []);

  const signInEmail = useCallback(async (email, password) => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const needsVerification = !cred.user.emailVerified;
      return {
        ok: true,
        status: needsVerification ? "unverified" : "signed_in",
        needsVerification,
        user: cred.user,
      };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, []);

  const signUpEmail = useCallback(async (email, password, displayName = "") => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmedName = displayName.trim();
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName }).catch((profileErr) => {
          console.warn("[auth] Display name update failed:", profileErr?.message || profileErr);
        });
      }
      await sendEmailVerification(cred.user).catch((verifyErr) => {
        console.warn("[auth] Verification email dispatch failed:", verifyErr?.code || verifyErr?.message || verifyErr);
      });
      await cred.user.getIdToken(true);
      return {
        ok: true,
        status: "unverified",
        needsVerification: !cred.user.emailVerified,
        user: cred.user,
      };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) {
      return { ok: false, status: "error", message: "Sign in first to verify email." };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true, status: "sent" };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true, status: "sent" };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, []);

  const sendPhoneOtp = useCallback(
    async (rawPhone, containerElement) => {
      const formattedPhone = normalizeIndianPhone(rawPhone);
      if (!/^\+[1-9]\d{9,14}$/.test(formattedPhone)) {
        return mapFirebaseAuthError({ code: "auth/invalid-phone-number" });
      }
      try {
        clearRecaptcha();
        const verifier = createPhoneRecaptchaVerifier(
          containerElement || "auth-recaptcha-container"
        );
        recaptchaRef.current = verifier;
        const confirmationResult = await signInWithPhoneNumber(
          auth,
          formattedPhone,
          verifier
        );
        return {
          ok: true,
          status: "otp_sent",
          phoneNumber: formattedPhone,
          confirmationResult,
        };
      } catch (error) {
        clearRecaptcha();
        return mapFirebaseAuthError(error);
      }
    },
    [clearRecaptcha]
  );

  const confirmPhoneOtp = useCallback(
    async (confirmationResult, otpCode) => {
      const cleanCode = String(otpCode || "").replace(/\D/g, "");
      if (cleanCode.length !== 6) {
        return mapFirebaseAuthError({ code: "auth/invalid-verification-code" });
      }
      try {
        const cred = await confirmationResult.confirm(cleanCode);
        clearRecaptcha();
        return { ok: true, status: "signed_in", user: cred.user };
      } catch (error) {
        return mapFirebaseAuthError(error);
      }
    },
    [clearRecaptcha]
  );

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) {
      return { ok: false, status: "error", message: "Not signed in." };
    }
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      await syncBackendSession(refreshed, "POST");
      const verified = isUserIdentityVerified(refreshed);
      return { ok: true, status: verified ? "verified" : "unverified", isVerified: verified };
    } catch (error) {
      return mapFirebaseAuthError(error);
    }
  }, [syncBackendSession]);

  const claimGuestDonations = useCallback(async () => {
    try {
      const res = await apiJson("/api/v1/auth/claim-donations", {
        method: "POST",
        body: JSON.stringify({ source: "manual" }),
      });
      const data = res?.data ?? {};
      setUnclaimedCount(0);
      setDonationsSyncVersion((prev) => prev + 1);
      return {
        ok: true,
        claimedDonations: Number(data.claimedDonations || 0),
        claimedEnquiries: Number(data.claimedEnquiries || 0),
      };
    } catch (error) {
      return {
        ok: false,
        status: "error",
        code: error?.code,
        message: error?.message || "Unable to claim receipts right now.",
      };
    }
  }, []);

  const signOutUser = useCallback(async () => {
    clearRecaptcha();
    flushActiveSessionStorage();
    prevUidRef.current = null;
    setUser(null);
    setDbUser(null);
    setIsAdmin(false);
    setIsStaff(false);
    setUnclaimedCount(0);
    setAuthModalOpen(false);
    setAuthModalOptions({});
    setSessionEpoch((prev) => prev + 1);
    await signOut(auth);
  }, [clearRecaptcha]);

  const isVerified = isUserIdentityVerified(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        dbUser,
        authReady,
        sessionEpoch,
        isAdmin,
        isStaff,
        isVerified,
        unclaimedCount,
        donationsSyncVersion,
        authModalOpen,
        authModalOptions,
        openAuthModal,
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "", statusCode: 500 };
  }
  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
      statusCode: inferStatusCode(error),
    };
  }
  componentDidCatch(error) {
    console.error("Application ErrorBoundary:", error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <StatusErrorPage
          code={this.state.statusCode}
          errorMessage={this.state.message}
          standalone
          onRetry={() => window.location.reload()}
        />
      );
    }
    return this.props.children;
  }
}
