import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, User, CalendarCheck, Phone } from "lucide-react";
import { useLanguage } from "@/lib/app-context";
import { BUSINESS_INFO } from "@/lib/constants";
import { Button } from "./ui/primitives";
import { cn } from "@/lib/utils";

export function Navbar() {
  const { pathname } = useLocation();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHome = pathname === "/";

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const transparentMode = isHome && !scrolled && !open;

  const navLinks = [
    { href: "/", label: t("nav.home") },
    { href: "/meeting-rooms", label: t("nav.meetingRooms") },
    { href: "/plans", label: t("nav.plans") },
    { href: "/gallery", label: t("nav.gallery") },
    { href: "/about", label: t("nav.about") },
    { href: "/contact", label: t("nav.contact") },
  ];

  return (
    <header
      className={cn(
        "z-40 transition-all duration-300",
        isHome ? "fixed top-0 inset-x-0" : "sticky top-0",
        transparentMode
          ? "border-b border-white/15 bg-[#172033]/25 backdrop-blur-sm"
          : "border-b border-[#EADFCF] bg-[#FFFAF3]/95 backdrop-blur-md shadow-[0_4px_24px_-16px_rgba(23,32,51,0.2)]"
      )}
    >
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white p-1 shadow-sm transition-transform duration-300 group-hover:scale-105">
            <img
              src="/images/logo.png"
              alt="CoWorkMysore logo"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span
              className={cn(
                "font-serif text-xl font-semibold tracking-tight transition-colors",
                transparentMode ? "text-white" : "text-[#172033]"
              )}
            >
              CoWork<span className="text-[#F6B84B]">Mysore</span>
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-7">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              className={cn(
                "text-sm font-medium transition-colors",
                transparentMode
                  ? pathname === link.href
                    ? "text-[#F6B84B] font-semibold"
                    : "text-white/90 hover:text-[#F6B84B]"
                  : pathname === link.href
                  ? "text-[#172033] font-semibold underline decoration-[#F6B84B] decoration-2 underline-offset-8"
                  : "text-slate-600 hover:text-[#E8693A]"
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-3">
          <a
            href={BUSINESS_INFO.phoneHref}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition-colors",
              transparentMode
                ? "text-white/90 hover:bg-white/10"
                : "text-[#172033] hover:bg-[#172033]/5"
            )}
          >
            <Phone className="h-4 w-4 text-[#F6B84B]" />
            {BUSINESS_INFO.phoneShort}
          </a>

          <Button
            asChild
            variant="gold"
            size="sm"
            className="rounded-full bg-[#F6B84B] px-5 text-[#172033] hover:bg-[#e5a83c]"
          >
            <Link to="/book">
              <CalendarCheck className="h-4 w-4" />
              Book now
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Button
            asChild
            variant="gold"
            size="sm"
            className="rounded-full bg-[#F6B84B] px-3.5 text-xs text-[#172033]"
          >
            <Link to="/book">Book now</Link>
          </Button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className={cn(
              "rounded-lg p-2 transition-colors",
              transparentMode
                ? "text-white hover:bg-white/10"
                : "text-[#172033] hover:bg-[#172033]/5"
            )}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-[#EADDCF] bg-[#FFFAF3] px-4 py-4 space-y-2 shadow-lg">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              to={link.href}
              onClick={() => setOpen(false)}
              className={cn(
                "block rounded-xl px-3.5 py-2.5 text-sm font-medium",
                pathname === link.href
                  ? "bg-white text-[#172033] font-semibold border border-[#EADDCF]"
                  : "text-slate-700"
              )}
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 border-t border-[#EADDCF] flex flex-col gap-2">
            <Button asChild variant="outline" className="w-full rounded-full">
              <a href={BUSINESS_INFO.phoneHref} onClick={() => setOpen(false)}>
                <Phone className="h-4 w-4 text-[#E8693A]" /> Call{" "}
                {BUSINESS_INFO.phoneShort}
              </a>
            </Button>
            <Button
              asChild
              variant="gold"
              className="w-full rounded-full bg-[#F6B84B] text-[#172033]"
            >
              <Link to="/book" onClick={() => setOpen(false)}>
                Book now
              </Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
