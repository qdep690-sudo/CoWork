"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, User, CalendarCheck } from "lucide-react";
import { useLanguage } from "./Providers";
import { Button } from "./ui/primitives";
import { cn } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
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
        {/* CoWorkMysore Logo */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-transform duration-300 group-hover:scale-105",
              transparentMode
                ? "bg-[#F6B84B] text-[#172033]"
                : "bg-[#172033] text-[#F6B84B]"
            )}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 21V11C4 6.5 7.8 3.5 12 2C16.2 3.5 20 6.5 20 11V21"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M8.5 21V13C8.5 10.5 10.1 9 12 8C13.9 9 15.5 10.5 15.5 13V21"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <line
                x1="2"
                y1="21"
                x2="22"
                y2="21"
                stroke="currentColor"
                strokeWidth="1.8"
              />
            </svg>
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

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-7">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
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

        {/* Desktop Right Actions */}
        <div className="hidden lg:flex items-center gap-3">
          <Link
            href="/account"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
              transparentMode
                ? "text-white/90 hover:bg-white/10"
                : "text-[#172033] hover:bg-[#172033]/5"
            )}
          >
            <User className="h-4 w-4 text-[#E8693A]" />
            {t("nav.account")}
          </Link>

          <Button
            asChild
            variant="gold"
            size="sm"
            className="rounded-full bg-[#F6B84B] px-5 text-[#172033] hover:bg-[#e5a83c]"
          >
            <Link href="/book">
              <CalendarCheck className="h-4 w-4" />
              Book now
            </Link>
          </Button>
        </div>

        {/* Mobile Toggle */}
        <div className="flex items-center gap-2 lg:hidden">
          <Button
            asChild
            variant="gold"
            size="sm"
            className="rounded-full bg-[#F6B84B] px-3.5 text-xs text-[#172033]"
          >
            <Link href="/book">Book now</Link>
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

      {/* Mobile Drawer */}
      {open && (
        <div className="lg:hidden border-t border-[#EADDCF] bg-[#FFFAF3] px-4 py-4 space-y-2 shadow-lg">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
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
              <Link href="/account" onClick={() => setOpen(false)}>
                <User className="h-4 w-4" /> {t("nav.account")}
              </Link>
            </Button>
            <Button
              asChild
              variant="gold"
              className="w-full rounded-full bg-[#F6B84B] text-[#172033]"
            >
              <Link href="/book" onClick={() => setOpen(false)}>
                Book now
              </Link>
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
