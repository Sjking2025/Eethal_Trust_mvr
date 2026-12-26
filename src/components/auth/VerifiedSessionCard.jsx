import React from "react";
import { CheckCircle2, LogOut, Sparkles } from "lucide-react";

export function VerifiedSessionCard({
  copy,
  user,
  unclaimedCount,
  busy,
  onClaim,
  onSignOut,
  onDone,
}) {
  return (
    <div className="stack-md">
      <div className="surface-soft stack-sm">
        <div className="flex-between">
          <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
            {copy.signedInAs}
          </span>
          <span className="pill" style={{ color: "var(--forest-accent)", fontWeight: 600 }}>
            <CheckCircle2 size={13} aria-hidden="true" /> {copy.verifiedBadge}
          </span>
        </div>
        <div style={{ fontWeight: 600, fontSize: 15 }}>
          {user.displayName || user.email || user.phoneNumber}
        </div>
        {user.email && user.displayName && (
          <div style={{ fontSize: 13, color: "var(--muted)" }}>{user.email}</div>
        )}
        {user.phoneNumber && (
          <div className="tabular" style={{ fontSize: 13, color: "var(--muted)" }}>
            {user.phoneNumber}
          </div>
        )}
      </div>

      {unclaimedCount > 0 && (
        <div className="surface-ochre stack-sm" role="status" aria-live="polite">
          <div className="flex-row" style={{ fontWeight: 600, fontSize: 14 }}>
            <Sparkles size={16} aria-hidden="true" style={{ color: "var(--terracotta)" }} />
            {copy.claimBannerTitle} ({unclaimedCount})
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={onClaim}
          >
            {copy.claimBtn}
          </button>
        </div>
      )}

      <div className="flex-between">
        <button type="button" className="btn btn-outline btn-sm" onClick={onSignOut}>
          <LogOut size={14} aria-hidden="true" /> {copy.signOutBtn}
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onDone}>
          {copy.doneBtn}
        </button>
      </div>
    </div>
  );
}
