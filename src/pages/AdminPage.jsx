import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "../lib/authContext";
import { BOOTSTRAPPED_ADMIN_EMAIL } from "../lib/firebase";
import { EditorialSelect } from "../components/EditorialSelect";
import {
  addAdminCloud,
  createMediaItem,
  createSocialPost,
  createSponsor,
  createTestimonial,
  createVoucher,
  fetchAdminsCloud,
  fetchDonationsCloud,
  fetchEnquiriesCloud,
  fetchPublicMedia,
  fetchPublicSocialPosts,
  fetchPublicSponsors,
  fetchPublicTestimonials,
  fetchPublicVouchers,
  removeAdminCloud,
  removeMediaItem,
  removeSocialPost,
  removeSponsor,
  removeTestimonial,
  removeVoucher,
  resolveMediaSrc,
  seedSampleCloudData,
  updateAdminCloud,
  updateDonationVerification,
  updateEnquiryStatus,
  updateMediaItem,
  updateSocialPost,
  updateSponsor,
  updateTestimonial,
  updateVoucher,
} from "../lib/trustStore";
import { formatInr, formatUsd } from "../data/trustData";
import { download80GReceiptPdf } from "../lib/receiptPdf";
import {
  exportCsrAnnualReportPdf,
  exportForm10BDCsv,
  exportLedgerCsv,
  exportLedgerPdf,
} from "../lib/ledgerExport";
import { useToast } from "../components/Shell";
import { LanguageToggle } from "../lib/i18n";

const PRESET_IMAGES = [
  { value: "preset:hero", label: "Campus Courtyard Dawn" },
  { value: "preset:courtyard", label: "Banyan Shade Morning Walk" },
  { value: "preset:classroom", label: "Morning Classroom" },
  { value: "preset:kitchen", label: "Midday Nutrition Kitchen" },
  { value: "preset:library", label: "Reading Room & Library" },
  { value: "preset:arts", label: "Terracotta Arts & Story Table" },
  { value: "preset:garden", label: "Mothers' Kitchen Garden" },
  { value: "preset:harvest", label: "Dawn Greens Harvest" },
  { value: "preset:health", label: "Pediatric Vision Camp" },
  { value: "preset:eyeCamp", label: "Eye Donation Camp Conducted" },
  { value: "preset:templeRestoration", label: "Temple Restoration Seva" },
  { value: "preset:treePlanting", label: "Community Tree Planting Drive" },
  { value: "preset:evening", label: "Evening Study Circle" },
];

const EMPTY_VOUCHER = {
  voucherCode: "VCH-2026-150",
  date: new Date().toISOString().slice(0, 10),
  category: "nutrition",
  particulars: "",
  particularsTa: "",
  recipient: "",
  mode: "NEFT",
  amountInr: 5000,
  status: "Settled",
};

const EMPTY_SPONSOR = {
  name: "",
  nameTa: "",
  sector: "CSR Partner",
  note: "",
  website: "",
  order: 10,
};

const EMPTY_MEDIA = {
  title: "",
  titleTa: "",
  type: "photo",
  category: "education",
  caption: "",
  captionTa: "",
  location: "Madipakkam Campus",
  dateLabel: "December 2026",
  duration: "",
  imageUrl: "preset:hero",
};

const EMPTY_SOCIAL = {
  platform: "Instagram",
  handle: "@eethaltrust",
  excerpt: "",
  excerptTa: "",
  timeLabel: "Today",
  metric: "Field update",
  postUrl: "",
  imageUrl: "preset:classroom",
  order: 10,
};

const EMPTY_TESTIMONIAL = {
  name: "",
  nameTa: "",
  initials: "",
  accent: "#2D5A45",
  role: "Monthly Supporter",
  roleTa: "மாதாந்திர ஆதரவாளர்",
  location: "Chennai",
  locationTa: "சென்னை",
  since: "Since 2026",
  sinceTa: "2026 முதல்",
  quote: "",
  quoteTa: "",
  order: 10,
};

const EMPTY_STAFF = {
  email: "",
  displayName: "",
  role: "staff",
};

export function AdminPage() {
  const { user, authReady, isAdmin, signInGoogle, signOutUser } = useAuth();
  const showToast = useToast();

  const [tab, setTab] = useState("vouchers");
  const [loading, setLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [vouchers, setVouchers] = useState([]);
  const [sponsors, setSponsors] = useState([]);
  const [media, setMedia] = useState([]);
  const [socialPosts, setSocialPosts] = useState([]);
  const [adminsList, setAdminsList] = useState([]);
  const [donations, setDonations] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [testimonials, setTestimonials] = useState([]);

  const [voucherForm, setVoucherForm] = useState(EMPTY_VOUCHER);
  const [editingVoucherId, setEditingVoucherId] = useState(null);

  const [sponsorForm, setSponsorForm] = useState(EMPTY_SPONSOR);
  const [editingSponsorId, setEditingSponsorId] = useState(null);

  const [mediaForm, setMediaForm] = useState(EMPTY_MEDIA);
  const [editingMediaId, setEditingMediaId] = useState(null);

  const [socialForm, setSocialForm] = useState(EMPTY_SOCIAL);
  const [editingSocialId, setEditingSocialId] = useState(null);

  const [testimonialForm, setTestimonialForm] = useState(EMPTY_TESTIMONIAL);
  const [editingTestimonialId, setEditingTestimonialId] = useState(null);

  const [staffForm, setStaffForm] = useState(EMPTY_STAFF);

  const loadAll = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    try {
      const [v, s, m, soc, adm, d, e, testRows] = await Promise.all([
        fetchPublicVouchers(),
        fetchPublicSponsors(),
        fetchPublicMedia(),
        fetchPublicSocialPosts(),
        fetchAdminsCloud(),
        fetchDonationsCloud(user.uid, true),
        fetchEnquiriesCloud(user.uid, true),
        fetchPublicTestimonials().catch(() => []),
      ]);
      setVouchers(v || []);
      setSponsors(s || []);
      setMedia(m || []);
      setSocialPosts(soc || []);
      setAdminsList(adm || []);
      setDonations(d || []);
      setEnquiries(e || []);
      setTestimonials(testRows || []);
    } catch {
      showToast("Unable to load cloud records — check configuration.");
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin, showToast]);

  useEffect(() => {
    if (authReady && user && isAdmin) {
      loadAll();
    }
  }, [authReady, user, isAdmin, loadAll]);

  async function handleSeed() {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSampleCloudData(user.uid);
      showToast("Sample vouchers, sponsors & gallery records loaded to Firestore.");
      await loadAll();
    } catch {
      showToast("Failed to seed records — verify admin permissions.");
    } finally {
      setSeeding(false);
    }
  }

  // ── Voucher Handlers ──
  async function submitVoucher(e) {
    e.preventDefault();
    if (!voucherForm.particulars.trim() || !voucherForm.recipient.trim()) {
      showToast("Enter particulars and recipient name.");
      return;
    }
    try {
      if (editingVoucherId) {
        await updateVoucher(editingVoucherId, voucherForm);
        showToast(`Updated voucher ${voucherForm.voucherCode}`);
      } else {
        await createVoucher(voucherForm, user.uid);
        showToast(`Added voucher ${voucherForm.voucherCode}`);
      }
      setVoucherForm(EMPTY_VOUCHER);
      setEditingVoucherId(null);
      await loadAll();
    } catch {
      showToast("Could not save voucher.");
    }
  }

  async function handleDeleteVoucher(docId) {
    try {
      await removeVoucher(docId);
      showToast("Voucher deleted.");
      await loadAll();
    } catch {
      showToast("Could not delete voucher.");
    }
  }

  // ── Sponsor Handlers ──
  async function submitSponsor(e) {
    e.preventDefault();
    if (!sponsorForm.name.trim() || !sponsorForm.note.trim()) {
      showToast("Enter sponsor name and note.");
      return;
    }
    try {
      if (editingSponsorId) {
        await updateSponsor(editingSponsorId, sponsorForm);
        showToast(`Updated partner ${sponsorForm.name}`);
      } else {
        await createSponsor(sponsorForm, user.uid);
        showToast(`Added partner ${sponsorForm.name}`);
      }
      setSponsorForm(EMPTY_SPONSOR);
      setEditingSponsorId(null);
      await loadAll();
    } catch {
      showToast("Could not save sponsor.");
    }
  }

  async function handleDeleteSponsor(docId) {
    try {
      await removeSponsor(docId);
      showToast("Sponsor removed.");
      await loadAll();
    } catch {
      showToast("Could not delete sponsor.");
    }
  }

  // ── Media Handlers ──
  async function submitMedia(e) {
    e.preventDefault();
    if (!mediaForm.title.trim() || !mediaForm.caption.trim()) {
      showToast("Enter media title and caption.");
      return;
    }
    try {
      if (editingMediaId) {
        await updateMediaItem(editingMediaId, mediaForm);
        showToast(`Updated media item "${mediaForm.title}"`);
      } else {
        await createMediaItem(mediaForm, user.uid);
        showToast(`Added "${mediaForm.title}" to gallery`);
      }
      setMediaForm(EMPTY_MEDIA);
      setEditingMediaId(null);
      await loadAll();
    } catch {
      showToast("Could not save media item.");
    }
  }

  async function handleDeleteMedia(docId) {
    try {
      await removeMediaItem(docId);
      showToast("Gallery item removed.");
      await loadAll();
    } catch {
      showToast("Could not delete media item.");
    }
  }

  async function handleEnquiryStatus(docId, status) {
    try {
      await updateEnquiryStatus(docId, status);
      showToast(`Enquiry marked ${status}.`);
      await loadAll();
    } catch {
      showToast("Could not update status.");
    }
  }

  // ── Social Post Handlers ──
  async function submitSocial(e) {
    e.preventDefault();
    if (!socialForm.excerpt.trim()) {
      showToast("Enter a post caption / excerpt.");
      return;
    }
    try {
      if (editingSocialId) {
        await updateSocialPost(editingSocialId, socialForm);
        showToast("Social feed post updated.");
      } else {
        await createSocialPost(socialForm, user.uid);
        showToast("Social feed post published.");
      }
      setSocialForm(EMPTY_SOCIAL);
      setEditingSocialId(null);
      await loadAll();
    } catch {
      showToast("Could not save social post.");
    }
  }

  async function handleDeleteSocial(docId) {
    try {
      await removeSocialPost(docId);
      showToast("Social post removed.");
      await loadAll();
    } catch {
      showToast("Could not delete social post.");
    }
  }

  // ── Donation UTR Verification Handler ──
  async function handleVerifyDonation(docId, nextStatus) {
    try {
      await updateDonationVerification(docId, nextStatus);
      showToast(`Donation marked as ${nextStatus}.`);
      await loadAll();
    } catch {
      showToast("Could not update donation verification status.");
    }
  }

  // ── Testimonials CRUD Handlers ──
  async function submitTestimonial(e) {
    e.preventDefault();
    if (!testimonialForm.name.trim() || !testimonialForm.quote.trim()) {
      showToast("Name and quote are required.");
      return;
    }
    try {
      if (editingTestimonialId) {
        await updateTestimonial(editingTestimonialId, testimonialForm);
        showToast("Supporter testimonial updated.");
      } else {
        await createTestimonial(testimonialForm);
        showToast("Supporter testimonial published.");
      }
      setTestimonialForm(EMPTY_TESTIMONIAL);
      setEditingTestimonialId(null);
      await loadAll();
    } catch {
      showToast("Could not save testimonial.");
    }
  }

  async function handleDeleteTestimonial(docId) {
    try {
      await removeTestimonial(docId);
      showToast("Testimonial deleted.");
      await loadAll();
    } catch {
      showToast("Could not delete testimonial.");
    }
  }

  // ── Staff Admin Team Handlers ──
  async function submitStaff(e) {
    e.preventDefault();
    const email = staffForm.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast("Enter a valid Google email address.");
      return;
    }
    try {
      await addAdminCloud({ ...staffForm, email }, user.uid);
      showToast(`Added ${email} as ${staffForm.role}.`);
      setStaffForm(EMPTY_STAFF);
      await loadAll();
    } catch {
      showToast("Could not add staff member.");
    }
  }

  async function handleRoleChange(docId, displayName, role) {
    try {
      await updateAdminCloud(docId, { displayName, role });
      showToast(`Updated role to ${role}.`);
      await loadAll();
    } catch {
      showToast("Could not update staff role.");
    }
  }

  async function handleRemoveStaff(docId) {
    if (docId === BOOTSTRAPPED_ADMIN_EMAIL || docId === user?.email?.toLowerCase()) {
      showToast("Cannot remove the primary owner account.");
      return;
    }
    try {
      await removeAdminCloud(docId);
      showToast(`Removed ${docId} from Staff CMS.`);
      await loadAll();
    } catch {
      showToast("Could not remove staff member.");
    }
  }

  if (!authReady) {
    return (
      <main id="main" className="page-shell">
        <div className="container" style={{ paddingBlock: 64 }}>
          <p className="prose-body">Checking authentication…</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main id="main" className="page-shell">
        <div className="container">
          <div className="surface stack-md" style={{ maxWidth: 560, marginInline: "auto", padding: 36 }}>
            <div className="flex-between">
              <span className="kicker kicker-accent">Staff Admin CMS · Cloud Connected</span>
              <LanguageToggle compact />
            </div>
            <h1 className="h-section">Sign in to manage trust records</h1>
            <p className="prose-body">
              Authorized staff can add or edit transparency ledger vouchers, manage sponsors
              shown in the marquee, update the photo and video gallery, and review private
              donor receipts and enquiry tickets stored in Firestore.
            </p>
            <div className="flex-row mt-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await signInGoogle();
                  if (res?.status === "blocked" || res?.status === "error") {
                    showToast(res.message);
                  } else if (res?.status === "cancelled") {
                    showToast("Sign-in cancelled");
                  }
                }}
              >
                Sign in with Google
              </button>
              <Link to="/" className="btn btn-outline">
                Return to tour
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main id="main" className="page-shell">
        <div className="container">
          <div className="surface stack-md" style={{ maxWidth: 620, marginInline: "auto", padding: 36 }}>
            <div className="kicker">Restricted Staff Area</div>
            <h1 className="h-section">Staff permission required</h1>
            <p className="prose-body">
              Signed in as <strong>{user.email}</strong>. This account does not currently have
              admin write privileges for trust vouchers, sponsors, or the media gallery. You can
              still view your own saved donation receipts on the Donate page.
            </p>
            <div className="flex-row">
              <Link to="/donate" className="btn btn-primary">
                Go to Donate & My Receipts
              </Link>
              <button type="button" className="btn btn-outline" onClick={signOutUser}>
                <LogOut size={15} aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const isEmpty = vouchers.length === 0 && sponsors.length === 0 && media.length === 0;

  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <div className="flex-between" style={{ alignItems: "flex-end", gap: 20 }}>
          <div>
            <div className="flex-row" style={{ gap: 10 }}>
              <ShieldCheck size={16} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
              <span className="kicker">Staff Admin CMS · Verified Firestore Session</span>
            </div>
            <h1 className="h-display mt-2" style={{ fontSize: "clamp(2.2rem, 3.8vw, 3.2rem)" }}>
              Trust operations console
            </h1>
            <p style={{ fontSize: 13.5, color: "var(--muted)", marginTop: 4 }}>
              Signed in as <strong>{user.email}</strong>
            </p>
          </div>
          <div className="flex-row">
            <LanguageToggle compact />
            <button type="button" className="btn btn-outline btn-sm" onClick={signOutUser}>
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid-4 mt-6">
          <div className="surface-soft">
            <div className="font-display tabular" style={{ fontSize: 30, fontWeight: 700 }}>{vouchers.length}</div>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Cloud Vouchers</div>
          </div>
          <div className="surface-soft">
            <div className="font-display tabular" style={{ fontSize: 30, fontWeight: 700 }}>{sponsors.length}</div>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Active Sponsors</div>
          </div>
          <div className="surface-soft">
            <div className="font-display tabular" style={{ fontSize: 30, fontWeight: 700 }}>
              {media.length} / {socialPosts.length}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Gallery / Social Posts</div>
          </div>
          <div className="surface-soft">
            <div className="font-display tabular" style={{ fontSize: 30, fontWeight: 700 }}>
              {donations.length} / {enquiries.length}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Donations / Enquiries</div>
          </div>
        </div>

        {isEmpty && !loading && (
          <div className="notice-bar mt-5">
            <div className="flex-row">
              <Database size={16} aria-hidden="true" />
              <span>No records added yet. Load starter vouchers, sponsors, gallery items, and social posts in one click.</span>
            </div>
            <button type="button" className="btn btn-dark btn-sm" disabled={seeding} onClick={handleSeed}>
              {seeding ? "Loading…" : "Load Sample Records"}
            </button>
          </div>
        )}

        {/* CMS Tabs */}
        <div className="flex-between mt-6" style={{ gap: 16, flexWrap: "wrap" }}>
          <div className="segmented admin-tabs-scroll" role="tablist" aria-label="Admin sections">
            <button type="button" role="tab" aria-selected={tab === "vouchers"} className={`seg-btn${tab === "vouchers" ? " active" : ""}`} onClick={() => setTab("vouchers")}>
              Vouchers
            </button>
            <button type="button" role="tab" aria-selected={tab === "sponsors"} className={`seg-btn${tab === "sponsors" ? " active" : ""}`} onClick={() => setTab("sponsors")}>
              Sponsors
            </button>
            <button type="button" role="tab" aria-selected={tab === "testimonials"} className={`seg-btn${tab === "testimonials" ? " active" : ""}`} onClick={() => setTab("testimonials")}>
              Testimonials ({testimonials.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === "media"} className={`seg-btn${tab === "media" ? " active" : ""}`} onClick={() => setTab("media")}>
              Gallery
            </button>
            <button type="button" role="tab" aria-selected={tab === "social"} className={`seg-btn${tab === "social" ? " active" : ""}`} onClick={() => setTab("social")}>
              Social Feed
            </button>
            <button type="button" role="tab" aria-selected={tab === "inbox"} className={`seg-btn${tab === "inbox" ? " active" : ""}`} onClick={() => setTab("inbox")}>
              Donations & Inbox
            </button>
            <button type="button" role="tab" aria-selected={tab === "team"} className={`seg-btn${tab === "team" ? " active" : ""}`} onClick={() => setTab("team")}>
              Staff Team
            </button>
          </div>

          {tab === "vouchers" && (
            <div className="flex-row" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  exportLedgerCsv(vouchers);
                  showToast("Exported ledger CSV");
                }}
              >
                <FileSpreadsheet size={14} aria-hidden="true" /> Export CSV
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={async () => {
                  await exportLedgerPdf(vouchers, "Admin Cloud Ledger");
                  showToast("Exported ledger PDF");
                }}
              >
                <FileText size={14} aria-hidden="true" /> Ledger PDF
              </button>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                onClick={async () => {
                  await exportCsrAnnualReportPdf({ vouchers, sponsors });
                  showToast("Exported CSR & Annual Report PDF");
                }}
              >
                <Download size={14} aria-hidden="true" /> CSR Report PDF
              </button>
            </div>
          )}

          {tab === "inbox" && (
            <div className="flex-row" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-dark btn-sm"
                disabled={donations.length === 0}
                onClick={() => {
                  exportForm10BDCsv(donations);
                  showToast("Exported Form 10BD tax CSV");
                }}
              >
                <FileSpreadsheet size={14} aria-hidden="true" /> Form 10BD CSV
              </button>
            </div>
          )}
        </div>

        {/* ── TAB 1: VOUCHERS CRUD ── */}
        {tab === "vouchers" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Voucher / Date</th>
                    <th>Particulars</th>
                    <th>Status</th>
                    <th className="num-right">INR</th>
                    <th className="num-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {vouchers.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: 24, color: "var(--muted)" }}>
                        No cloud vouchers yet. Add one on the right or click Load Sample Records.
                      </td>
                    </tr>
                  ) : (
                    vouchers.map((v) => (
                      <tr key={v.docId}>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div className="tabular" style={{ fontWeight: 600 }}>{v.voucherCode}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>{v.date} · {v.category}</div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{v.particulars}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>{v.recipient} · {v.mode}</div>
                        </td>
                        <td style={{ whiteSpace: "nowrap", fontSize: 13 }}>{v.status}</td>
                        <td className="num-right" style={{ fontWeight: 600 }}>{formatInr(v.amountInr)}</td>
                        <td className="num-right" style={{ whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            aria-label="Edit voucher"
                            onClick={() => {
                              setEditingVoucherId(v.docId);
                              setVoucherForm({
                                voucherCode: v.voucherCode || "",
                                date: v.date || "",
                                category: v.category || "nutrition",
                                particulars: v.particulars || "",
                                particularsTa: v.particularsTa || "",
                                recipient: v.recipient || "",
                                mode: v.mode || "NEFT",
                                amountInr: v.amountInr || 1000,
                                status: v.status || "Settled",
                              });
                            }}
                          >
                            <Pencil size={13} />
                          </button>{" "}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            aria-label="Delete voucher"
                            onClick={() => handleDeleteVoucher(v.docId)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <form className="surface stack-sm" onSubmit={submitVoucher}>
              <div className="flex-between">
                <strong style={{ fontSize: 14 }}>
                  {editingVoucherId ? "Edit Voucher" : "Add Settlement Voucher"}
                </strong>
                {editingVoucherId && (
                  <button
                    type="button"
                    style={{ fontSize: 12, textDecoration: "underline" }}
                    onClick={() => {
                      setEditingVoucherId(null);
                      setVoucherForm(EMPTY_VOUCHER);
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Voucher Code</label>
                  <input className="input tabular" value={voucherForm.voucherCode} onChange={(e) => setVoucherForm({ ...voucherForm, voucherCode: e.target.value })} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Date</label>
                  <input type="date" className="input" value={voucherForm.date} onChange={(e) => setVoucherForm({ ...voucherForm, date: e.target.value })} required />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Category</label>
                  <EditorialSelect
                    value={voucherForm.category}
                    onChange={(val) => setVoucherForm({ ...voucherForm, category: val })}
                    options={[
                      { value: "nutrition", label: "Nutrition" },
                      { value: "education", label: "Education" },
                      { value: "community", label: "Community" },
                      { value: "health", label: "Health" },
                      { value: "operations", label: "Operations" },
                    ]}
                    ariaLabel="Voucher category"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Status</label>
                  <EditorialSelect
                    value={voucherForm.status}
                    onChange={(val) => setVoucherForm({ ...voucherForm, status: val })}
                    options={[
                      { value: "Settled", label: "Settled" },
                      { value: "Audited", label: "Audited" },
                      { value: "In Progress", label: "In Progress" },
                    ]}
                    ariaLabel="Voucher status"
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Particulars (English)</label>
                <input className="input" placeholder="e.g. Purchase of tur dal (300 kg)" value={voucherForm.particulars} onChange={(e) => setVoucherForm({ ...voucherForm, particulars: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Particulars (Tamil optional)</label>
                <input className="input" placeholder="தமிழ் விவரம்" value={voucherForm.particularsTa} onChange={(e) => setVoucherForm({ ...voucherForm, particularsTa: e.target.value })} />
              </div>
              <div className="field-group">
                <label className="field-label">Payee / Vendor</label>
                <input className="input" placeholder="Vendor or cohort name" value={voucherForm.recipient} onChange={(e) => setVoucherForm({ ...voucherForm, recipient: e.target.value })} required />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Amount (INR)</label>
                  <input type="number" min="1" className="input tabular" value={voucherForm.amountInr} onChange={(e) => setVoucherForm({ ...voucherForm, amountInr: Number(e.target.value) })} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Mode</label>
                  <input className="input" value={voucherForm.mode} onChange={(e) => setVoucherForm({ ...voucherForm, mode: e.target.value })} required />
                </div>
              </div>
              <button type="submit" className="btn btn-primary mt-2">
                <Plus size={15} aria-hidden="true" />
                {editingVoucherId ? "Save Changes" : "Publish Voucher"}
              </button>
            </form>
          </div>
        )}

        {/* ── TAB 2: SPONSORS CRUD ── */}
        {tab === "sponsors" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="grid-2" style={{ gap: 16 }}>
              {sponsors.length === 0 ? (
                <div className="surface-soft" style={{ gridColumn: "1 / -1", color: "var(--muted)" }}>
                  No cloud sponsors yet. Add partners to update the live marquee across the website.
                </div>
              ) : (
                sponsors.map((s) => (
                  <div key={s.docId} className="surface stack-sm">
                    <div className="flex-between">
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>#{s.order ?? 10} · {s.sector}</span>
                      <div className="flex-row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setEditingSponsorId(s.docId);
                            setSponsorForm({
                              name: s.name || "",
                              nameTa: s.nameTa || "",
                              sector: s.sector || "CSR Partner",
                              note: s.note || "",
                              website: s.website || "",
                              order: s.order ?? 10,
                            });
                          }}
                        >
                          <Pencil size={13} />
                        </button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDeleteSponsor(s.docId)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <h3 className="h-card" style={{ fontSize: "1.3rem" }}>{s.name}</h3>
                    {s.nameTa && <div style={{ fontSize: 13, color: "var(--forest-accent)" }}>{s.nameTa}</div>}
                    <p style={{ fontSize: 13, color: "var(--ink-soft)" }}>{s.note}</p>
                  </div>
                ))
              )}
            </div>

            <form className="surface stack-sm" onSubmit={submitSponsor}>
              <div className="flex-between">
                <strong style={{ fontSize: 14 }}>
                  {editingSponsorId ? "Edit Partner" : "Add Sponsor / CSR Partner"}
                </strong>
                {editingSponsorId && (
                  <button type="button" style={{ fontSize: 12, textDecoration: "underline" }} onClick={() => { setEditingSponsorId(null); setSponsorForm(EMPTY_SPONSOR); }}>
                    Cancel
                  </button>
                )}
              </div>
              <div className="field-group">
                <label className="field-label">Organization Name</label>
                <input className="input" value={sponsorForm.name} onChange={(e) => setSponsorForm({ ...sponsorForm, name: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Tamil Name (optional)</label>
                <input className="input" value={sponsorForm.nameTa} onChange={(e) => setSponsorForm({ ...sponsorForm, nameTa: e.target.value })} />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Sector / Role</label>
                  <input className="input" value={sponsorForm.sector} onChange={(e) => setSponsorForm({ ...sponsorForm, sector: e.target.value })} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Display Order</label>
                  <input type="number" className="input tabular" value={sponsorForm.order} onChange={(e) => setSponsorForm({ ...sponsorForm, order: Number(e.target.value) })} />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Contribution Note</label>
                <input className="input" placeholder="e.g. Grain supply ally since 2023" value={sponsorForm.note} onChange={(e) => setSponsorForm({ ...sponsorForm, note: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Website (optional)</label>
                <input className="input" placeholder="https://…" value={sponsorForm.website} onChange={(e) => setSponsorForm({ ...sponsorForm, website: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary mt-2">
                <Plus size={15} aria-hidden="true" />
                {editingSponsorId ? "Save Partner" : "Publish to Marquee"}
              </button>
            </form>
          </div>
        )}

        {/* ── TAB 3: MEDIA GALLERY CRUD ── */}
        {tab === "media" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="grid-2" style={{ gap: 16 }}>
              {media.length === 0 ? (
                <div className="surface-soft" style={{ gridColumn: "1 / -1", color: "var(--muted)" }}>
                  No cloud gallery items yet. Add photos or documentary video reels on the right.
                </div>
              ) : (
                media.map((m) => (
                  <div key={m.docId} className="surface stack-sm" style={{ padding: 14 }}>
                    <div className="tour-photo-frame" style={{ aspectRatio: "16 / 10" }}>
                      <img src={resolveMediaSrc(m.imageUrl)} alt={m.title} referrerPolicy="no-referrer" />
                    </div>
                    <div className="meta-row">
                      <span>{m.type}</span>
                      <span className="meta-sep">·</span>
                      <span>{m.category}</span>
                      <span className="meta-sep">·</span>
                      <span>{m.dateLabel}</span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{m.title}</div>
                    <div className="flex-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingMediaId(m.docId);
                          setMediaForm({
                            title: m.title || "",
                            titleTa: m.titleTa || "",
                            type: m.type || "photo",
                            category: m.category || "education",
                            caption: m.caption || "",
                            captionTa: m.captionTa || "",
                            location: m.location || "",
                            dateLabel: m.dateLabel || "",
                            duration: m.duration || "",
                            imageUrl: m.imageUrl || "preset:hero",
                          });
                        }}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDeleteMedia(m.docId)}>
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form className="surface stack-sm" onSubmit={submitMedia}>
              <div className="flex-between">
                <strong style={{ fontSize: 14 }}>
                  {editingMediaId ? "Edit Gallery Item" : "Add Photo / Video Item"}
                </strong>
                {editingMediaId && (
                  <button type="button" style={{ fontSize: 12, textDecoration: "underline" }} onClick={() => { setEditingMediaId(null); setMediaForm(EMPTY_MEDIA); }}>
                    Cancel
                  </button>
                )}
              </div>
              <div className="field-group">
                <label className="field-label">Title (English)</label>
                <input className="input" value={mediaForm.title} onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Title (Tamil optional)</label>
                <input className="input" value={mediaForm.titleTa} onChange={(e) => setMediaForm({ ...mediaForm, titleTa: e.target.value })} />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Type</label>
                  <EditorialSelect
                    value={mediaForm.type}
                    onChange={(val) => setMediaForm({ ...mediaForm, type: val })}
                    options={[
                      { value: "photo", label: "Photograph" },
                      { value: "video", label: "Video Reel" },
                    ]}
                    ariaLabel="Media type"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Category</label>
                  <EditorialSelect
                    value={mediaForm.category}
                    onChange={(val) => setMediaForm({ ...mediaForm, category: val })}
                    options={[
                      { value: "education", label: "Education" },
                      { value: "nutrition", label: "Nutrition" },
                      { value: "community", label: "Community" },
                    ]}
                    ariaLabel="Media category"
                  />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Campus Photo Preset or Image URL</label>
                <EditorialSelect
                  value={PRESET_IMAGES.some((p) => p.value === mediaForm.imageUrl) ? mediaForm.imageUrl : ""}
                  onChange={(val) => val && setMediaForm({ ...mediaForm, imageUrl: val })}
                  options={[
                    { value: "", label: "Custom URL below" },
                    ...PRESET_IMAGES.map((p) => ({ value: p.value, label: p.label })),
                  ]}
                  ariaLabel="Campus photo preset"
                />
                <input className="input mt-2" placeholder="preset:hero or https://…" value={mediaForm.imageUrl} onChange={(e) => setMediaForm({ ...mediaForm, imageUrl: e.target.value })} required />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Location</label>
                  <input className="input" value={mediaForm.location} onChange={(e) => setMediaForm({ ...mediaForm, location: e.target.value })} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Date Label</label>
                  <input className="input" value={mediaForm.dateLabel} onChange={(e) => setMediaForm({ ...mediaForm, dateLabel: e.target.value })} required />
                </div>
              </div>
              {mediaForm.type === "video" && (
                <div className="field-group">
                  <label className="field-label">Video Runtime</label>
                  <input className="input" placeholder="e.g. 03:45" value={mediaForm.duration} onChange={(e) => setMediaForm({ ...mediaForm, duration: e.target.value })} />
                </div>
              )}
              <div className="field-group">
                <label className="field-label">Caption (English)</label>
                <textarea className="textarea" style={{ minHeight: 74 }} value={mediaForm.caption} onChange={(e) => setMediaForm({ ...mediaForm, caption: e.target.value })} required />
              </div>
              <button type="submit" className="btn btn-primary mt-2">
                <Plus size={15} aria-hidden="true" />
                {editingMediaId ? "Save Media Item" : "Publish to Gallery"}
              </button>
            </form>
          </div>
        )}

        {/* ── TAB 4: DONATIONS & ENQUIRIES INBOX ── */}
        {tab === "inbox" && (
          <div className="grid-2 mt-6" style={{ alignItems: "start" }}>
            <div className="surface stack-sm">
              <div style={{ fontWeight: 600, fontSize: 15 }}>Cloud Donations ({donations.length})</div>
              {donations.length === 0 ? (
                <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
                  No cloud donation records saved yet. Sign in while completing a donation to log receipts here.
                </p>
              ) : (
                donations.map((d) => {
                  const status = d.verificationStatus || "Pending UTR";
                  return (
                    <div key={d.docId} className="stack-sm" style={{ paddingBlock: 12, borderBottom: "1px solid var(--rule)" }}>
                      <div className="flex-between" style={{ gap: 10, flexWrap: "wrap" }}>
                        <div>
                          <div className="tabular" style={{ fontWeight: 600, fontSize: 13.5 }}>
                            {d.receiptNo} · {d.currency === "USD" ? formatUsd(d.amount) : formatInr(d.amount)}
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                            {d.donorName} · {d.email} · {d.phone}
                          </div>
                          <div className="tabular" style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>
                            Ref / UTR: <strong>{d.paymentRef || "—"}</strong> ·{" "}
                            <span
                              style={{
                                fontWeight: 600,
                                color:
                                  status === "Verified"
                                    ? "var(--forest-accent)"
                                    : status === "Rejected"
                                    ? "var(--terracotta)"
                                    : "var(--ochre-deep)",
                              }}
                            >
                              {status}
                            </span>
                          </div>
                        </div>
                        <div className="flex-row" style={{ gap: 8, flexWrap: "wrap" }}>
                          {status !== "Verified" && (
                            <button
                              type="button"
                              className="btn btn-dark btn-sm"
                              onClick={() => handleVerifyDonation(d.docId, "Verified")}
                            >
                              <CheckCircle2 size={13} aria-hidden="true" /> Verify
                            </button>
                          )}
                          <EditorialSelect
                            compact
                            value={status}
                            onChange={(val) => handleVerifyDonation(d.docId, val)}
                            options={[
                              { value: "Pending UTR", label: "Pending UTR" },
                              { value: "Verified", label: "Verified" },
                              { value: "Rejected", label: "Rejected" },
                            ]}
                            ariaLabel={`Verification status for ${d.receiptNo}`}
                          />
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                              download80GReceiptPdf({
                                ...d,
                                verificationStatus: status,
                                dateFormatted: d.createdAt
                                  ? new Date(d.createdAt).toLocaleDateString("en-IN", {
                                      day: "2-digit",
                                      month: "short",
                                      year: "numeric",
                                    })
                                  : new Date().toLocaleDateString("en-IN"),
                              })
                            }
                          >
                            <Download size={13} /> 80G PDF
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="surface stack-sm">
              <div style={{ fontWeight: 600, fontSize: 15 }}>Enquiry Tickets ({enquiries.length})</div>
              {enquiries.length === 0 ? (
                <p style={{ fontSize: 13.5, color: "var(--muted)" }}>
                  No cloud enquiries submitted yet.
                </p>
              ) : (
                enquiries.map((q) => (
                  <div key={q.docId} className="stack-sm" style={{ paddingBlock: 10, borderBottom: "1px solid var(--rule)" }}>
                    <div className="flex-between">
                      <span className="tabular" style={{ fontWeight: 600, fontSize: 13 }}>{q.ticketId} · {q.topic}</span>
                      <EditorialSelect
                        compact
                        value={q.status}
                        onChange={(val) => handleEnquiryStatus(q.docId, val)}
                        options={[
                          { value: "Open", label: "Open" },
                          { value: "Replied", label: "Replied" },
                          { value: "Closed", label: "Closed" },
                        ]}
                        ariaLabel={`Status for ${q.ticketId}`}
                      />
                    </div>
                    <div style={{ fontSize: 13, color: "var(--ink-soft)" }}>{q.message}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{q.name} · {q.email} · {q.phone}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ── TAB: SUPPORTER TESTIMONIALS CRUD ── */}
        {tab === "testimonials" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="stack-sm">
              {testimonials.length === 0 ? (
                <div className="surface" style={{ color: "var(--muted)", fontSize: 14 }}>
                  No testimonials in the database yet. Add your first supporter story on the right.
                </div>
              ) : (
                testimonials.map((item) => (
                  <div key={item.docId} className="surface stack-sm">
                    <div className="flex-between" style={{ gap: 10, alignItems: "flex-start" }}>
                      <div className="flex-row" style={{ gap: 12 }}>
                        <div
                          className="testimonial-avatar"
                          style={{ backgroundColor: item.accent || "#2D5A45", width: 38, height: 38, fontSize: 13 }}
                          aria-hidden="true"
                        >
                          {item.initials || "ET"}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5 }}>{item.name}</div>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            {item.role} · {item.location} · {item.since}
                          </div>
                        </div>
                      </div>
                      <div className="flex-row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setEditingTestimonialId(item.docId);
                            setTestimonialForm({
                              name: item.name || "",
                              nameTa: item.nameTa || "",
                              initials: item.initials || "",
                              accent: item.accent || "#2D5A45",
                              role: item.role || "",
                              roleTa: item.roleTa || "",
                              location: item.location || "",
                              locationTa: item.locationTa || "",
                              since: item.since || "",
                              sinceTa: item.sinceTa || "",
                              quote: item.quote || "",
                              quoteTa: item.quoteTa || "",
                              order: item.order ?? item.displayOrder ?? 10,
                            });
                          }}
                        >
                          <Pencil size={13} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDeleteTestimonial(item.docId)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.55 }}>
                      “{item.quote}”
                    </p>
                    {item.quoteTa && (
                      <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.55 }}>
                        “{item.quoteTa}”
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form className="surface stack-sm" onSubmit={submitTestimonial}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>
                {editingTestimonialId ? "Edit Supporter Story" : "Add Supporter Story"}
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Name (EN) *</label>
                  <input className="input" value={testimonialForm.name} onChange={(e) => setTestimonialForm({ ...testimonialForm, name: e.target.value })} placeholder="e.g. Meena Sundaram" />
                </div>
                <div className="field-group">
                  <label className="field-label">Name (Tamil)</label>
                  <input className="input" value={testimonialForm.nameTa} onChange={(e) => setTestimonialForm({ ...testimonialForm, nameTa: e.target.value })} placeholder="மீனா சுந்தரம்" />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Role (EN)</label>
                  <input className="input" value={testimonialForm.role} onChange={(e) => setTestimonialForm({ ...testimonialForm, role: e.target.value })} />
                </div>
                <div className="field-group">
                  <label className="field-label">Role (Tamil)</label>
                  <input className="input" value={testimonialForm.roleTa} onChange={(e) => setTestimonialForm({ ...testimonialForm, roleTa: e.target.value })} />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Location (EN)</label>
                  <input className="input" value={testimonialForm.location} onChange={(e) => setTestimonialForm({ ...testimonialForm, location: e.target.value })} />
                </div>
                <div className="field-group">
                  <label className="field-label">Location (Tamil)</label>
                  <input className="input" value={testimonialForm.locationTa} onChange={(e) => setTestimonialForm({ ...testimonialForm, locationTa: e.target.value })} />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Since (EN)</label>
                  <input className="input" value={testimonialForm.since} onChange={(e) => setTestimonialForm({ ...testimonialForm, since: e.target.value })} />
                </div>
                <div className="field-group">
                  <label className="field-label">Order / Initials</label>
                  <div className="flex-row" style={{ gap: 8 }}>
                    <input className="input tabular" type="number" style={{ width: 80 }} value={testimonialForm.order} onChange={(e) => setTestimonialForm({ ...testimonialForm, order: Number(e.target.value) })} />
                    <input className="input" maxLength={3} placeholder="MS" value={testimonialForm.initials} onChange={(e) => setTestimonialForm({ ...testimonialForm, initials: e.target.value.toUpperCase() })} />
                  </div>
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Quote (EN) *</label>
                <textarea className="input" rows={3} value={testimonialForm.quote} onChange={(e) => setTestimonialForm({ ...testimonialForm, quote: e.target.value })} placeholder="Share the supporter's heartfelt message..." />
              </div>
              <div className="field-group">
                <label className="field-label">Quote (Tamil)</label>
                <textarea className="input" rows={3} value={testimonialForm.quoteTa} onChange={(e) => setTestimonialForm({ ...testimonialForm, quoteTa: e.target.value })} placeholder="ஆதரவாளரின் அன்பு வார்த்தைகள்..." />
              </div>
              <div className="flex-row" style={{ gap: 8 }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Plus size={14} aria-hidden="true" /> {editingTestimonialId ? "Save Changes" : "Publish Story"}
                </button>
                {editingTestimonialId && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setEditingTestimonialId(null);
                      setTestimonialForm(EMPTY_TESTIMONIAL);
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ── TAB 5: SOCIAL FEED POSTS CRUD ── */}
        {tab === "social" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="stack-sm">
              {socialPosts.length === 0 ? (
                <div className="surface" style={{ color: "var(--muted)", fontSize: 14 }}>
                  No cloud social posts yet. Publish an update on the right or load sample records above.
                </div>
              ) : (
                socialPosts.map((post) => (
                  <div key={post.docId} className="surface flex-row" style={{ gap: 16, alignItems: "flex-start" }}>
                    <img
                      src={resolveMediaSrc(post.imageUrl)}
                      alt={`${post.platform} post`}
                      style={{ width: 92, height: 70, objectFit: "cover", borderRadius: 4, flexShrink: 0 }}
                    />
                    <div className="stack-sm" style={{ flex: 1 }}>
                      <div className="meta-row">
                        <strong style={{ color: "var(--ink)" }}>{post.platform}</strong>
                        <span className="meta-sep">·</span>
                        <span>{post.handle}</span>
                        <span className="meta-sep">·</span>
                        <span>{post.timeLabel}</span>
                      </div>
                      <p style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.5 }}>{post.excerpt}</p>
                      <div className="flex-between" style={{ gap: 8 }}>
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>{post.metric}</span>
                        <div className="flex-row" style={{ gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setEditingSocialId(post.docId);
                              setSocialForm({
                                platform: post.platform || "Instagram",
                                handle: post.handle || "@eethaltrust",
                                excerpt: post.excerpt || "",
                                excerptTa: post.excerptTa || "",
                                timeLabel: post.timeLabel || "Today",
                                metric: post.metric || "",
                                postUrl: post.postUrl || "",
                                imageUrl: post.imageUrl || "preset:classroom",
                                order: post.order ?? 10,
                              });
                            }}
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleDeleteSocial(post.docId)}>
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form className="surface stack-sm" onSubmit={submitSocial}>
              <div className="flex-between">
                <strong style={{ fontSize: 14 }}>
                  {editingSocialId ? "Edit Social Post" : "Publish Social Update"}
                </strong>
                {editingSocialId && (
                  <button type="button" style={{ fontSize: 12, textDecoration: "underline" }} onClick={() => { setEditingSocialId(null); setSocialForm(EMPTY_SOCIAL); }}>
                    Cancel
                  </button>
                )}
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Platform</label>
                  <EditorialSelect
                    value={socialForm.platform}
                    onChange={(val) => setSocialForm({ ...socialForm, platform: val })}
                    options={[
                      { value: "Instagram", label: "Instagram" },
                      { value: "YouTube", label: "YouTube" },
                      { value: "LinkedIn", label: "LinkedIn" },
                      { value: "Facebook", label: "Facebook" },
                    ]}
                    ariaLabel="Social platform"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Handle</label>
                  <input className="input" value={socialForm.handle} onChange={(e) => setSocialForm({ ...socialForm, handle: e.target.value })} required />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Post Excerpt (English)</label>
                <textarea className="textarea" style={{ minHeight: 74 }} value={socialForm.excerpt} onChange={(e) => setSocialForm({ ...socialForm, excerpt: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Post Excerpt (Tamil optional)</label>
                <textarea className="textarea" style={{ minHeight: 62 }} value={socialForm.excerptTa} onChange={(e) => setSocialForm({ ...socialForm, excerptTa: e.target.value })} />
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="field-group">
                  <label className="field-label">Time Label</label>
                  <input className="input" placeholder="e.g. 2 days ago" value={socialForm.timeLabel} onChange={(e) => setSocialForm({ ...socialForm, timeLabel: e.target.value })} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Display Order</label>
                  <input className="input tabular" type="number" min="0" max="1000" value={socialForm.order} onChange={(e) => setSocialForm({ ...socialForm, order: Number(e.target.value) })} />
                </div>
              </div>
              <div className="field-group">
                <label className="field-label">Metric / Highlight</label>
                <input className="input" placeholder="e.g. 1.2k likes · 42 shares" value={socialForm.metric} onChange={(e) => setSocialForm({ ...socialForm, metric: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Thumbnail Preset or Image URL</label>
                <EditorialSelect
                  value={PRESET_IMAGES.some((p) => p.value === socialForm.imageUrl) ? socialForm.imageUrl : ""}
                  onChange={(val) => val && setSocialForm({ ...socialForm, imageUrl: val })}
                  options={[
                    { value: "", label: "Custom URL below" },
                    ...PRESET_IMAGES.map((p) => ({ value: p.value, label: p.label })),
                  ]}
                  ariaLabel="Thumbnail preset"
                />
                <input className="input mt-2" value={socialForm.imageUrl} onChange={(e) => setSocialForm({ ...socialForm, imageUrl: e.target.value })} required />
              </div>
              <div className="field-group">
                <label className="field-label">Original Post URL (optional)</label>
                <input className="input" placeholder="https://instagram.com/..." value={socialForm.postUrl} onChange={(e) => setSocialForm({ ...socialForm, postUrl: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary mt-2">
                <Plus size={15} aria-hidden="true" />
                {editingSocialId ? "Save Social Post" : "Publish to Social Feed"}
              </button>
            </form>
          </div>
        )}

        {/* ── TAB 6: STAFF TEAM ACCOUNTS ── */}
        {tab === "team" && (
          <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
            <div className="surface stack-sm">
              <div style={{ fontWeight: 600, fontSize: 15 }}>Authorized Staff & Admins</div>
              <p style={{ fontSize: 13, color: "var(--muted)" }}>
                Anyone listed below can sign in with their verified Google account to manage vouchers, sponsors, gallery media, social posts, and enquiries.
              </p>

              <div className="flex-between" style={{ paddingBlock: 12, borderBottom: "1px solid var(--rule)" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{BOOTSTRAPPED_ADMIN_EMAIL}</div>
                  <div style={{ fontSize: 12.5, color: "var(--muted)" }}>Primary Trust Owner · Protected</div>
                </div>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--forest-accent)" }}>Owner</span>
              </div>

              {adminsList.length === 0 ? (
                <p style={{ fontSize: 13.5, color: "var(--muted)", paddingTop: 8 }}>
                  No additional staff members added yet. Add a colleague's Google email on the right.
                </p>
              ) : (
                adminsList.map((member) => {
                  const isSelf = member.docId === user?.email?.toLowerCase() || member.docId === BOOTSTRAPPED_ADMIN_EMAIL;
                  return (
                    <div key={member.docId} className="flex-between" style={{ paddingBlock: 10, borderBottom: "1px solid var(--rule)", gap: 12 }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{member.displayName || member.email}</div>
                        <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{member.email}</div>
                      </div>
                      <div className="flex-row" style={{ gap: 8 }}>
                        <EditorialSelect
                          compact
                          value={member.role}
                          onChange={(val) => handleRoleChange(member.docId, member.displayName, val)}
                          disabled={isSelf}
                          options={[
                            { value: "staff", label: "Staff" },
                            { value: "admin", label: "Admin" },
                          ]}
                          ariaLabel={`Role for ${member.email}`}
                        />
                        {!isSelf && (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleRemoveStaff(member.docId)}>
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form className="surface stack-sm" onSubmit={submitStaff}>
              <strong style={{ fontSize: 14 }}>Invite Staff Account</strong>
              <p style={{ fontSize: 12.5, color: "var(--muted)" }}>
                Enter the colleague's verified Google email address. They will automatically gain CMS access upon signing in.
              </p>
              <div className="field-group">
                <label className="field-label">Google Email Address *</label>
                <input
                  type="email"
                  className="input"
                  placeholder="coordinator@eethaltrust.org"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Display Name</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Full name"
                  value={staffForm.displayName}
                  onChange={(e) => setStaffForm({ ...staffForm, displayName: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Role</label>
                <EditorialSelect
                  value={staffForm.role}
                  onChange={(val) => setStaffForm({ ...staffForm, role: val })}
                  options={[
                    { value: "staff", label: "Staff (CMS Editor)" },
                    { value: "admin", label: "Admin (Full Console)" },
                  ]}
                  ariaLabel="Staff role"
                />
              </div>
              <button type="submit" className="btn btn-primary mt-2">
                <UserPlus size={15} aria-hidden="true" /> Grant CMS Access
              </button>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}
