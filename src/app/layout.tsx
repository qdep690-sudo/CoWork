import type { Metadata } from "next";
import { Fraunces, Figtree } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FloatingActions } from "@/components/FloatingActions";
import { BUSINESS_INFO } from "@/lib/constants";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(BUSINESS_INFO.url),
  title: {
    default: "CoWorkMysore | Coworking & Meeting Room in Saraswathipuram, Mysuru",
    template: "%s | CoWorkMysore",
  },
  description:
    "A calm, well-equipped space to work and meet in Saraswathipuram, Mysuru. Hot desks, dedicated desks, and a 7-seater meeting room.",
  keywords: [
    "coworking space in Mysore",
    "meeting room in Mysore",
    "office space Mysuru",
    "hot desk Mysore",
    "dedicated desk Mysore",
    "coworking Saraswathipuram",
  ],
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: BUSINESS_INFO.url,
    siteName: BUSINESS_INFO.brand,
    title: "CoWorkMysore — Find your focus in Mysuru",
    description:
      "A calm, well-equipped space to work and meet in Saraswathipuram, Mysuru.",
    images: [
      {
        url: "/images/coworking-hall.jpg",
        width: 1600,
        height: 1138,
        alt: "CoWorkMysore coworking hall in Saraswathipuram, Mysuru",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CoWorkMysore | Coworking & Meeting Room in Saraswathipuram, Mysuru",
    description:
      "A calm, well-equipped space to work and meet in Saraswathipuram, Mysuru.",
    images: ["/images/coworking-hall.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: BUSINESS_INFO.brand,
    url: BUSINESS_INFO.url,
    telephone: BUSINESS_INFO.phoneDisplay,
    image: `${BUSINESS_INFO.url}/images/coworking-hall.jpg`,
    priceRange: "₹₹",
    address: {
      "@type": "PostalAddress",
      streetAddress:
        "2nd Floor, Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram",
      addressLocality: "Mysuru",
      addressRegion: "Karnataka",
      postalCode: "570009",
      addressCountry: "IN",
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: BUSINESS_INFO.coordinates.lat,
      longitude: BUSINESS_INFO.coordinates.lng,
    },
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
          "Sunday",
        ],
        opens: "09:00",
        closes: "21:00",
      },
    ],
  };

  return (
    <html lang="en" className={`${fraunces.variable} ${figtree.variable}`}>
      <body className="min-h-screen flex flex-col bg-[#FFFAF3] text-[#172033] antialiased selection:bg-[#F6B84B]/30 selection:text-[#172033]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
            </Script>
          </>
        )}
        <Providers>
          <Navbar />
          <main className="flex-1 pb-20 md:pb-0">{children}</main>
          <Footer />
          <FloatingActions />
        </Providers>
      </body>
    </html>
  );
}
