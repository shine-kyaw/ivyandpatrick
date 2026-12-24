/**
 * Every wedding fact on the site lives here and nowhere else.
 *
 * Sources: the couple's printed invitation card (design/source/invitation-card.jpg);
 * the venue address and map from LOTTE HOTEL YANGON's own location page
 * (lottehotel.com/yangon-hotel/en/about/location); deadline and contact email
 * from Aster (2026-09-27).
 * A fact that is not on the card and not yet confirmed by the couple stays
 * `null` — the site then leaves it out rather than guessing. Run
 * `npm run check:content` to list what is still missing.
 */

export type Contact = {
  email: string;
  name?: string;
  /** International format, e.g. "+95 9 123 456 789". Optional. */
  phone?: string;
  viber?: boolean;
  whatsapp?: boolean;
};

export type Wedding = {
  /** ISO date of the ceremony. */
  date: string;
  ceremony: { start: string; end: string };
  venue: {
    /** As printed on the card. */
    name: string;
    hotel: string | null;
    address: { en: string; my: string } | null;
    mapUrl: string | null;
  };
  /** e.g. "Myanmar time (MMT)". Shown beside the time once known. */
  timezoneLabel: { en: string; my: string } | null;
  /** Travel agent for guests flying in, from the couple's travel guide. */
  travel: { company: string; person: string; phone: string; whatsapp: string; email: string };
  /** Offset of the venue's local time from UTC, for the calendar file. */
  utcOffset: string | null;
  /** ISO date; replies after this day are flagged as late (the form stays open). */
  rsvpDeadline: string | null;
  contact: Contact | null;
  gifts: { en: string; my: string } | null;
};

export const wedding: Wedding = {
  // Moved from 28 March (the date printed on the card) to 2 March — confirmed by Aster 2026-12-13.
  date: "2027-03-02",
  ceremony: { start: "11:00", end: "13:30" },
  venue: {
    name: "Crystal Ballroom",
    hotel: "LOTTE HOTEL YANGON",
    // The couple asked for no street address on the site (2026-12-18); the map link covers it.
    address: null,
    // The hotel's Google Maps place (CID), which opens in each guest's own language.
    mapUrl: "https://www.google.com/maps?cid=2080895687428039804",
  },
  // Left out at the couple's request (2026-12-24).
  timezoneLabel: null,
  travel: {
    company: "Flymya Travel",
    person: "Mr. Htut Paing Soe",
    phone: "+959 263097152",
    whatsapp: "+959 797988882",
    email: "partners@flymya.co",
  },
  utcOffset: "+06:30",
  rsvpDeadline: null,
  contact: { email: "patrickivy.rsvp@gmail.com" },
  gifts: null,
};

/** The couple as printed on the card. Burmese text is verbatim from the card. */
export const couple = {
  groom: {
    name: "Patrick",
    // Full name, confirmed by Aster 2026-12-14; shown as "Paing Tha Htoo @ Patrick" (spelling corrected 2026-12-18).
    fullName: "Paing Tha Htoo",
    nameMy: "ပိုင်သာထူး",
    /** With the honorific, as on the final card. */
    cardNameMy: "မောင်ပိုင်သာထူး",
    parentsMy: "ဒေါ်ရီရီသာ",
    credentials: [
      "Director and CEO of Wynn and Htoo Group Company Limited",
      "Master of Science in Applied Economics, University of Maryland College Park",
    ],
  },
  bride: {
    name: "Ivy",
    fullName: "Su Myat Lin",
    nameMy: "စုမြတ်လင်း",
    cardNameMy: "မစုမြတ်လင်း",
    parentsMy: "(ဦးဖေဝင်း) + ဒေါ်လင်းလင်းမြင့်",
    credentials: [
      "Director at Strong Group of Companies",
      "Bachelor of Science in Business Administration with minor in Real Estate Development",
    ],
  },
} as const;

/** Burmese invitation text, verbatim from the final card (P&I_Invitation_Burmese_A, 2026-12-18). */
export const cardText = {
  title: "စုလျားရစ်ပတ်ထိမ်းမြားမင်္ဂလာဖိတ်ကြားလွှာ",
  body: "တို့ကိုနှစ်ဖက်မိဘတို့၏ ဝတ္တရားရှိသည်နှင့်အညီ “စုလျားရစ်ပတ် ထိမ်းမြားမင်္ဂလာ” ဆောင်နှင်းမည်ဖြစ်ပါ၍ ကြွရောက်ချီးမြှင့်ပေးပါရန် ခင်မင်လေးစားစွာဖြင့် ဖိတ်ကြားအပ်ပါသည်။",
  time: "နံနက် (၁၁:၀၀)နာရီ မှ (၁:၃၀)နာရီအထိ",
  dateMyanmar: "၁၃၈၈ ခုနှစ်၊ တပေါင်းလဆန်း ၉ ရက်",
  date: "၀၂-၀၃-၂၀၂၇ (အင်္ဂါနေ့)",
  /** The same sentences cut into phrases: a phone breaks lines between these, never inside a word. */
  bodyPhrases: [
    "တို့ကိုနှစ်ဖက်မိဘတို့၏ ",
    "ဝတ္တရားရှိသည်နှင့်အညီ ",
    "“စုလျားရစ်ပတ် ထိမ်းမြားမင်္ဂလာ” ",
    "ဆောင်နှင်းမည်ဖြစ်ပါ၍ ",
    "ကြွရောက်ချီးမြှင့်ပေးပါရန် ",
    "ခင်မင်လေးစားစွာဖြင့် ",
    "ဖိတ်ကြားအပ်ပါသည်။",
  ],
  giftPhrases: [
    "ဂုဏ်သရေရှိ ",
    "လူကြီးမင်းများကိုယ်တိုင်",
    "တက်ရောက်ချီးမြှင့်ခြင်းသည် ",
    "အကောင်းဆုံးသော ",
    "မင်္ဂလာလက်ဆောင်မွန်ဖြစ်ပါသဖြင့် ",
    "မင်္ဂလာလက်ဆောင်ပေးခြင်း",
    "သီးခံပေးပါရန် ",
    "မေတ္တရပ်ခံအပ်ပါသည်။",
  ],
  gifts: "ဂုဏ်သရေရှိ လူကြီးမင်းများကိုယ်တိုင်တက်ရောက်ချီးမြှင့်ခြင်းသည် အကောင်းဆုံးသော မင်္ဂလာလက်ဆောင်မွန်ဖြစ်ပါသဖြင့် မင်္ဂလာလက်ဆောင်ပေးခြင်းသီးခံပေးပါရန် မေတ္တရပ်ခံအပ်ပါသည်။",
  // The card prints these lines in English; the couple want its wording exactly (2026-12-24).
  venue: "Lotte Hotel Crystal Ballroom",
  city: "Yangon, Myanmar",
  dress: "Dress Code - Myanmar Traditional",
  groomTitle: ["Director and CEO of", "Wynn and Htoo Group Company Limited"],
  brideTitle: ["Director at Strong Group of Companies"],
} as const;

export function isLate(now = new Date()): boolean | null {
  if (!wedding.rsvpDeadline) return null;
  // The deadline day counts in full, in the latest timezone on Earth.
  return now.getTime() > new Date(`${wedding.rsvpDeadline}T23:59:59-12:00`).getTime();
}
