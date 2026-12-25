"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Phone, Clock, MessageCircle, Navigation } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/constants";
import { useLanguage } from "./Providers";

export function Footer() {
  const pathname = usePathname();
  const { t } = useLanguage();

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const isHome = pathname === "/";
  const mapQuery = encodeURIComponent(
    "Suma Arcade, 1st Main Road, opposite Devi Hanumanthu, Saraswathipuram, Mysuru, Karnataka 570009"
  );
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const mapSrc = apiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${mapQuery}&zoom=16`
    : `https://maps.google.com/maps?q=${mapQuery}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${mapQuery}`;

  return (
    <footer className="bg-[#172033] text-slate-300 border-t border-[#F6B84B]/25">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div
          className={`grid grid-cols-1 gap-10 ${
            isHome ? "lg:grid-cols-12" : "md:grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {/* Brand */}
          <div className={`space-y-4 ${isHome ? "lg:col-span-3" : ""}`}>
            <h3 className="font-serif text-2xl font-semibold text-white">
              CoWork<span className="text-[#F6B84B]">Mysore</span>
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              A calm, well-equipped space to work and meet in Saraswathipuram,
              Mysuru.
            </p>
            <a
              href={BUSINESS_INFO.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              {t("common.whatsapp")}
            </a>
          </div>

          {/* Visit Us */}
          <div className={`space-y-3 ${isHome ? "lg:col-span-3" : ""}`}>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-[#F6B84B]">
              Contact & Hours
            </h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-[#F6B84B] shrink-0 mt-1" />
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white leading-relaxed"
                >
                  2nd floor, Suma Arcade, 1st Main Rd, opp. Devi Hanumanthu,
                  Saraswathipuram, Mysuru 570009
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-[#F6B84B] shrink-0" />
                <a href="tel:+919845540209" className="hover:text-white">
                  9845540209
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-[#F6B84B] shrink-0" />
                <span>Mon–Sun, 9 AM–9 PM</span>
              </li>
            </ul>
          </div>

          {/* Explore & Policies */}
          <div
            className={`grid grid-cols-2 gap-6 ${
              isHome ? "lg:col-span-3" : "lg:col-span-2"
            }`}
          >
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-widest text-[#F6B84B]">
                Explore
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/meeting-rooms" className="hover:text-white">
                    {t("nav.meetingRooms")}
                  </Link>
                </li>
                <li>
                  <Link href="/plans" className="hover:text-white">
                    {t("nav.plans")}
                  </Link>
                </li>
                <li>
                  <Link href="/book" className="hover:text-white">
                    {t("nav.book")}
                  </Link>
                </li>
                <li>
                  <Link href="/gallery" className="hover:text-white">
                    {t("nav.gallery")}
                  </Link>
                </li>
                <li>
                  <Link href="/about" className="hover:text-white">
                    {t("nav.about")}
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-widest text-[#F6B84B]">
                Policies
              </h4>
              <ul className="space-y-2 text-sm">
                <li>
                  <Link href="/account" className="hover:text-white">
                    {t("nav.account")}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-white">
                    {t("nav.contact")}
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policy" className="hover:text-white">
                    {t("footer.privacy")}
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-white">
                    {t("footer.terms")}
                  </Link>
                </li>
                <li>
                  <Link href="/refund-policy" className="hover:text-white">
                    {t("footer.refund")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Embedded Map on Homepage */}
          {isHome && (
            <div className="lg:col-span-3 space-y-2.5">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#1E2A42] h-48">
                <iframe
                  title="CoWorkMysore Map - Suma Arcade, Saraswathipuram, Mysuru"
                  src={mapSrc}
                  className="h-full w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F6B84B] hover:underline"
              >
                <Navigation className="h-3.5 w-3.5" />
                Open in Google Maps
              </a>
            </div>
          )}
        </div>

        <div className="mt-12 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            © 2026 {BUSINESS_INFO.brand} · {BUSINESS_INFO.domain}
          </p>
          <p>Saraswathipuram, Mysuru 570009</p>
        </div>
      </div>
    </footer>
  );
}
