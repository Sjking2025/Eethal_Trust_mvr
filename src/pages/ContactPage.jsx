import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  LogIn,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
} from "lucide-react";
import { TRUST } from "../data/trustData";
import { generateTicketId, getEnquiries, saveEnquiry } from "../lib/storage";
import { ApiRequestError } from "../lib/apiClient";
import { isValidEmail, isValidPhoneDigits } from "../lib/validators";
import { fetchEnquiriesCloud, saveEnquiryCloud } from "../lib/trustStore";
import { useAuth } from "../lib/authContext";
import { AnimatePresence, motion } from "framer-motion";
import { LanguageToggle, useLang } from "../lib/i18n";
import { useToast } from "../components/Shell";
import { BotanicalArc, EDITORIAL_EASE, RevealBlock } from "../components/MotionPrimitives";
import { CornerDotMatrixSvg, GouacheBrushUnderlineSvg } from "../components/EditorialGraphics";
import { EditorialSelect } from "../components/EditorialSelect";
import { SocialLinks } from "../components/SocialLinks";

const TOPICS = [
  "General Enquiry",
  "CSR Partnership",
  "Campus Visit Booking",
  "Volunteer & Teaching",
  "80G Tax Receipt Help",
];

function formatCloudDate(ts) {
  if (!ts) return "Just now";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return "Just now";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ContactPage() {
  const [params] = useSearchParams();
  const showToast = useToast();
  const { user, sessionEpoch, isAdmin, isVerified, openAuthModal } = useAuth();
  const { t } = useLang();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState(params.get("topic") || TOPICS[0]);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [enquiries, setEnquiries] = useState(() => getEnquiries());
  const [cloudMode, setCloudMode] = useState(false);

  useEffect(() => {
    if (!user) {
      setCloudMode(false);
      if (sessionEpoch > 0) {
        setEnquiries([]);
        setSubmitted(null);
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
        setErrors({});
      } else {
        setEnquiries(getEnquiries());
      }
      return;
    }
    setName(user.displayName || "");
    setEmail(user.email || "");
    setPhone(user.phoneNumber || "");
    if (!isVerified) {
      setEnquiries([]);
      setCloudMode(false);
      return;
    }

    let active = true;
    setEnquiries([]);
    fetchEnquiriesCloud(user.uid, isAdmin)
      .then((docs) => {
        if (!active || !docs) return;
        setCloudMode(true);
        setEnquiries(
          docs.map((d) => ({
            ticketId: d.ticketId,
            name: d.name,
            email: d.email,
            phone: d.phone,
            topic: d.topic,
            status: d.status || "Open",
            timestamp: formatCloudDate(d.createdAt),
          }))
        );
      })
      .catch((error) => {
        console.warn("Enquiry cloud fetch failed:", error?.message || error);
        if (active) setCloudMode(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid, isAdmin, isVerified, sessionEpoch]);

  function validate() {
    const next = {};
    if (name.trim().length < 2) next.name = "Please share your name.";
    if (!isValidEmail(email)) next.email = "Enter a valid email address.";
    if (!isValidPhoneDigits(phone)) next.phone = "Enter a valid phone / WhatsApp number.";
    if (message.trim().length < 10) next.message = "Please include a brief note (at least 10 characters).";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate() || submitting) return;

    setSubmitting(true);
    const record = {
      ticketId: generateTicketId(),
      timestamp: new Date().toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      topic,
      message: message.trim(),
      status: "Open",
    };

    try {
      await saveEnquiryCloud(record, isVerified ? user?.uid : null);
      if (user && isVerified) {
        setCloudMode(true);
        setEnquiries((prev) => [record, ...prev]);
        showToast(`Enquiry ${record.ticketId} saved to Staff CMS & auto-reply ready`);
      } else {
        const next = saveEnquiry(record);
        setEnquiries(next);
        showToast(`Enquiry ${record.ticketId} received — confirmation ready`);
      }
      setSubmitted(record);
      setMessage("");
      if (!user) {
        setName("");
        setEmail("");
      }
      setPhone("");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status < 500) {
        showToast(error.message || "Please check your enquiry details and try again.");
        setErrors((prev) => ({ ...prev, form: error.message }));
        return;
      }
      console.warn("Enquiry cloud submit unavailable, saved locally:", error?.message || error);
      const next = saveEnquiry(record);
      setEnquiries(next);
      setSubmitted(record);
      showToast(`Saved locally (${record.ticketId}) — could not reach cloud right now`);
    } finally {
      setSubmitting(false);
    }
  }

  function handleSignIn() {
    openAuthModal();
  }

  return (
    <main id="main" className="page-shell" tabIndex={-1}>
      <section className="container">
        <RevealBlock className="flex-between" style={{ alignItems: "flex-start", gap: 16 }}>
          <div>
            <div className="flex-row" style={{ gap: 12 }}>
              <span className="kicker kicker-accent">{t.contact.kicker}</span>
              <BotanicalArc />
            </div>
            <h1 className="h-display mt-3" style={{ fontSize: "clamp(2.4rem, 4.6vw, 4rem)" }}>
              {t.contact.title}
            </h1>
            <GouacheBrushUnderlineSvg opacity={0.6} />
            <p className="prose-body mt-3">{t.contact.sub}</p>
          </div>
          <LanguageToggle compact />
        </RevealBlock>

        {/* Prominent Helpline Strip */}
        <RevealBlock delay={0.1} className="surface-ochre mt-6 grid-3 ed-frame" style={{ gap: 24 }}>
          <CornerDotMatrixSvg className="ph3-helpline-dots" cols={5} rows={4} color="var(--forest-accent)" opacity={0.12} />
          <div>
            <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
              <Phone size={16} aria-hidden="true" style={{ color: "var(--terracotta)" }} />
              Official Donor Helpline
            </div>
            <div className="font-display tabular mt-2" style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1 }}>
              {TRUST.helpline}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
              {TRUST.helplineLabel}
            </div>
          </div>

          <div>
            <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
              <Clock size={16} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
              Campus Visiting Hours
            </div>
            <div className="mt-2" style={{ fontSize: 15, fontWeight: 500 }}>{TRUST.hours}</div>
            <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
              Observe midday kitchen & classes by appointment
            </div>
          </div>

          <div>
            <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
              <MapPin size={16} aria-hidden="true" style={{ color: "var(--ink)" }} />
              Trust Campus Address
            </div>
            <div className="mt-2" style={{ fontSize: 13.5, color: "var(--ink-soft)" }}>
              {TRUST.address}
            </div>
          </div>
        </RevealBlock>

        <RevealBlock delay={0.14} className="mt-4">
          <SocialLinks variant="light" />
        </RevealBlock>

        <div className="grid-2-uneven mt-6" style={{ alignItems: "start" }}>
          <AnimatePresence mode="wait">
          {submitted ? (
            <motion.div
              key="contact-submitted"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.36, ease: EDITORIAL_EASE }}
              className="surface stack-lg"
            >
              <div>
                <div className="flex-row" style={{ color: "var(--forest-accent)", fontWeight: 600, fontSize: 14 }}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  Enquiry Logged ({submitted.ticketId})
                </div>
                <h2 className="h-section mt-2">We received your message, {submitted.name}.</h2>
                <p className="prose-body mt-2">
                  Our campus donor desk has logged your enquiry and will respond promptly within one business day.
                  Here is your instant acknowledgment summary.
                </p>
              </div>

              <div className="grid-2" style={{ gap: 16 }}>
                <div className="surface-soft stack-sm">
                  <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                    <MessageCircle size={15} aria-hidden="true" style={{ color: "var(--forest-accent)" }} />
                    WhatsApp Acknowledgment
                  </div>
                  <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                    To <strong>{submitted.phone}</strong>: “Namaste {submitted.name}, thank you for contacting {TRUST.name}.
                    Your enquiry <strong>{submitted.ticketId}</strong> ({submitted.topic}) is logged. Our donor desk will reply within 1 business day.”
                  </p>
                </div>

                <div className="surface-mist stack-sm">
                  <div className="flex-row" style={{ fontWeight: 600, fontSize: 13.5 }}>
                    <Mail size={15} aria-hidden="true" />
                    Email Acknowledgment
                  </div>
                  <p style={{ fontSize: 13, lineHeight: 1.55, color: "var(--ink-soft)" }}>
                    To <strong>{submitted.email}</strong>: Subject “Ticket {submitted.ticketId} Received — {TRUST.name}”.
                    Includes campus visit guide and direct helpline {TRUST.helpline}.
                  </p>
                </div>
              </div>

              <div>
                <button type="button" className="btn btn-outline" onClick={() => setSubmitted(null)}>
                  Send another enquiry
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="contact-form"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.36, ease: EDITORIAL_EASE }}
              className="surface stack-md"
              onSubmit={handleSubmit}
              noValidate
            >
              <div style={{ fontWeight: 600, fontSize: 15 }}>Send an Enquiry</div>

              {errors.form && (
                <div
                  className="surface-soft"
                  role="alert"
                  style={{ padding: "10px 14px", fontSize: 13, color: "var(--terracotta)", borderLeft: "3px solid var(--terracotta)" }}
                >
                  {errors.form}
                </div>
              )}

              <div className="grid-2" style={{ gap: 16 }}>
                <div className="field-group">
                  <label htmlFor="enq-name" className="field-label">Your Name *</label>
                  <input
                    id="enq-name"
                    type="text"
                    className="input"
                    placeholder="Full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  {errors.name && <span className="field-error">{errors.name}</span>}
                </div>
                <div className="field-group">
                  <label htmlFor="enq-phone" className="field-label">WhatsApp / Phone *</label>
                  <input
                    id="enq-phone"
                    type="tel"
                    className="input tabular"
                    placeholder="+91 98200 12345"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  {errors.phone && <span className="field-error">{errors.phone}</span>}
                </div>
              </div>

              <div className="grid-2" style={{ gap: 16 }}>
                <div className="field-group">
                  <label htmlFor="enq-email" className="field-label">Email Address *</label>
                  <input
                    id="enq-email"
                    type="email"
                    className="input"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {errors.email && <span className="field-error">{errors.email}</span>}
                </div>
                <div className="field-group">
                  <label htmlFor="enq-topic" className="field-label">Topic</label>
                  <EditorialSelect
                    id="enq-topic"
                    value={topic}
                    onChange={setTopic}
                    options={TOPICS.map((item) => ({ value: item, label: item }))}
                    ariaLabel="Topic"
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="enq-message" className="field-label">Message *</label>
                <textarea
                  id="enq-message"
                  className="textarea"
                  placeholder="Share how we can help — campus visit date, CSR brief, or tax receipt question."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                {errors.message && <span className="field-error">{errors.message}</span>}
              </div>

              <div className="flex-between" style={{ gap: 12 }}>
                <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                  {user && isVerified
                    ? "Signed in — enquiry will be saved to your account."
                    : "Instant confirmation shown immediately upon submit."}
                </span>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Submitting…" : "Submit Enquiry"}
                </button>
              </div>
              {!user && (
                <div className="flex-between" style={{ paddingTop: 10, borderTop: "1px solid var(--rule)", gap: 12 }}>
                  <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                    Sign in to track enquiries inside the trust cloud inbox.
                  </span>
                  <button type="button" className="btn btn-outline" onClick={handleSignIn} style={{ padding: "7px 14px", fontSize: 13 }}>
                    <LogIn size={14} aria-hidden="true" /> Sign in
                  </button>
                </div>
              )}
            </motion.form>
          )}
          </AnimatePresence>

          <aside className="surface stack-sm">
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              {cloudMode ? "Your Cloud Enquiries" : "Recent Local Enquiries"}
            </div>
            {enquiries.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--muted)" }}>
                {cloudMode
                  ? "No cloud enquiries yet. Submitted messages appear here and in the Staff Admin CMS."
                  : "Submitted enquiries are logged locally here with ticket IDs so you can inspect the automated reply flow."}
              </p>
            ) : (
              <div className="stack-sm">
                {enquiries.slice(0, 5).map((item) => (
                  <div key={item.ticketId} style={{ paddingBottom: 10, borderBottom: "1px solid var(--rule)" }}>
                    <div className="flex-between">
                      <span className="tabular" style={{ fontSize: 12.5, fontWeight: 600 }}>{item.ticketId}</span>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{item.timestamp}</span>
                    </div>
                    <div className="flex-between" style={{ marginTop: 2 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500 }}>{item.topic}</span>
                      {item.status && (
                        <span style={{ fontSize: 11.5, color: "var(--forest-accent)", fontWeight: 600 }}>
                          {item.status}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{item.name} · {item.email}</div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </section>
    </main>
  );
}
