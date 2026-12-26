# Trust Website — Master Requirements Specification

> **ET_prod Alignment Note:** This Master Requirements Specification (v1.0) defines the complete product, storytelling, transparency, compliance, and operational baseline for the Charity Trust Digital Experience Platform. For the active technical implementation & 3-gateway payment ledger architecture (`React 19 + Vite 8 + Express 5 + PostgreSQL 19 et_trust + Razorpay / BillDesk / Paytm`), see [srs-v2.1.md](srs-v2.1.md) and [ADR-001 – ADR-006](adr/README.md).

## 1. Project overview

| Item | Requirement |
| --- | --- |
| Project | Charity Trust Digital Experience Platform |
| Platform | Responsive website with administrative portal |
| Primary audience | Donors, sponsors, companies, volunteers and visitors |
| Primary objective | Build credibility, communicate impact and facilitate donations |
| Core experience | Guided virtual journey through the trust |
| Geographic scope | India, with compliant international donation support where eligible |
| Status | Pre-development requirements |
| Version | 1.0 |

The platform must not be developed as a traditional charity landing page. It must function as a **digital trust experience, donation management platform, storytelling system and transparency portal**.

The donor should be able to discover the trust, understand its purpose, witness its activities, contribute financially and follow the measurable impact of that contribution.

## 2. Product objectives

- Build public confidence in the trust.
- Present authentic photographs, videos and activities.
- Create an immersive, emotionally meaningful visitor experience.
- Enable secure domestic donations.
- Enable legally compliant foreign contributions where applicable.
- Generate donation acknowledgements automatically.
- Support statutory tax certificates.
- Communicate with donors through email and WhatsApp.
- Publish financial information and verified impact.
- Attract corporate sponsors and CSR partners.
- Reduce the trust owner's manual administrative work.
- Allow nontechnical administrators to manage the website.

## 3. Target users and roles

| Role | Responsibilities |
| --- | --- |
| Visitor | Explore the trust and its activities |
| Donor | Donate, receive acknowledgement and follow impact |
| Recurring donor | Manage recurring contributions |
| Corporate sponsor | Explore CSR and sponsorship opportunities |
| Volunteer | Submit volunteering enquiries |
| Content administrator | Publish photographs, stories and videos |
| Finance administrator | Verify donations, expenses and receipts |
| Trust administrator | Manage operations and approvals |
| Super administrator | Manage users, permissions and configurations |

## 4. Website information architecture

The website shall contain the following major modules:

- Home
- Our Trust
- Our Mission and Vision
- Our Activities
- Impact Stories
- Financial Transparency
- Donate
- Corporate Sponsorship and CSR
- Photo and Video Gallery
- Volunteer
- News and Updates
- Contact
- Frequently Asked Questions
- Privacy Policy and Terms
- Administrative Portal

These modules shall remain interconnected through a guided storytelling experience rather than functioning as isolated pages.

# 5. UI/UX and visual design requirements

## 5.1 Visual identity

The website shall follow a warm, human-centred, nature-inspired design language.

- **Mild French Green:** `#DDE8D5` — suggested starting colour
- **Warm Ivory:** `#FFF8E9`
- **Hope Yellow:** `#F4C95D`
- **Warm Coral:** `#DB795F`

The final colour palette shall be confirmed after receiving the trust's logo and branding materials. Text contrast must meet accessibility requirements.

## 5.2 Design principles

- Authentic rather than artificial.
- Emotionally engaging without manipulating donors.
- Rich but purposeful animations.
- Premium editorial-style typography.
- Large, meaningful photographs.
- Colourful sections without visual clutter.
- Mobile-first design.
- Clear donation calls to action.
- Minimal unnecessary text.
- Respectful representation of beneficiaries.

The website shall not resemble a generic AI-generated charity template.

## 5.3 Homepage design concept

The homepage shall be an immersive storytelling journey.

The above are design-direction references, not the final trust branding.

### Homepage storyboard

- **Scene 01 — The welcome:** Full-screen cinematic introduction, trust name, a meaningful statement and a clear invitation to explore.
- **Scene 02 — Why we exist:** Introduce the social problem, the trust's origin and its mission through an interactive narrative.
- **Scene 03 — What we do:** Explore actual activities using expandable stories, photography and video.
- **Scene 04 — The people behind the numbers:** Present verified beneficiary stories with consent and respectful imagery.
- **Scene 05 — Where your money goes:** Interactive allocation charts, expenditure records, projects and supporting reports.
- **Scene 06 — Become part of the change:** Donation, volunteering, corporate sponsorship and contact options.

Each scene shall transition naturally into the next. Visitors must also be able to skip the experience and directly access any section.

## 5.4 Motion and interaction requirements

- Scroll-based storytelling.
- Smooth scene transitions.
- Purposeful parallax effects.
- Animated impact counters using real data.
- Interactive financial allocation visualisations.
- Cinematic image transitions.
- Expandable beneficiary stories.
- Interactive project timelines.
- Responsive micro-interactions.
- Loading and skeleton states.
- Reduced-motion mode for accessibility.

Animations must not delay essential content or reduce performance. Decorative animation must never substitute for real trust information.

# 6. Functional requirements

## 6.1 Home and trust information

**FR-001 — Trust introduction**  
The website shall display the trust's official name, logo, mission, vision, objectives, history and registration details.

**FR-002 — Leadership and governance**  
The website shall provide approved information about trustees, founders, leadership members and organisational responsibilities.

**FR-003 — Activities**  
Each activity shall support:
- Activity title.
- Description and objective.
- Date and location.
- Photographs and videos.
- Beneficiary statistics.
- Funds allocated and utilised, where approved.
- Related projects and outcomes.

**FR-004 — Stories**  
Administrators shall be able to publish stories, testimonials, interviews and verified impact reports.

## 6.2 Donation management

**FR-005 — Donation types**  
The platform shall support:
- One-time donations.
- Recurring donations, subject to gateway support.
- General-purpose donations.
- Campaign-specific donations.
- Memorial donations.
- Corporate sponsorships.
- Bank-transfer donations.
- QR-based donations.
- Eligible international donations.

**FR-006 — Donation form**  
The form shall collect:
- Donor name.
- Mobile number.
- Email address.
- Donation amount.
- Donation purpose.
- Billing address where required.
- PAN or other information where legally required.
- Donor category, including Indian citizen, NRI or foreign citizen where relevant.
- Consent for communication and privacy processing.

The exact mandatory fields shall be configurable according to legal and payment requirements.

**FR-007 — Secure payment integration**  
The payment module shall support eligible providers and payment methods.

Possible providers to evaluate:
- **Razorpay:** Domestic payment gateway candidate, subject to trust onboarding and applicable restrictions.
- **CCAvenue:** Gateway candidate for trust-specific onboarding and payment-method evaluation. *(Note: `ET_prod` v2.1 implements Razorpay, BillDesk v1.2, and Paytm per `ADR-001`.)*

The final provider shall be selected only after confirming pricing, trust eligibility, settlement account requirements and foreign-contribution compliance.

The website shall never store raw card numbers, CVV or banking credentials.

**FR-008 — Payment status management**  
The system shall support:
- Initiated.
- Pending.
- Successful.
- Failed.
- Cancelled.
- Refunded.
- Disputed, where applicable.

Donation records shall only be confirmed after verified payment notifications or approved bank reconciliation.

**FR-009 — Bank details and UPI QR**  
The donation page shall display approved:
- Account holder name.
- Bank name.
- Account number.
- IFSC code.
- UPI ID.
- UPI QR code.
- Branch information where appropriate.

Bank details shall be editable only by authorised administrators and protected by approval controls.

## 6.3 Donation acknowledgement and tax certificates

**FR-010 — Immediate acknowledgement**  
After a successful and verified donation, the system shall generate a unique donation reference and downloadable acknowledgement containing:
- Trust name and official details.
- Donor name.
- Donation reference.
- Amount and currency.
- Date.
- Donation purpose.
- Payment method.
- Thank-you message.
- Authorised signature or approved digital representation.

**FR-011 — Communication**  
The acknowledgement shall be sent through:
- Email.
- WhatsApp, where the donor has provided appropriate consent and the channel supports delivery.

Delivery status shall be tracked as queued, sent, delivered, failed or read where the provider exposes that information.

**FR-012 — Statutory tax certificate**  
The system shall support a separate tax-certificate workflow for eligible donations.

For the 2026–27 tax framework, the relevant Income-tax Act process uses **Form 113 and Form 114**. The trust's accountant must confirm applicability, filing deadlines, required donor details and the official certificate-generation procedure.

The website shall not promise instant tax certificates unless the approved statutory workflow supports that promise.

# 7. Financial transparency and donation journey

This is one of the most important modules in the entire platform.

The website shall explain not only how much money the trust receives, but how it is allocated, spent and converted into verified outcomes.

## 7.1 Public transparency dashboard

The dashboard shall support:
- Total donations received.
- Total expenditure.
- Funds available.
- Project-wise allocation.
- Category-wise expenditure.
- Administrative expenses.
- Programme expenses.
- Financial-year selection.
- Campaign-level summaries.
- Published annual reports.
- Audited financial statements.
- Approved supporting documents.

The public dashboard shall not expose private donor details, beneficiary-sensitive information or confidential banking records.

## 7.2 Donation lifecycle

1. **Donor contributes** — Payment gateway, bank transfer or approved foreign contribution
2. **Payment verified** — Webhook verification or authorised manual reconciliation
3. **Donation recorded** — Unique reference and acknowledgement generated
4. **Funds allocated** — Linked to a campaign, project or general fund
5. **Expense recorded** — Approved expense, invoice and supporting evidence
6. **Project execution** — Activities, milestones and beneficiaries reached
7. **Impact verified** — Photographs, reports and outcome metrics reviewed
8. **Transparency updated** — Aggregated public information published after approval

The system must distinguish between actual donation records, allocations, expenditure and impact evidence. It must not automatically imply that an individual donation paid for a particular beneficiary unless that relationship is documented.

## 7.3 Illustrative fund allocation visualisation

*Example only — not actual trust financial data*

- **Total illustrative funds received:** `₹10,00,000`
- Programme activities: `₹4,50,000`
- Community support: `₹2,50,000`
- Operations: `₹2,00,000`
- Remaining balance: `₹1,00,000`

Actual allocation categories and financial figures must be supplied and approved by the trust.

# 8. Gallery and content management

## 8.1 Photo gallery

The gallery shall support:
- Event-wise albums.
- Activity-wise categorisation.
- Multiple image uploads.
- Captions and dates.
- Full-screen viewing.
- Image optimisation.
- Thumbnail generation.
- Consent and publishing status.
- Featured photographs.

## 8.2 Video gallery

- YouTube and other approved embedded videos.
- Direct video uploads where supported.
- Video thumbnails.
- Descriptions and captions.
- Event associations.
- Featured videos.
- Accessible captions and transcripts where possible.

## 8.3 Social-media integration

The trust's social accounts shall be linked to the website.

The integration shall support:
- Displaying recent eligible social posts.
- Showing thumbnails, captions and publication dates.
- Linking to the original content.
- Manual content selection and approval.
- Cached content when a social API is unavailable.
- Automatic synchronisation where official platform APIs permit it.

Automatic importing of every social post cannot be guaranteed. Instagram, Facebook, YouTube and LinkedIn have different API access, permission and commercial-use restrictions. An approved manual publishing workflow shall be available as a fallback.

# 9. Sponsors, companies and CSR

The website shall showcase associated sponsors, donors and corporate partners.

*Illustrative sponsor marquee — placeholder logos: Company A · Partner B · Sponsor C*

Requirements:
- Smooth horizontal sponsor marquee.
- Sponsor logos and names.
- Sponsor profiles and website links.
- Partnership descriptions.
- CSR programme information.
- Sponsorship enquiry form.
- Downloadable approved trust profile or CSR brochure.
- Sponsor visibility controls.
- Mobile-friendly static fallback.

Sponsor logos shall only be published with authorisation. The marquee shall pause on interaction and respect reduced-motion preferences.

# 10. Contact, enquiries and communication

## 10.1 Contact module

The website shall provide:
- Official contact number.
- Email address.
- WhatsApp contact.
- Physical address.
- Working hours.
- Embedded map, if approved.
- General enquiry form.
- Donation-related enquiry form.
- Sponsorship enquiry form.
- Volunteer enquiry form.

## 10.2 Automated replies

Upon submitting an enquiry, the visitor shall receive an immediate on-screen confirmation.

An automated email and, where appropriately consented and configured, WhatsApp acknowledgement shall include:
- Enquiry reference.
- Submission date.
- Enquiry category.
- Expected response timeframe.
- Official contact details.

The administration portal shall support enquiry assignment, status tracking, internal notes and response history.

WhatsApp Business API onboarding, template approvals and messaging charges shall be included in the integration scope.

# 11. Administrative portal requirements

The administrative portal shall be a secure, role-based management system.

## 11.1 Dashboard

- Total donations.
- Pending payments.
- Monthly contributions.
- Active campaigns.
- Recent enquiries.
- Pending approvals.
- Expense summaries.
- Receipt and communication status.

## 11.2 Content management

Administrators shall be able to:
- Edit website content.
- Upload images and videos.
- Create activities and events.
- Publish impact stories.
- Manage banners.
- Update FAQs.
- Manage sponsor logos.
- Approve social-media content.
- Schedule publications.

Routine content changes shall not require a developer.

## 11.3 Donation administration

- View and filter donations.
- Search by donor, date or reference.
- Export authorised reports.
- Verify manual bank transfers.
- Manage refunds and reconciliation.
- Track recurring donations.
- Generate acknowledgements.
- Monitor tax-certificate status.
- Resend failed notifications.

## 11.4 Finance and transparency administration

- Create projects and campaigns.
- Record fund allocations.
- Record expenditures.
- Upload invoices and evidence.
- Associate expenses with projects.
- Maintain approval workflows.
- Publish approved financial summaries.
- Export finance reports.

This module is a trust-level donation and transparency system, not a replacement for a full statutory accounting application unless separately specified.

## 11.5 Security administration

- Role-based access control.
- Multi-factor authentication for administrators.
- Secure login.
- Password reset.
- Session management.
- Audit logs.
- Activity history.
- Access revocation.
- Approval history.

# 12. Recommended technical architecture

Based on your preference for building maintainable, production-oriented applications, I would recommend a modular architecture rather than a collection of third-party plugins.

| Layer | Recommended technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| Motion | Motion for React, GSAP where justified |
| Backend | Python, FastAPI |
| Database | PostgreSQL |
| Background jobs | Celery or an equivalent job queue |
| Cache | Redis, if required |
| Media storage | Amazon S3 or Cloudinary |
| Email | Amazon SES or equivalent |
| WhatsApp | Approved WhatsApp Business API provider |
| Payments | Eligible, verified payment gateway |
| Monitoring | Sentry and infrastructure monitoring |
| Hosting | Vercel plus managed backend infrastructure, or an equivalent deployment |
| Source control | Git and GitHub |
| Deployment | CI/CD pipeline |

This is a proposed stack, not a mandatory requirement. A simpler managed CMS-based architecture may be more economical if the trust primarily needs content publishing and donations.

## 12.1 Core database entities

- Users.
- Roles and permissions.
- Donors.
- Donations.
- Payment transactions.
- Campaigns.
- Projects.
- Fund allocations.
- Expenses.
- Receipts.
- Tax certificates.
- Activities.
- Stories.
- Media assets.
- Sponsors.
- Enquiries.
- Notifications.
- Social posts.
- Audit logs.

## 12.2 Payment processing workflow

Duplicate payment notifications shall not generate duplicate donation records or receipts. Failed notifications shall be retried safely, and administrators shall be able to reconcile unresolved payments.

# 13. Non-functional requirements

## 13.1 Performance

- Optimised images and videos.
- Lazy loading.
- CDN-based asset delivery.
- Server-side rendering or static generation where appropriate.
- Minimal unnecessary JavaScript.
- Graceful loading states.
- Target good Core Web Vitals under normal mobile network conditions.
- Avoid blocking the donation workflow with animations.

## 13.2 Responsive compatibility

The website shall support:
- Mobile phones.
- Tablets.
- Laptops.
- Desktop computers.
- Modern Chrome, Safari, Firefox and Edge browsers.

## 13.3 Accessibility

- WCAG 2.2 AA as the target.
- Keyboard navigation.
- Accessible colour contrast.
- Screen-reader-friendly content.
- Alternative text for images.
- Video captions.
- Reduced-motion support.
- Accessible donation and enquiry forms.
- Clear error messages.

## 13.4 Security

- HTTPS throughout.
- Secure secret management.
- Input validation.
- Protection against XSS, CSRF where applicable, SQL injection and common OWASP risks.
- Payment webhook signature verification.
- Rate limiting.
- Administrator MFA.
- Encryption of sensitive data.
- Database backups.
- Audit logging.
- Vulnerability scanning.
- Dependency updates.
- Restricted access to financial records.

## 13.5 Privacy and compliance

The platform shall account for India's Digital Personal Data Protection Act and applicable rules, alongside tax and FCRA obligations.

Requirements include:
- Privacy notice.
- Consent records.
- Purpose-specific data collection.
- Communication preference management.
- Restricted access to personal information.
- Retention and deletion policies.
- Data breach response procedures.
- Secure handling of PAN and financial records.
- Beneficiary image and story consent.

The trust must appoint an appropriate legal/accounting reviewer to confirm its specific obligations.

# 14. Testing and acceptance criteria

| Test area | Expected result |
| --- | --- |
| Mobile usability | All critical features work on common screen sizes |
| Donation checkout | Successful, failed and cancelled payments handled correctly |
| Webhooks | Invalid notifications rejected |
| Duplicate events | No duplicate donations or acknowledgements |
| Email delivery | Verified donations trigger correct acknowledgement |
| WhatsApp | Consent and delivery states recorded |
| Bank transfers | Authorised reconciliation required |
| Admin access | Users cannot access unauthorised modules |
| Finance dashboard | Totals reconcile with approved records |
| Social integration | API failure does not break the website |
| Accessibility | Critical journeys pass accessibility testing |
| Backup recovery | Restoration procedure tested before launch |

The following end-to-end journeys shall be demonstrated before handover:

1. Visitor discovers the trust and completes a donation.
2. Donor receives an acknowledgement.
3. Finance administrator reconciles and allocates funds.
4. Project administrator records expenditure and impact.
5. Approved financial information appears publicly.
6. Visitor submits an enquiry and receives an acknowledgement.
7. Administrator publishes a new story without developer assistance.

# 15. Hosting, deployment and maintenance

## 15.1 Development environments

- Local development.
- Staging and testing.
- Production.

## 15.2 Deployment requirements

- Custom domain configuration.
- SSL certificate.
- Automated deployment pipeline.
- Database migrations.
- Environment-variable management.
- Production backups.
- Error monitoring.
- Uptime monitoring.
- Rollback procedure.
- Documentation and handover.

## 15.3 Maintenance scope

Maintenance should be contracted separately from development and define:
- Security updates.
- Dependency upgrades.
- Hosting monitoring.
- Backup verification.
- Bug fixes.
- Payment integration maintenance.
- API changes.
- Minor content support.
- Incident response.
- Monthly performance reporting.

New modules, major redesigns and additional integrations should be treated as separately approved change requests.

# 16. Development phases and timeline

An indicative delivery schedule, assuming timely content, approvals and payment onboarding:

| Phase | Scope | Duration |
| --- | --- | --- |
| 1 | Discovery, requirements and compliance review | 1 week |
| 2 | Sitemap, wireframes and UX storyboard | 1–2 weeks |
| 3 | Visual design and prototype | 2 weeks |
| 4 | Frontend and backend development | 3–5 weeks |
| 5 | Payments, notifications and transparency | 2–3 weeks |
| 6 | Testing, content population and security review | 1–2 weeks |
| 7 | Launch, training and handover | 1 week |

**Estimated total: 10–16 weeks.**

Payment onboarding, legal approvals, social API access and content readiness may extend the schedule.

# 17. Development quotation and budget

The following is an indicative planning estimate in INR, not a vendor quotation or a verified market price. Final pricing requires an agreed scope and infrastructure selection.

| Module | Estimated cost |
| --- | --- |
| Discovery and requirements | ₹10,000–₹25,000 |
| Premium UI/UX and storyboard | ₹25,000–₹60,000 |
| Responsive frontend and motion | ₹40,000–₹90,000 |
| Backend and administration portal | ₹50,000–₹1,00,000 |
| Donation and receipt integration | ₹25,000–₹50,000 |
| Transparency and impact module | ₹25,000–₹50,000 |
| Social, email and WhatsApp integration | ₹15,000–₹35,000 |
| Testing, deployment and training | ₹15,000–₹35,000 |
| **Indicative total** | **₹2.05–₹4.45 lakh** |

A simpler first release without the advanced finance and storytelling modules could reduce the initial investment. A highly customised cinematic experience, donor portal, multilingual content, CRM integrations and advanced accounting would increase it.

## Recurring operational costs

| Item | Estimated range |
| --- | --- |
| Domain | ₹800–₹2,000/year |
| Hosting and infrastructure | ₹1,500–₹8,000/month |
| Maintenance | ₹8,000–₹25,000/month |
| Email | Usage-based |
| WhatsApp | Provider and usage-based |
| Payment gateway | Transaction-based |
| Media storage and CDN | Usage-based |
| Legal/accounting review | Separate professional fees |

Taxes and applicable third-party charges are additional. The trust should own the domain, hosting accounts, payment gateway account and source-code repository.

# 18. Client-provided requirements before development

The trust must provide the following before final design and implementation.

## Organisation and compliance

- Official trust name and registration certificate.
- Trust deed and registration details.
- PAN and applicable tax registration details.
- Current 80G approval, if applicable.
- FCRA registration or prior-permission documentation, if applicable.
- Official registered address.
- Trustee and authorised signatory details.
- Approved legal and privacy content.

## Branding and content

- Logo and brand guidelines.
- Trust photographs and videos.
- Mission and vision.
- History and founder story.
- Activity descriptions.
- Beneficiary stories with consent.
- Impact statistics and their supporting records.
- Sponsor logos and permissions.
- Social-media account access or approved connection process.

## Donation and finance

- Official contact number and email.
- Bank account details.
- UPI ID and QR code.
- Approved donation categories.
- Receipt format and authorised signature.
- Tax-certificate process confirmed by the accountant.
- Approved financial reports and transparency data.

## Operational decisions

- Administrative users and responsibilities.
- Approval workflow.
- Payment gateway account ownership.
- Website languages.
- Content publishing responsibilities.
- Maintenance contact.
- Launch date and acceptance authority.

# 19. Recommended release strategy

I would divide the product into two releases rather than delaying the entire website until every advanced feature is ready.

| Release | Deliverables |
| --- | --- |
| **Release 1 — Launch** | Immersive homepage, trust information, activities, gallery, domestic donations, acknowledgements, contact forms, sponsors, basic administration and transparency reports |
| **Release 2 — Advanced** | Interactive fund journey, detailed project expenditure, impact tracking, recurring donations, automated social feeds, advanced CSR workflows, donor accounts and eligible international payments |

International payments may launch in Release 1 only if all legal, banking and gateway approvals are ready.

# 20. Definition of completion

The project shall be considered ready for launch when:

- The approved visual experience is implemented.
- All essential content is populated.
- Domestic donation flows work end to end.
- Receipts and notifications are verified.
- Financial information matches approved records.
- Administrative roles are configured.
- Mobile and accessibility testing is completed.
- Security checks and backups are in place.
- The trust team has received training.
- The trust's authorised representative has approved the production release.

**My recommendation:** Position this project as a **Charity Trust Digital Experience and Donation Management Platform**, not simply a charity website. That distinction matters because the actual value is not just the pages or animations—it is the combination of storytelling, credibility, verified financial transparency and dependable donation operations.
