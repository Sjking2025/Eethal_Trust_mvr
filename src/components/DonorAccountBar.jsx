import React from "react";
import { LogOut } from "lucide-react";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";
import { useToast } from "./Shell";

function SignOutButton({ isTa, onSignOut }) {
  return (
    <button
      type="button"
      className="btn btn-outline btn-sm"
      aria-label={isTa ? "கணக்கிலிருந்து வெளியேறு" : "Sign out"}
      onClick={onSignOut}
    >
      <LogOut size={14} aria-hidden="true" />
      {isTa ? "வெளியேறு" : "Sign out"}
    </button>
  );
}

/**
 * Compact donor auth status + quick claim / sign-out bar on the Donate page.
 */
export function DonorAccountBar() {
  const {
    user,
    isVerified,
    unclaimedCount,
    openAuthModal,
    claimGuestDonations,
    signOutUser,
  } = useAuth();
  const { t, lang } = useLang();
  const showToast = useToast();
  const isTa = lang === "ta";

  if (!user) {
    return (
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => openAuthModal()}
      >
        {t.donate.signInSave}
      </button>
    );
  }

  async function handleClaim() {
    const res = await claimGuestDonations();
    if (res.ok) {
      showToast(
        isTa
          ? `${res.claimedDonations} ரசீது(கள்) கணக்கில் இணைக்கப்பட்டன`
          : `Claimed ${res.claimedDonations} past receipt(s) to your account`
      );
      return;
    }
    showToast(res.message);
  }

  if (!isVerified) {
    return (
      <div className="flex-row" style={{ gap: 8 }}>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => openAuthModal({ tab: "email" })}
        >
          {isTa ? "மின்னஞ்சலைச் சரிபார்க்கவும்" : "Verify email to sync receipts"}
        </button>
        <SignOutButton isTa={isTa} onSignOut={signOutUser} />
      </div>
    );
  }

  if (unclaimedCount > 0) {
    return (
      <div className="flex-row" style={{ gap: 8 }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleClaim}>
          {isTa
            ? `${unclaimedCount} பழைய ரசீதுகளை இணை`
            : `Claim ${unclaimedCount} past receipt(s)`}
        </button>
        <SignOutButton isTa={isTa} onSignOut={signOutUser} />
      </div>
    );
  }

  return (
    <div className="flex-row" style={{ gap: 8 }}>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() => openAuthModal()}
      >
        {user.displayName || user.email || user.phoneNumber}
      </button>
      <SignOutButton isTa={isTa} onSignOut={signOutUser} />
    </div>
  );
}
