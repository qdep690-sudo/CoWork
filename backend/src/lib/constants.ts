export const BUSINESS_INFO = {
  brand: "CoWorkMysore",
  domain: "CoWorkMysore.com",
  url:
    process.env.FRONTEND_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://coworkmysore.com",
  tagline: "Your Office in the Heart of Mysuru",
  address:
    "2nd Floor, Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram, Mysuru, Karnataka 570009",
  shortAddress: "2nd Floor, Suma Arcade, Saraswathipuram, Mysuru 570009",
  city: "Mysuru",
  state: "Karnataka",
  postalCode: "570009",
  country: "IN",
  coordinates: {
    lat: 12.2979,
    lng: 76.6335,
  },
  phoneDisplay: "+91 98455 40209",
  phoneShort: "9845540209",
  phoneHref: "tel:+919845540209",
  phoneRaw: "919845540209",
  whatsappUrl:
    "https://wa.me/919845540209?text=Hi%20CoWorkMysore%2C%20I%27d%20like%20to%20enquire%20about%20booking%20a%20space%20in%20Saraswathipuram.",
  hoursDisplay: "Mon - Sun, 9:00 AM - 9:00 PM",
  openHour: 9,
  closeHour: 21,
  legalName: process.env.BUSINESS_LEGAL_NAME || "CoWorkMysore Spaces",
};

export const HOLD_DURATION_MINUTES = 10;

export interface CancellationPolicy {
  freeHoursBefore: number;
  partialHoursBefore: number;
  partialRefundPercent: number;
  summary: string;
}

export const DEFAULT_CANCELLATION_POLICY: CancellationPolicy = {
  freeHoursBefore: 24,
  partialHoursBefore: 4,
  partialRefundPercent: 50,
  summary:
    "Free cancellation (100% refund) up to 24 hours before the booking start time. 50% refund for cancellations between 4 and 24 hours before the start time. No refund within 4 hours of the slot.",
};

export interface HeroContent {
  headline: string;
  headlineKn: string;
  subheadline: string;
  subheadlineKn: string;
  badge: string;
}

export const DEFAULT_HERO_CONTENT: HeroContent = {
  badge: "Mysuru City Centre",
  headline: "our Ambition Deserves a Better Workspace.",
  headlineKn: "ನಿಮ್ಮ ಮಹತ್ವಾಕಾಂಕ್ಷೆಗೆ ಉತ್ತಮ ಕೆಲಸದ ಸ್ಥಳ ಅರ್ಹವಾಗಿದೆ.",
  subheadline:
    ", find the right space to focus, collaborate, and move your business forward.",
  subheadlineKn:
    "ಉತ್ಪಾದಕ ಕೆಲಸದ ದಿನಗಳಿಂದ ಅರ್ಥಪೂರ್ಣ ಸಭೆಗಳವರೆಗೆ, ಗಮನ ಕೇಂದ್ರೀಕರಿಸಲು, ಸಹಕರಿಸಲು ಮತ್ತು ನಿಮ್ಮ ವ್ಯವಹಾರವನ್ನು ಮುಂದಕ್ಕೆ ಕೊಂಡೊಯ್ಯಲು ಸರಿಯಾದ ಸ್ಥಳವನ್ನು ಕಂಡುಕೊಳ್ಳಿ.",
};

export interface FaqItem {
  question: string;
  answer: string;
}

export const DEFAULT_FAQS: FaqItem[] = [
  {
    question: "Where exactly is CoWorkMysore located?",
    answer:
      "We are on the 2nd Floor, Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram, Mysuru 570009 — centrally connected to Kukkarahalli Lake, Bogadi Road, and Mysore University.",
  },
  {
    question: "What are your operating hours?",
    answer:
      "We are open all 7 days a week (Monday to Sunday) from 9:00 AM to 9:00 PM.",
  },
  {
    question: "What is included in the listed prices?",
    answer:
      "The price shown is the amount charged: ₹200 per hour for the executive meeting room and ₹999 per month for coworking. A payment receipt is available after purchase.",
  },
  {
    question: "How does your cancellation and refund policy work?",
    answer:
      "Cancel 24+ hours before your slot for a 100% refund, between 4 and 24 hours before for a 50% refund, and within 4 hours no refund applies. Refunds are processed automatically back to your original payment method via Razorpay.",
  },
  {
    question: "What is included in the 7-seater Meeting Room?",
    answer:
      "A glass-partitioned, air-conditioned room with a wooden conference table, 7 ergonomic chairs, projector screen, whiteboard and markers, fiber Wi-Fi, and drinking water.",
  },
  {
    question: "Can I book recurring meetings or team passes?",
    answer:
      "Yes! You can schedule weekly recurring bookings directly in the booking flow or contact us on WhatsApp (+91 98455 40209) for custom corporate team packages.",
  },
];

export interface GalleryItem {
  src: string;
  title: string;
  category: string;
  alt: string;
}

export const DEFAULT_GALLERY: GalleryItem[] = [
  {
    src: "/images/uploaded-workspace-1.png",
    title: "Premium Workspace & Collaboration Hall",
    category: "Coworking",
    alt: "CoWorkMysore collaboration hall with ergonomic chairs, glass partitions, and warm ambient lighting",
  },
  {
    src: "/images/uploaded-workspace-2.png",
    title: "Executive Meeting Room",
    category: "Meeting Room",
    alt: "CoWorkMysore executive meeting room with a large presentation screen and conference table",
  },
];
