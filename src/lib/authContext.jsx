import React, { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, googleProvider } from "./firebase";
import { StatusErrorPage, inferStatusCode } from "../components/StatusErrorPage";

const AuthContext = createContext({
  user: null,
  authReady: false,
  isAdmin: false,
  signInGoogle: async () => {},
  signOutUser: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
      ) {
        setIsAdmin(true);
        // Fire-and-forget atomic sync to Cloud SQL users table
        import("./apiClient")
          .then(({ apiJson }) => apiJson("/api/auth/me"))
          .catch(() => {});
        setAuthReady(true);
        return;
      }

      try {
        const { apiJson } = await import("./apiClient");
        const me = await apiJson("/api/auth/me");
        if (me && typeof me.isAdmin === "boolean") {
          setIsAdmin(me.isAdmin);
          setAuthReady(true);
          return;
        }
      } catch {
        // Gracefully fall back to Firestore admins check
      }

      try {
        const uidSnap = await getDoc(doc(db, "admins", nextUser.uid));
        if (uidSnap.exists() && nextUser.emailVerified) {
          setIsAdmin(true);
        } else if (nextUser.email && nextUser.emailVerified) {
          const emailSnap = await getDoc(doc(db, "admins", nextUser.email.toLowerCase()));
          setIsAdmin(emailSnap.exists());
        } else {
          setIsAdmin(false);
        }
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  async function signInGoogle() {
    try {
      await signInWithPopup(auth, googleProvider);
      return { ok: true, status: "signed_in" };
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        return { ok: false, status: "cancelled", message: "Sign-in cancelled." };
      }
      if (code === "auth/popup-blocked") {
        return {
          ok: false,
          status: "blocked",
          message: "Sign-in popup was blocked by your browser. Please allow popups and try again.",
        };
      }
      return {
        ok: false,
        status: "error",
        message: "Unable to sign in right now. Please try again.",
      };
    }
  }

  async function signOutUser() {
    await signOut(auth);
  }

  return (
    <AuthContext.Provider value={{ user, authReady, isAdmin, signInGoogle, signOutUser }}>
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
