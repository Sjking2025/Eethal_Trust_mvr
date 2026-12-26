import React, { createContext, useContext, useEffect, useState } from "react";

const LANG_KEY = "eethal_lang_v1";

const DICT = {
  ta: {
    brand: "ஈதல் அறக்கட்டளை",
    tagline: "அன்பும் உதவியும். கல்வி, உணவு, சமூக நலன்.",
    location: "தமிழ்நாடு & கிராமப்புற இந்தியா",
    nav: {
      tour: "வளாகம்",
      transparency: "கணக்கு",
      gallery: "புகைப்படங்கள்",
      contact: "தொடர்புக்கு",
      signIn: "உள்நுழைக",
      verifyEmail: "சரிபார்",
      donate: "உதவ",
      admin: "நிர்வாகம்",
    },
    drawer: {
      campusOpen: "எப்போதும் திறந்த முற்றம்",
      campusQuote: "உங்கள் சிறிய உதவி, ஒரு வாழ்க்கையின் ஒளியாக மாறட்டும்.",
      close: "மூடு",
      supportChild: "இப்போது உதவுங்கள்",
      demoNote: "ஈதல் அறக்கட்டளை · 80G & FCRA பதிவு பெற்றது",
      routes: {
        "/": ["வளாகப் பயணம்", "காலை முதல் மாலை வரை எங்கள் ஒரு நாள்"],
        "/programs": ["நமது பணிகள்", "வளாக வரைபடம், கல்வி, உணவு, நலன்"],
        "/transparency": ["வெளிப்படையான கணக்கு", "உங்கள் உதவி எங்கே செல்கிறது"],
        "/donate": ["உதவ & 80G ரசீது", "திட்டங்கள், UPI QR, வங்கி விவரம்"],
        "/gallery": ["புகைப்படங்கள் & பதிவுகள்", "களக் காட்சிகள் மற்றும் காணொளிகள்"],
        "/sponsors": ["துணை நிற்பவர்கள்", "நண்பர்களும் நிறுவனங்களும்"],
        "/contact": ["எங்களிடம் பேச", "வளாக வருகை மற்றும் உதவி எண்"],
        "/admin": ["நிர்வாகப் பக்கம்", "ரசீதுகள், ஆதரவாளர்கள், பதிவேடு"],
      },
    },
    home: {
      heroTitle: "இருளில் இருந்து வெளிச்சத்திற்கு.",
      heroSub: "உங்கள் சிறிய உதவி, ஒரு வாழ்க்கையின் ஒளியாக மாறட்டும்.",
      beginTour: "உள்ளே வாருங்கள்",
      exploreFunds: "கணக்கைப் பாருங்கள்",
      gateKicker: "யாதும் ஊரே யாவரும் கேளிர் · 07:00",
      gateTitle: "எல்லோரும் நம் குடும்பம்.",
      gateBody: "பத்து கிராமக் குழந்தைகள். ஒரே அன்பான முற்றம்.",
      stepClass: "வகுப்பறைக்குச் செல்",
      readPrograms: "அனைத்துப் பணிகள்",
      openIndex: "பட்டியல்",
      stats: [
        "நம்முடன் படிக்கும் குழந்தைகள்",
        "இந்த ஆண்டு வழங்கிய சூடான உணவுகள்",
        "நேரடியாக குழந்தைகளுக்குச் சேரும் பங்கு",
      ],
      classKicker: "எண் எழுத்து இகழேல் · 09:00",
      classTitle: "அச்சம் இல்லாமல் படிக்கட்டும்.",
      classBody: "18 குழந்தைகளுக்கு ஒரு அன்பான ஆசிரியர்.",
      classMeta: ["பட்ஜெட்டில் 32%", "புத்தகத் தொகுப்பு ₹650", "9 ஆசிரியர்கள்"],
      seeClassroom: "மேலும் அறிய",
      nextKitchen: "அடுத்து: சமையலறை",
      kitchenKicker: "12:30 · மதிய உணவு",
      kitchenTitle: "பசி இல்லாத ஒரு மதியம்.",
      kitchenBody: "அன்போடு சமைத்த சூடான உணவு, வெறும் ₹32.",
      mealCostLabel: "ஒரு முழு உணவு",
      mealCostBreak: "தானியம் ₹14 · காய்கறி ₹9 · எரிபொருள் ₹4 · சமையல் ₹5",
      sponsorMeals: "50 உணவுகள் வழங்க",
      nextLibrary: "அடுத்து: நூலகம்",
      libKicker: "ஓடி விளையாடு பாப்பா · 15:00",
      libTitle: "புத்தகமும் சிரிப்பும்.",
      libBody: "பள்ளி முடிந்த பிறகும் குழந்தைகளுக்கான பாதுகாப்பான இடம்.",
      libMeta: ["1,240 கதைப் புத்தகங்கள்", "தமிழ் & ஆங்கிலம்"],
      browseGallery: "புகைப்படங்களைப் பார்",
      gardenKicker: "17:00 · சமூக நலன்",
      gardenTitle: "அம்மா கை அன்பு.",
      gardenBody: "தாய்மார்கள் வளர்க்கும் காய்கறி, குழந்தைகளுக்கு உணவு.",
      gardenMeta: ["18 தாய்மார்கள்", "40% கீரை இங்கிருந்து", "குடும்ப வருமானம்"],
      gardenBtn: "விவரங்கள்",
      nextFunds: "அடுத்து: கணக்கு",
      fundsKicker: "18:30 · திறந்த கணக்கு",
      fundsTitle: "ஒளிவு மறைவற்ற கணக்கு.",
      fundsBody: "உங்கள் உதவி எங்கே சேர்கிறது என நேராகப் பாருங்கள்.",
      simLabel: "உங்கள் உதவித் தொகை",
      openLedger: "முழுப் பதிவேடு",
      auditTitle: "2025–26 தணிக்கை பகிர்வு",
      fcraNote: "வங்கி, UPI QR மற்றும் FCRA வசதி உள்ளது",
      partnersKicker: "இயல்வது கரவேல் · 20:00",
      partnersTitle: "நல்ல மனங்கள் ஒன்றாக.",
      allPartners: "அனைத்து நண்பர்கள்",
      fullSocial: "சமூகப் பதிவுகள்",
      closingKicker: "ஈதல் இசைபட வாழ்தல் · 21:30",
      closingTitle: "ஒரு சின்ன உதவி, பெரிய மாற்றம்.",
      closingBody: "இன்றே கைகொடுங்கள். உடனடி 80G ரசீது பெறுங்கள்.",
      donateBtn: "இப்போது உதவுங்கள்",
      bankBtn: "வங்கி & UPI QR",
      helpline: "உதவி எண்",
      replay: "மீண்டும் பார்",
      dock: ["வாயில்", "வகுப்பு", "உணவு", "நூலகம்", "தோட்டம்", "கணக்கு", "நண்பர்கள்", "சேவை", "உதவ"],
      tierTitle: "ஒரு குழந்தைக்கு உதவு",
    },
    transparency: {
      kicker: "வெளிப்படையான கணக்கு · 2025–26",
      title: "ஒவ்வொரு ரூபாயும் வெளிச்சத்தில்.",
      sub: "உங்கள் உதவி எங்கே செல்கிறது என்பதை நேரடியாகப் பாருங்கள்.",
      exportCsv: "CSV பதிவிறக்கம்",
      exportPdf: "PDF பதிவிறக்கம்",
      ledgerKicker: "திறந்த வவுச்சர் புத்தகம்",
      ledgerTitle: "சமீபத்திய செலவுப் பதிவுகள்",
      searchPlaceholder: "வவுச்சர் அல்லது பெயரைத் தேடு…",
      cloudBadge: "நேரடி தணிக்கை செய்யப்பட்ட பதிவேடு · 2025–26",
      demoBadge: "தணிக்கை செய்யப்பட்ட பதிவேடு · 2025–26",
    },
    donate: {
      kicker: "உங்கள் சின்ன உதவி · 80G ரசீது",
      title: "ஒரு குழந்தையின் நாளையை ஒளிரச் செய்யுங்கள்.",
      sub: "உங்களால் முடிந்ததைக் கொடுங்கள். உடனடி 80G PDF ரசீது பெறுங்கள்.",
      tiersHeading: "உதவும் வழியைத் தேர்ந்தெடுங்கள்",
      tiersSub: "ஒரு கிளிக் போதும்; தொகை தானாக நிரப்பப்படும்.",
      onlineTab: "இணைய உதவி & 80G PDF",
      directTab: "வங்கிப் பரிமாற்றம் & UPI QR",
      indiaBtn: "இந்தியா (INR · 80G)",
      intlBtn: "வெளிநாடு (USD · FCRA)",
      signInSave: "ரசீதைச் சேமிக்க உள்நுழைக",
      savedCloud: "உங்கள் உதவி கணக்கில் சேமிக்கப்பட்டது",
    },
    contact: {
      kicker: "எங்களிடம் எப்போதும் பேசலாம்",
      title: "ஒரு அழைப்பு, ஒரு சந்திப்பு.",
      sub: "நேரில் வரவும், சந்தேகம் கேட்கவும் எங்களுடன் தயங்காமல் பேசுங்கள்.",
    },
    gallery: {
      kicker: "நமது அன்றாட காட்சிகள்",
      title: "சிரிக்கும் முகங்களும் நிஜமான தருணங்களும்.",
      sub: "வகுப்பறை, சமையலறை, தோட்டம் — நம் குழந்தைகளின் ஒரு நாள்.",
      socialKicker: "சமூக ஊடகப் பக்கங்கள்",
      socialTitle: "சமீபத்திய களப் பதிவுகள்",
    },
    footer: {
      explore: "ஈதல் பற்றி",
      governance: "உதவி & கணக்கு",
      backTop: "மேலே செல்க",
      note: "ஈதல் அறக்கட்டளை · உங்கள் சிறிய உதவி, ஒரு வாழ்க்கையின் ஒளி.",
    },
  },
  en: {
    brand: "Eethal Trust",
    tagline: "Kindness in action. Education, food & care.",
    location: "Tamil Nadu & Rural India",
    nav: {
      tour: "Tour",
      transparency: "Open Books",
      gallery: "Gallery",
      contact: "Contact",
      signIn: "Sign in",
      verifyEmail: "Verify",
      donate: "Donate",
      admin: "Staff CMS",
    },
    drawer: {
      campusOpen: "Always Open Courtyard",
      campusQuote: "Let your small kindness become a light in someone's life.",
      close: "Close menu",
      supportChild: "Donate Now",
      demoNote: "Eethal Trust · 80G & FCRA Registered",
      routes: {
        "/": ["Campus Tour", "Walk through one loving day with us"],
        "/programs": ["Our Care", "Campus map, classes, meals & health"],
        "/transparency": ["Open Books", "See clearly where every rupee goes"],
        "/donate": ["Donate & 80G Receipt", "Simple tiers, UPI QR & bank transfer"],
        "/gallery": ["Photos & Stories", "Real smiles and daily moments"],
        "/sponsors": ["Allies & Friends", "Kind hearts standing beside us"],
        "/contact": ["Talk to Us", "Visit campus or call our helpline"],
        "/admin": ["Staff CMS", "Manage ledger, sponsors & gallery"],
      },
    },
    home: {
      heroTitle: "From darkness into light.",
      heroSub: "Let your small kindness become a light in someone's life.",
      beginTour: "Step inside",
      exploreFunds: "See open books",
      gateKicker: "Yaadhum Oore · 07:00",
      gateTitle: "Everyone belongs here.",
      gateBody: "Ten hamlets. One loving courtyard.",
      stepClass: "Visit classrooms",
      readPrograms: "See our work",
      openIndex: "Full menu",
      stats: [
        "Children learning with us",
        "Warm meals served this year",
        "Reaches children directly",
      ],
      classKicker: "En Ezhuthu Igazhel · 09:00",
      classTitle: "Learn without fear.",
      classBody: "Eighteen children per caring teacher.",
      classMeta: ["32% of budget", "₹650 yearly kit", "9 teachers"],
      seeClassroom: "Learn more",
      nextKitchen: "Next: Kitchen",
      kitchenKicker: "12:30 · Midday Lunch",
      kitchenTitle: "No child eats hungry.",
      kitchenBody: "Warm home-style lunch, just ₹32 a plate.",
      mealCostLabel: "Cost of one warm meal",
      mealCostBreak: "Grain ₹14 · Greens ₹9 · Fuel ₹4 · Kitchen ₹5",
      sponsorMeals: "Give 50 meals",
      nextLibrary: "Next: Library",
      libKicker: "Odi Vilaiyaadu Paappa · 15:00",
      libTitle: "Books, art, and laughter.",
      libBody: "A safe space to dream after school.",
      libMeta: ["1,240 storybooks", "Tamil & English"],
      browseGallery: "See photos",
      gardenKicker: "17:00 · Community Care",
      gardenTitle: "Grown with a mother's care.",
      gardenBody: "Fresh greens straight to their plates.",
      gardenMeta: ["18 mothers", "40% kitchen supply", "Family income"],
      gardenBtn: "See details",
      nextFunds: "Next: Open books",
      fundsKicker: "18:30 · Open Ledger",
      fundsTitle: "Every rupee in daylight.",
      fundsBody: "See clearly where your kindness goes.",
      simLabel: "Preview your gift",
      openLedger: "Open full ledger",
      auditTitle: "FY 2025–26 Audited Split",
      fcraNote: "Bank, UPI QR & FCRA options ready",
      partnersKicker: "Iyalvadhu Karavel · 20:00",
      partnersTitle: "Kind hearts walking together.",
      allPartners: "All allies",
      fullSocial: "Field stories",
      closingKicker: "Eedhal Isaipada Vaazhdhal · 21:30",
      closingTitle: "Small help, lasting light.",
      closingBody: "Stand with us. Instant 80G receipt in one click.",
      donateBtn: "Donate now",
      bankBtn: "Bank & UPI QR",
      helpline: "Helpline",
      replay: "Replay tour",
      dock: ["Gate", "Class", "Lunch", "Library", "Garden", "Books", "Allies", "Seva", "Donate"],
      tierTitle: "Help a Child",
    },
    transparency: {
      kicker: "Open Books · FY 2025–26",
      title: "Every rupee in daylight.",
      sub: "Track every gift honestly from receipt to settlement.",
      exportCsv: "Export CSV",
      exportPdf: "Export PDF",
      ledgerKicker: "Open Voucher Book",
      ledgerTitle: "Recent entries",
      searchPlaceholder: "Search voucher or name…",
      cloudBadge: "Live Audited Ledger · FY 2025–26",
      demoBadge: "Audited Ledger · FY 2025–26",
    },
    donate: {
      kicker: "Small Help · Instant 80G Receipt",
      title: "Light up a child's tomorrow.",
      sub: "Give what your heart allows. Download your 80G PDF immediately.",
      tiersHeading: "Choose how to help",
      tiersSub: "One tap fills amount and purpose.",
      onlineTab: "Online Gift & 80G PDF",
      directTab: "Bank Transfer & UPI QR",
      indiaBtn: "India (INR · 80G)",
      intlBtn: "International (USD · FCRA)",
      signInSave: "Sign in to save history",
      savedCloud: "Saved to your donor history",
    },
    contact: {
      kicker: "We're Always Here to Talk",
      title: "One call, one warm visit.",
      sub: "Reach out anytime to visit campus, ask questions, or lend a hand.",
    },
    gallery: {
      kicker: "Everyday Moments",
      title: "Real smiles from our courtyard.",
      sub: "Classrooms, warm lunches, gardens — one honest day at a time.",
      socialKicker: "Official Channels",
      socialTitle: "Latest from our campus",
    },
    footer: {
      explore: "About Eethal",
      governance: "Giving & Books",
      backTop: "Back to top",
      note: "Eethal Trust · Let your small help become a light.",
    },
  },
};

const LanguageContext = createContext({
  lang: "ta",
  setLang: () => {},
  t: DICT.ta,
});

export function useLang() {
  return useContext(LanguageContext);
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === "en" ? "en" : "ta";
    } catch {
      return "ta";
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle("lang-ta", lang === "ta");
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage error
    }
  }, [lang]);

  const value = {
    lang,
    setLang: (next) => setLangState(next === "en" ? "en" : "ta"),
    t: DICT[lang],
  };

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function LanguageToggle({ compact = false, dark = false }) {
  const { lang, setLang } = useLang();
  return (
    <div
      className="lang-switch"
      role="group"
      aria-label="Language switch"
      data-dark={dark ? "true" : "false"}
      style={compact ? { padding: 3 } : undefined}
    >
      <button
        type="button"
        className={`lang-btn${lang === "ta" ? " active" : ""}`}
        aria-pressed={lang === "ta"}
        onClick={() => setLang("ta")}
      >
        தமிழ்
      </button>
      <button
        type="button"
        className={`lang-btn${lang === "en" ? " active" : ""}`}
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
      >
        EN
      </button>
    </div>
  );
}
