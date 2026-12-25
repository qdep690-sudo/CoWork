import { Link, useLocation } from "react-router-dom";
import { CalendarCheck, MessageCircle } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/constants";

export function FloatingActions() {
  const { pathname } = useLocation();
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-wrap items-center justify-end gap-2 max-w-[calc(100vw-2rem)]">
        <Link
          to="/book"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#F6B84B] px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold text-[#172033] shadow-lg hover:bg-[#e5a83c] transition-all"
        >
          <CalendarCheck className="h-4 w-4" />
          <span>Book now</span>
        </Link>
        <a
          href={BUSINESS_INFO.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with CoWorkMysore on WhatsApp"
          className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold text-white shadow-lg hover:bg-emerald-500 transition-all"
        >
          <MessageCircle className="h-4 w-4 sm:h-5 sm:w-5" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden border-t border-[#EADDCF] bg-white/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E66A3C]">
            Mysuru
          </p>
          <p className="text-xs font-semibold text-[#172033]">
            Executive Room ₹200/hr
          </p>
        </div>
        <Link
          to="/book"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F6B84B] px-4 py-2.5 text-sm font-bold text-[#172033] shadow-sm"
        >
          <CalendarCheck className="h-4 w-4" />
          Book Now
        </Link>
      </div>
    </>
  );
}
