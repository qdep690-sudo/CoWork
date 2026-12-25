"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, MessageCircle } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/constants";

export function FloatingActions() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <>
      {/* Persistent WhatsApp Click-to-Chat button */}
      <a
        href={BUSINESS_INFO.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with CoWorkMysore on WhatsApp"
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-emerald-500 hover:scale-105 transition-all"
      >
        <MessageCircle className="h-5 w-5" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      {/* Mobile-first sticky Book Now bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[#EADDCF] bg-white/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E66A3C]">
            Mysuru
          </p>
          <p className="text-xs font-semibold text-[#172033]">
            Executive Room ₹500/hr
          </p>
        </div>
        <Link
          href="/book"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6B84A] px-4 py-2.5 text-sm font-bold text-[#172033] shadow-sm"
        >
          <CalendarCheck className="h-4 w-4" />
          Book Now
        </Link>
      </div>
    </>
  );
}
