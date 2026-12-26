import React from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  Mail,
  Receipt,
  Sparkles,
  XCircle,
} from "lucide-react";
import { formatInr, formatUsd } from "../data/trustData";
import { useAuth } from "../lib/authContext";
import { useLang } from "../lib/i18n";
import { useToast } from "./Shell";

function StatusBadge({ status, isTa }) {
  if (status === "Verified") {
    return (
      <span
        className="pill"
        style={{
          color: "var(--forest-accent)",
          borderColor: "rgba(45, 90, 69, 0.35)",
          fontWeight: 600,
          whiteSpace: "nowrap",
        }}
      >
        <CheckCircle2 size={12} aria-hidden="true" />
        {isTa ? "சரிபார்க்கப்பட்டது" : "Verified"}
      </span>
    );
  }
  if (status === "Rejected") {
    return (
      <span
        className="pill"
        style={{
          color: "var(--terracotta)",
          borderColor: "rgba(179, 83, 52, 0.4)",
          fontWeight: 600,
          whiteSpace: "nowrap",
        }}
      >
        <XCircle size={12} aria-hidden="true" />
        {isTa ? "நிராகரிக்கப்பட்டது" : "Rejected"}
      </span>
    );
  }
  return (
    <span
      className="pill"
      style={{
        color: "var(--ochre-deep)",
        borderColor: "rgba(143, 96, 18, 0.35)",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      <Clock size={12} aria-hidden="true" />
      {isTa ? "UTR சரிபார்ப்பு நிலுவை" : "Pending UTR"}
    </span>
  );
}

export function DonorTransactionsPanel({
  history = [],
  loadingHistory = false,
  onDownloadPdf,
  busyPdf = false,
}) {
  const { user, isVerified, unclaimedCount, openAuthModal, claimGuestDonations, signOutUser } =
    useAuth();
  const { lang } = useLang();
  const showToast = useToast();
  const isTa = lang === "ta";

  async function handleClaim() {
    const res = await claimGuestDonations();
    if (res.ok) {
      showToast(
        isTa
          ? `${res.claimedDonations} ரசீது(கள்) உங்கள் கணக்கில் இணைக்கப்பட்டன`
          : `Claimed ${res.claimedDonations} guest receipt(s) to your account`
      );
    } else {
      showToast(res.message);
    }
  }

  return (
    <section
      id="donor-transactions-panel"
      className="surface stack-md mt-6"
      aria-labelledby="donor-transactions-heading"
      style={{ scrollMarginTop: 92 }}
    >
      <div className="flex-between" style={{ gap: 16, flexWrap: "wrap" }}>
        <div>
          <div className="kicker">
            <Receipt size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: "-2px" }} />
            {user && isVerified
              ? isTa
                ? "உங்கள் கணக்குப் பரிவர்த்தனைகள்"
                : "Your Account Transactions"
              : isTa
                ? "ரசீது & பரிவர்த்தனை வரலாறு"
                : "Receipts & Transaction History"}
          </div>
          <h2 id="donor-transactions-heading" className="h-card mt-1">
            {user && isVerified
              ? isTa
                ? "சேமிக்கப்பட்ட நன்கொடைகள் & 80G நிலை"
                : "Saved Contributions & 80G Verification Status"
              : isTa
                ? "சமீபத்திய நன்கொடை ரசீதுகள்"
                : "Recent Contributions & Receipts"}
          </h2>
        </div>

        {!user ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => openAuthModal()}
          >
            <LogIn size={14} aria-hidden="true" />
            {isTa ? "பரிவர்த்தனைகளைப் பார்க்க உள்நுழைக" : "Sign in to view all transactions"}
          </button>
        ) : !isVerified ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => openAuthModal({ tab: "email" })}
          >
            <Mail size={14} aria-hidden="true" />
            {isTa ? "மின்னஞ்சலைச் சரிபார்க்கவும்" : "Verify email to view saved history"}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => signOutUser()}
          >
            <LogOut size={14} aria-hidden="true" />
            {isTa ? "வெளியேறு" : "Sign out"}
          </button>
        )}
      </div>

      {!user && (
        <div className="surface-soft" role="status" aria-live="polite" style={{ fontSize: 13.5 }}>
          {isTa
            ? "Google, மின்னஞ்சல் அல்லது தொலைபேசி OTP மூலம் உள்நுழைந்தால் உங்கள் அனைத்து சேமிக்கப்பட்ட UTR & ஆன்லைன் பரிவர்த்தனைகளும் இங்கே காண்பிக்கப்படும்."
            : "Sign in with Google, Email, or Phone OTP to view all saved bank/QR UTR and online transactions tied to your account."}
        </div>
      )}

      {user && !isVerified && (
        <div className="surface-ochre" role="status" aria-live="polite" style={{ fontSize: 13.5 }}>
          {isTa
            ? "பாதுகாப்புக் காரணமாக உங்கள் மின்னஞ்சல் முகவரியைச் சரிபார்த்த பின்னரே கணக்குப் பரிவர்த்தனைகள் காண்பிக்கப்படும்."
            : "For your privacy, cloud transaction history unlocks once you verify your email address (or sign in via Phone OTP / Google)."}
        </div>
      )}

      {user && isVerified && unclaimedCount > 0 && (
        <div
          className="surface-ochre flex-between"
          role="status"
          aria-live="polite"
          style={{ gap: 12, flexWrap: "wrap" }}
        >
          <div className="flex-row" style={{ fontSize: 13.5, fontWeight: 600 }}>
            <Sparkles size={15} aria-hidden="true" style={{ color: "var(--terracotta)" }} />
            <span>
              {isTa
                ? `உங்கள் மின்னஞ்சல் / தொலைபேசியுடன் பொருந்தும் ${unclaimedCount} பழைய ரசீது(கள்) கண்டறியப்பட்டன.`
                : `Found ${unclaimedCount} unclaimed guest receipt(s) matching your verified contact details.`}
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleClaim}>
            {isTa ? "என் கணக்கில் இணை" : "Claim to My Account"}
          </button>
        </div>
      )}

      <div aria-live="polite" aria-busy={loadingHistory}>
        {loadingHistory ? (
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            {isTa ? "உங்கள் பரிவர்த்தனைகள் ஏற்றப்படுகின்றன…" : "Loading your transactions…"}
          </p>
        ) : history.length === 0 ? (
          <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
            {user && isVerified
              ? isTa
                ? "உங்கள் கணக்கில் இன்னும் நன்கொடைகள் பதிவு செய்யப்படவில்லை."
                : "No recorded contributions found for this account yet."
              : isTa
                ? "இந்த உலாவியில் இன்னும் ரசீதுகள் உருவாக்கப்படவில்லை."
                : "Submit a contribution above or record your UTR transfer to see receipts here."}
          </p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 13.5,
              }}
            >
              <thead>
                <tr style={{ borderBottom: "1px solid var(--rule-strong)", textAlign: "left" }}>
                  <th scope="col" style={{ padding: "10px 8px" }}>
                    {isTa ? "ரசீது எண்" : "Receipt No."}
                  </th>
                  <th scope="col" style={{ padding: "10px 8px" }}>
                    {isTa ? "UTR / குறிப்பு" : "UTR / Ref"}
                  </th>
                  <th scope="col" style={{ padding: "10px 8px" }}>
                    {isTa ? "தேதி & முறை" : "Date & Mode"}
                  </th>
                  <th scope="col" style={{ padding: "10px 8px" }}>
                    {isTa ? "தொகை & நிதி" : "Amount & Fund"}
                  </th>
                  <th scope="col" style={{ padding: "10px 8px" }}>
                    {isTa ? "நிலை" : "Status"}
                  </th>
                  <th scope="col" style={{ padding: "10px 8px", textAlign: "right" }}>
                    {isTa ? "ரசீது" : "80G PDF"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 10).map((rec) => (
                  <tr
                    key={`${rec.id ?? rec.receiptNo}-${rec.paymentRef}`}
                    style={{ borderBottom: "1px solid var(--rule)" }}
                  >
                    <td className="tabular" style={{ padding: "10px 8px", fontWeight: 600 }}>
                      {rec.receiptNo}
                    </td>
                    <td className="tabular" style={{ padding: "10px 8px", color: "var(--ink-soft)" }}>
                      {rec.paymentRef || "—"}
                    </td>
                    <td style={{ padding: "10px 8px" }}>
                      <div>{rec.dateFormatted}</div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{rec.modeLabel}</div>
                    </td>
                    <td style={{ padding: "10px 8px" }}>
                      <div className="tabular" style={{ fontWeight: 600 }}>
                        {rec.currency === "USD" ? formatUsd(rec.amount) : formatInr(rec.amount)}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>{rec.fundLabel}</div>
                    </td>
                    <td style={{ padding: "10px 8px" }}>
                      <StatusBadge status={rec.verificationStatus || "Pending UTR"} isTa={isTa} />
                    </td>
                    <td style={{ padding: "10px 8px", textAlign: "right" }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyPdf}
                        aria-label={`${isTa ? "80G PDF பதிவிறக்கு" : "Download 80G PDF for"} ${rec.receiptNo}`}
                        onClick={() => onDownloadPdf?.(rec)}
                      >
                        <Download size={13} aria-hidden="true" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
