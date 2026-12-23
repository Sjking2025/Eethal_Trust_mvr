import React, { createContext, useContext, useEffect, useState } from "react";

const LANG_KEY = "ankur_lang_v1";

const DICT = {
  en: {
    brand: "Ankur Seva Trust",
    tagline: "Children's Education, Nutrition & Community Welfare",
    location: "Wardha & Rural Vidarbha · Maharashtra, India",
    nav: {
      tour: "Tour",
      transparency: "Transparency",
      gallery: "Gallery",
      contact: "Contact",
      donate: "Donate",
      admin: "Staff CMS",
    },
    drawer: {
      campusOpen: "Open Campus · Visitors Welcome",
      campusQuote: "Observe daily classrooms, kitchens, and verified accounts in person.",
      close: "Close menu",
      supportChild: "Support a Child",
      demoNote: "Open Campus · Section 80G & FCRA Compliant",
      routes: {
        "/": ["Campus Tour", "Guided day-at-the-trust panorama"],
        "/programs": ["Daily Programs", "Campus map, education, nutrition & gardens"],
        "/transparency": ["Transparency Ledger", "Interactive rupee journey & CSV/PDF export"],
        "/donate": ["Donate & 80G Receipt", "Sponsorship tiers, UPI QR & bank transfer"],
        "/gallery": ["Gallery & Social Feed", "Photos, documentary reels & live updates"],
        "/sponsors": ["Sponsors & Partners", "CSR allies & community cooperatives"],
        "/contact": ["Enquiries & Helpline", "Campus visits & donor support desk"],
        "/admin": ["Staff Admin CMS", "Manage vouchers, sponsors, gallery & team"],
      },
    },
    home: {
      heroTitle: "Walk through a day of quiet dignity and open books.",
      heroSub:
        "Instead of reading another charity brochure, step inside our classrooms, midday kitchen, and organic gardens—and trace every rupee from receipt to verified settlement.",
      beginTour: "Begin campus tour",
      exploreFunds: "Explore fund journey",
      gateKicker: "07:00 · The Gate Opens · Welcome",
      gateTitle: "A charitable trust built like an open courtyard, not a black box.",
      gateBody:
        "Every weekday morning, 342 children from ten neighbouring hamlets walk beneath our banyan tree. Donors deserve the same clarity we practice on campus: real schedules, real ledgers, real meals weighed each dawn, and immediate Section 80G documentation for every contribution.",
      stepClass: "Step into classrooms",
      readPrograms: "Read all daily programs",
      openIndex: "Open full index",
      stats: [
        "Children enrolled across Grades 1–10 (AY 2025–26)",
        "Hot midday meals prepared & served in FY 2025–26",
        "Direct program allocation verified by annual audit",
      ],
      classKicker: "09:00 · Primary Wing · Education",
      classTitle: "Sunlight across open notebooks",
      classBody:
        "Classes stay small—18 children per educator—so first-generation learners never slip quietly to the back bench. Every enrolled child receives uniforms, bilingual textbooks, and afternoon mentorship through Grade 10.",
      classMeta: ["32% of annual budget", "₹650 per yearly kit", "9 full-time educators"],
      seeClassroom: "See classroom model",
      nextKitchen: "Next: 12:30 Kitchen",
      kitchenKicker: "12:30 · Community Veranda · Nutrition",
      kitchenTitle: "Hot dal, fresh greens, weighed every morning",
      kitchenBody:
        "Hunger empties attention long before noon. Our veranda kitchen cooks one balanced hot meal daily using pulses bought directly from local farmers and spinach harvested from the south terrace garden before sunrise.",
      mealCostLabel: "Average cost per complete meal",
      mealCostBreak: "Grain ₹14 · Fresh vegetables & oil ₹9 · Cooking fuel ₹4 · Kitchen staff stipend ₹5",
      sponsorMeals: "Sponsor 50 meals",
      nextLibrary: "Next: Library",
      libKicker: "15:00 · Reading Room · Creative Arts",
      libTitle: "Where curiosity stretches past exams",
      libBody:
        "After lunch, wooden tables fill with regional picture books, watercolors, and quiet peer reading. Children borrow stories home every Friday—bringing literacy straight into families where printed books were once scarce.",
      libMeta: ["1,240 catalogued books", "Tamil, Marathi & English"],
      browseGallery: "Browse photo & video gallery",
      gardenKicker: "17:00 · South Terrace · Community Welfare",
      gardenTitle: "Grown by mothers, served to their children",
      gardenBody:
        "Eighteen local mothers cultivate organic leafy greens, tomatoes, and marigolds beside the school wing—supplying nearly 40% of weekly kitchen produce while earning fair supplemental income and bringing surplus harvests home.",
      gardenMeta: ["18% of annual budget", "Terracotta drip irrigation", "Self-help cohort"],
      gardenBtn: "Community welfare details",
      nextFunds: "Next: Trace every rupee",
      fundsKicker: "18:30 · Open Ledger · Fund Journey",
      fundsTitle: "See where every rupee settles",
      fundsBody:
        "Slide any amount below to preview our audited allocation ratio across kitchens, classrooms, community gardens, health camps, and statutory compliance—before you give a single rupee.",
      simLabel: "Simulate contribution",
      openLedger: "Open full settlement ledger",
      auditTitle: "FY 2025–26 Audited Split",
      fcraNote: "Direct bank, UPI QR & FCRA segregation available on donation page",
      partnersKicker: "20:00 · Partners & Live Social Sync",
      partnersTitle: "Backed by allies, updated from the field",
      allPartners: "All partners",
      fullSocial: "Full social feed",
      closingKicker: "21:30 · Courtyard Lanterns · Stand With Us",
      closingTitle: "Leave confident in where every rupee goes",
      closingBody:
        "Choose a Sponsor-a-Child or Meal tier, pay via secure pledge, bank transfer, or UPI QR—and receive an instant downloadable Section 80G certificate with WhatsApp & Email dispatch previews.",
      donateBtn: "Donate now & get 80G PDF",
      bankBtn: "Bank & UPI QR",
      helpline: "Donor Helpline",
      replay: "Replay tour",
      dock: ["07:00 Gate", "09:00 Class", "12:30 Kitchen", "15:00 Library", "17:00 Garden", "18:30 Funds", "20:00 Voices", "21:30 Give"],
      tierTitle: "Sponsor a Child or Meals",
    },
    transparency: {
      kicker: "End-to-End Fund Journey · FY 2025–26",
      title: "Trace every rupee from receipt to settlement",
      sub: "High-trust philanthropy leaves no blind spots. Inspect how every domestic (INR) and international (FCRA) contribution is routed, pooled, audited, and settled directly with local cooperatives and educators.",
      exportCsv: "Export CSV",
      exportPdf: "Export PDF",
      ledgerKicker: "Open Voucher Book",
      ledgerTitle: "Recent settlement entries",
      searchPlaceholder: "Search voucher, vendor or item…",
      cloudBadge: "Live Audited Settlement Ledger · FY 2025–26",
      demoBadge: "Audited Settlement Ledger · FY 2025–26",
    },
    donate: {
      kicker: "Transparent Giving & Instant 80G Receipts",
      title: "Support a child with complete clarity",
      sub: "Choose a sponsorship tier below or enter any amount to contribute securely, scan our UPI QR, and download your Section 80G tax-exemption receipt immediately.",
      tiersHeading: "Choose a Sponsorship Tier",
      tiersSub: "One click pre-fills amount, frequency, and designated fund.",
      onlineTab: "Online Contribution & 80G PDF",
      directTab: "Direct Bank Transfer & UPI QR",
      indiaBtn: "India (INR · 80G)",
      intlBtn: "International (USD · FCRA)",
      signInSave: "Sign in with Google to save receipt history",
      savedCloud: "Contribution recorded & saved to your donor history",
    },
    contact: {
      kicker: "Donor Support & Enquiries",
      title: "Speak directly with the campus desk",
      sub: "Call our donor helpline to arrange an in-person visit, request an audited voucher pack, or send a message for prompt assistance from our campus team.",
    },
    gallery: {
      kicker: "Campus Archives & Field Dispatches",
      title: "Photographs, video reels & live social updates",
      sub: "Documentary glimpses across morning classrooms, veranda kitchens, reading rooms, and community gardens.",
      socialKicker: "Official Social Channels",
      socialTitle: "Latest from our official channels",
    },
    footer: {
      explore: "Explore the Trust",
      governance: "Giving & Governance",
      backTop: "Back to top",
      note: "Ankur Seva Trust · Children's Education, Nutrition & Community Welfare",
    },
  },
  ta: {
    brand: "அங்குர் சேவா அறக்கட்டளை",
    tagline: "குழந்தைகள் கல்வி, சத்துணவு மற்றும் சமூக நலன்",
    location: "வர்தா & கிராமப்புற விதர்பா · மகாராஷ்டிரா, இந்தியா",
    nav: {
      tour: "சுற்றுலா",
      transparency: "வெளிப்படைத்தன்மை",
      gallery: "காட்சியகம்",
      contact: "தொடர்புக்கு",
      donate: "நன்கொடை",
      admin: "நிர்வாகம்",
    },
    drawer: {
      campusOpen: "திறந்த வளாகம் · வருகையாளர்கள் வரவேற்கப்படுகிறார்கள்",
      campusQuote: "வகுப்பறைகள், மதிய சமையலறை மற்றும் சரிபார்க்கப்பட்ட கணக்குகளை நேரில் பார்வையிடுங்கள்.",
      close: "மெனுவை மூடு",
      supportChild: "ஒரு குழந்தைக்கு உதவுங்கள்",
      demoNote: "திறந்த வளாகம் · 80G & FCRA விதிகளுக்குட்பட்டது",
      routes: {
        "/": ["வளாக சுற்றுலா", "காலை முதல் இரவு வரையிலான வழிகாட்டப்பட்ட பார்வை"],
        "/programs": ["தினசரி திட்டங்கள்", "வளாக வரைபடம், கல்வி, சத்துணவு & தோட்டம்"],
        "/transparency": ["வரவு-செலவு பதிவேடு", "ரூபாய் பயணம் & CSV/PDF பதிவிறக்கம்"],
        "/donate": ["நன்கொடை & 80G ரசீது", "ஆதரவு திட்டங்கள், UPI QR & வங்கி விவரம்"],
        "/gallery": ["காட்சியகம் & சமூக ஊடகம்", "புகைப்படங்கள், காணொளிகள் & நேரடி பதிவுகள்"],
        "/sponsors": ["ஆதரவாளர்கள் & கூட்டாளர்கள்", "CSR நிறுவனங்கள் & சமூகக் குழுக்கள்"],
        "/contact": ["விசாரணைகள் & உதவி எண்", "வளாக வருகை & நன்கொடையாளர் உதவி"],
        "/admin": ["பணியாளர் நிர்வாகம் (CMS)", "ரசீதுகள், ஆதரவாளர்கள் & குழு மேலாண்மை"],
      },
    },
    home: {
      heroTitle: "அமைதியான கண்ணியமும் திறந்த கணக்குகளும் கொண்ட ஒரு நாள் பயணம்.",
      heroSub:
        "வழக்கமான விளம்பரப் பக்கங்களுக்குப் பதிலாக, எங்கள் வகுப்பறைகள், மதிய சமையலறை மற்றும் இயற்கை தோட்டங்களுக்குள் நடந்து சென்று ஒவ்வொரு ரூபாயின் பயணத்தையும் நேரில் பாருங்கள்.",
      beginTour: "வளாக சுற்றுலாவைத் தொடங்கு",
      exploreFunds: "நிதிப் பயணத்தைப் பார்",
      gateKicker: "07:00 · வாயில் திறப்பு · வரவேற்பு",
      gateTitle: "திறந்த முற்றத்தைப் போல் வெளிப்படையாக இயங்கும் அறக்கட்டளை.",
      gateBody:
        "ஒவ்வொரு வேலைநாளும் காலையில் பத்து கிராமங்களிலிருந்து 342 குழந்தைகள் எங்கள் ஆலமரத்தின் கீழ் வருகிறார்கள். வளாகத்தில் நாங்கள் கடைப்பிடிக்கும் அதே வெளிப்படைத்தன்மை நன்கொடையாளர்களுக்கும் கிடைக்க வேண்டும்: உண்மையான அட்டவணை, உண்மையான பதிவேடு மற்றும் உடனடி 80G வரிவிலக்கு ரசீது.",
      stepClass: "வகுப்பறைகளுக்குச் செல்லவும்",
      readPrograms: "தினசரி திட்டங்களைப் படிக்க",
      openIndex: "முழு பட்டியல்",
      stats: [
        "1 முதல் 10-ஆம் வகுப்பு வரை படிக்கும் குழந்தைகள் (2025–26)",
        "2025–26-இல் வழங்கப்பட்ட சூடான மதிய உணவுகள்",
        "வருடாந்திர தணிக்கையில் உறுதிசெய்யப்பட்ட நேரடி திட்ட விகிதம்",
      ],
      classKicker: "09:00 · தொடக்கப் பிரிவு · கல்வி",
      classTitle: "திறந்த நோட்டுப் புத்தகங்களில் காலை ஒளி",
      classBody:
        "ஒரு ஆசிரியருக்கு 18 குழந்தைகள் என்ற சிறிய வகுப்புகள் மூலம் முதல் தலைமுறை மாணவர்கள் பின்தங்காமல் வளர்கின்றனர். ஒவ்வொரு குழந்தைக்கும் சீருடை, இருமொழி பாடப்புத்தகங்கள் மற்றும் வழிகாட்டல் வழங்கப்படுகிறது.",
      classMeta: ["ஆண்டு பட்ஜெட்டில் 32%", "ஆண்டு தொகுப்பு ₹650", "9 முழுநேர ஆசிரியர்கள்"],
      seeClassroom: "வகுப்பறை மாதிரியைப் பார்",
      nextKitchen: "அடுத்து: 12:30 சமையலறை",
      kitchenKicker: "12:30 · சமூகத் திண்ணை · சத்துணவு",
      kitchenTitle: "சூடான பருப்பு, புதிய கீரைகள், நாள்தோறும் அளவிடப்படுகிறது",
      kitchenBody:
        "பசி கவனத்தை சிதறடிக்கிறது. உள்ளூர் விவசாயிகளிடம் நேரடியாக வாங்கிய தானியங்கள் மற்றும் காலை அறுவடை செய்த கீரைகளைக் கொண்டு தினமும் சமச்சீர் சூடான உணவு சமைக்கப்படுகிறது.",
      mealCostLabel: "ஒரு முழு உணவின் சராசரி செலவு",
      mealCostBreak: "தானியம் ₹14 · காய்கறி & எண்ணெய் ₹9 · எரிபொருள் ₹4 · சமையல் பணியாளர் ₹5",
      sponsorMeals: "50 உணவுகளுக்கு உதவுங்கள்",
      nextLibrary: "அடுத்து: நூலகம்",
      libKicker: "15:00 · வாசிப்பு அறை · கலைகள்",
      libTitle: "தேர்வுகளைத் தாண்டி வளரும் ஆர்வமும் கற்பனையும்",
      libBody:
        "மதிய உணவிற்குப் பிறகு மர மேசைகளில் படப் புத்தகங்களும், வண்ணங்களும் நிறைகின்றன. ஒவ்வொரு வெள்ளிக்கிழமையும் குழந்தைகள் வீட்டிற்குப் புத்தகங்களை இரவல் எடுத்துச் செல்கின்றனர்.",
      libMeta: ["1,240 நூலகப் புத்தகங்கள்", "தமிழ், மராத்தி & ஆங்கிலம்"],
      browseGallery: "புகைப்படம் & காணொளி காட்சியகம்",
      gardenKicker: "17:00 · தெற்கு தோட்டம் · சமூக நலன்",
      gardenTitle: "தாய்மார்கள் வளர்த்து, குழந்தைகளுக்குப் பரிமாறப்படும் காய்கறிகள்",
      gardenBody:
        "பதினெட்டு உள்ளூர் தாய்மார்கள் இயற்கை காய்கறிப் படுக்கைகளைப் பராமரிக்கின்றனர். சமையலறையின் வாராந்திர தேவையில் சுமார் 40% இங்கு இருந்தே கிடைக்கிறது.",
      gardenMeta: ["ஆண்டு பட்ஜெட்டில் 18%", "சொட்டு நீர் பாசனம்", "சுய உதவிக் குழு"],
      gardenBtn: "சமூக நல விவரங்கள்",
      nextFunds: "அடுத்து: ஒவ்வொரு ரூபாயின் பயணம்",
      fundsKicker: "18:30 · திறந்த பதிவேடு · நிதிப் பயணம்",
      fundsTitle: "ஒவ்வொரு ரூபாயும் எங்கு செல்கிறது என்பதைப் பாருங்கள்",
      fundsBody:
        "நீங்கள் நன்கொடை வழங்குவதற்கு முன்பே, சமையலறை, வகுப்பறை, தோட்டம் மற்றும் சுகாதார முகாம்களில் உங்கள் பங்கு எவ்வாறு பிரிக்கப்படுகிறது என்பதைக் கணக்கிட்டுப் பாருங்கள்.",
      simLabel: "நன்கொடைத் தொகையைக் கணக்கிடு",
      openLedger: "முழு வரவு-செலவு பதிவேட்டைத் திற",
      auditTitle: "2025–26 தணிக்கை செய்யப்பட்ட பகிர்வு",
      fcraNote: "நேரடி வங்கி, UPI QR & வெளிநாட்டு FCRA பிரிப்பு வசதி உள்ளது",
      partnersKicker: "20:00 · ஆதரவாளர்கள் & சமூக ஊடகப் பதிவுகள்",
      partnersTitle: "கூட்டாளர்களின் துணையுடன், களத்திலிருந்து நேரடித் தகவல்கள்",
      allPartners: "அனைத்து ஆதரவாளர்கள்",
      fullSocial: "சமூக ஊடகப் பதிவுகள்",
      closingKicker: "21:30 · முற்றத்து விளக்குகள் · எங்களுடன் இணையுங்கள்",
      closingTitle: "ஒவ்வொரு ரூபாயின் பயன்பாட்டிலும் முழு நம்பிக்கையுடன் செல்லுங்கள்",
      closingBody:
        "குழந்தை ஆதரவு அல்லது உணவுத் திட்டத்தைத் தேர்ந்தெடுத்து, உடனடி Section 80G PDF ரசீது மற்றும் WhatsApp / மின்னஞ்சல் உறுதிப்படுத்தல் மாதிரியைப் பெறுங்கள்.",
      donateBtn: "இப்போது நன்கொடை வழங்கு (80G PDF)",
      bankBtn: "வங்கி & UPI QR",
      helpline: "நன்கொடையாளர் உதவி எண்",
      replay: "சுற்றுலாவை மீண்டும் தொடங்கு",
      dock: ["07:00 வாயில்", "09:00 வகுப்பு", "12:30 உணவு", "15:00 நூலகம்", "17:00 தோட்டம்", "18:30 நிதி", "20:00 குரல்கள்", "21:30 உதவி"],
      tierTitle: "குழந்தை அல்லது உணவுத் திட்டம்",
    },
    transparency: {
      kicker: "முழுமையான நிதிப் பயணம் · 2025–26",
      title: "ரசீது முதல் செலவு வரை ஒவ்வொரு ரூபாயையும் கண்காணியுங்கள்",
      sub: "உள்நாட்டு (INR) மற்றும் வெளிநாட்டு (FCRA) நன்கொடைகள் எவ்வாறு பிரிக்கப்பட்டு உள்ளூர் விவசாயிகள், ஆசிரியர்கள் மற்றும் மருத்துவர்களுக்கு வழங்கப்படுகின்றன என்பதைப் பாருங்கள்.",
      exportCsv: "CSV பதிவிறக்கம்",
      exportPdf: "PDF பதிவிறக்கம்",
      ledgerKicker: "திறந்த வவுச்சர் புத்தகம்",
      ledgerTitle: "சமீபத்திய செலவுப் பதிவுகள்",
      searchPlaceholder: "வவுச்சர், பெறுநர் அல்லது பொருளைத் தேடு…",
      cloudBadge: "தணிக்கை செய்யப்பட்ட நேரடிப் பதிவேடு · 2025–26",
      demoBadge: "தணிக்கை செய்யப்பட்ட வரவு-செலவுப் பதிவேடு · 2025–26",
    },
    donate: {
      kicker: "வெளிப்படையான நன்கொடை & உடனடி 80G ரசீது",
      title: "முழு தெளிவுடன் ஒரு குழந்தைக்கு ஆதரவளியுங்கள்",
      sub: "கீழே உள்ள ஆதரவுத் திட்டங்களில் ஒன்றைத் தேர்ந்தெடுக்கவும் அல்லது உங்கள் விருப்பத் தொகையை உள்ளிட்டு உடனடி 80G PDF ரசீதைப் பதிவிறக்கவும்.",
      tiersHeading: "ஆதரவுத் திட்டத்தைத் தேர்ந்தெடுக்கவும்",
      tiersSub: "ஒரு கிளிக் செய்தால் தொகை மற்றும் நோக்கம் தானாக நிரப்பப்படும்.",
      onlineTab: "இணைய நன்கொடை & 80G PDF",
      directTab: "நேரடி வங்கிப் பரிமாற்றம் & UPI QR",
      indiaBtn: "இந்தியா (INR · 80G)",
      intlBtn: "வெளிநாடு (USD · FCRA)",
      signInSave: "ரசீது வரலாற்றைச் சேமிக்க Google மூலம் உள்நுழைக",
      savedCloud: "உங்கள் கணக்கில் பாதுகாப்பாக சேமிக்கப்பட்டது",
    },
    contact: {
      kicker: "நன்கொடையாளர் உதவி & விசாரணைகள்",
      title: "வளாக அலுவலகத்துடன் நேரடியாகப் பேசுங்கள்",
      sub: "நேரடி வருகைக்கு முன்பதிவு செய்ய அல்லது தணிக்கை ஆவணங்களைப் பெற எங்கள் உதவி எண்ணை அழைக்கவும் அல்லது கீழே செய்தி அனுப்பவும்.",
    },
    gallery: {
      kicker: "வளாக ஆவணங்கள் & களப் பதிவுகள்",
      title: "புகைப்படங்கள், காணொளிகள் & சமூக ஊடகப் புதுப்பிப்புகள்",
      sub: "வகுப்பறைகள், சமையலறை, வாசிப்பு அறை மற்றும் இயற்கை தோட்டத்தின் அன்றாட காட்சிகள்.",
      socialKicker: "அதிகாரப்பூர்வ சமூக ஊடகப் பக்கங்கள்",
      socialTitle: "எங்கள் அதிகாரப்பூர்வ பக்கங்களின் புதிய பதிவுகள்",
    },
    footer: {
      explore: "அறக்கட்டளையை அறிந்துகொள்ள",
      governance: "நன்கொடை & நிர்வாகம்",
      backTop: "மேலே செல்க",
      note: "அங்குர் சேவா அறக்கட்டளை · குழந்தைகள் கல்வி, சத்துணவு மற்றும் சமூக நலன்",
    },
  },
};

const LanguageContext = createContext({
  lang: "en",
  setLang: () => {},
  t: DICT.en,
});

export function useLang() {
  return useContext(LanguageContext);
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === "ta" ? "ta" : "en";
    } catch {
      return "en";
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
    setLang: (next) => setLangState(next === "ta" ? "ta" : "en"),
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
        className={`lang-btn${lang === "en" ? " active" : ""}`}
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
      >
        EN
      </button>
      <button
        type="button"
        className={`lang-btn${lang === "ta" ? " active" : ""}`}
        aria-pressed={lang === "ta"}
        onClick={() => setLang("ta")}
      >
        தமிழ்
      </button>
    </div>
  );
}
