"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Wifi,
  Presentation,
  PenTool,
  Coffee,
  Zap,
  Car,
  Headset,
  ArrowRight,
  Calendar,
  Clock,
  Building2,
  Maximize2,
  X,
} from "lucide-react";
import { Button } from "./ui/primitives";
import { formatTime12h, minutesToTime, timeToMinutes } from "@/lib/time";
import type { GalleryItem } from "@/lib/constants";

interface SpaceDTO {
  id: string;
  slug: string;
  name: string;
  type: "MEETING_ROOM" | "COWORKING_HALL";
  capacity: number;
}

interface HomeClientProps {
  initialDate: string;
  spaces: SpaceDTO[];
  gallery: GalleryItem[];
}

interface SlotStatus {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
}

const EASE_SERENE = [0.22, 1, 0.36, 1] as const;

export function HomeClient({
  initialDate,
  gallery,
}: HomeClientProps) {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();

  const [spaceType, setSpaceType] = useState<
    "executive-meeting-room" | "coworking-hall-desk" | "dedicated-desk"
  >("executive-meeting-room");
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState("10:00");

  const [checkState, setCheckState] = useState<
    "idle" | "loading" | "ready" | "dedicated" | "error"
  >("idle");
  const [checkMessage, setCheckMessage] = useState("");
  const [daySlots, setDaySlots] = useState<SlotStatus[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const [lightboxImg, setLightboxImg] = useState<GalleryItem | null>(null);

  useEffect(() => {
    if (!lightboxImg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxImg(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImg]);

  const fadeUp = (delay = 0) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 20 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.15 },
          transition: { duration: 0.75, ease: EASE_SERENE, delay },
        };

  const resetAvailability = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setCheckState("idle");
    setCheckMessage("");
    setDaySlots([]);
  };

  const handleCheckAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (spaceType === "dedicated-desk") {
      setCheckState("dedicated");
      setCheckMessage(
        "Dedicated desks are reserved on monthly plans with your own fixed seat."
      );
      setDaySlots([]);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCheckState("loading");
    setCheckMessage("");
    setDaySlots([]);

    try {
      const res = await fetch(
        `/api/availability?spaceSlug=${encodeURIComponent(
          spaceType
        )}&date=${encodeURIComponent(date)}&seats=1`,
        { signal: controller.signal }
      );
      const data = (await res.json()) as {
        error?: string;
        isHoliday?: boolean;
        slots?: SlotStatus[];
      };
      if (controller.signal.aborted) return;

      if (!res.ok) {
        throw new Error(data.error || "Unable to check availability right now.");
      }

      const slots = Array.isArray(data.slots) ? data.slots : [];
      setDaySlots(slots);

      if (data.isHoliday) {
        setCheckMessage("The space is closed on the selected date.");
      } else {
        const match = slots.find((s) => s.time === time);
        if (match?.available) {
          setCheckMessage(
            `${formatTime12h(time)} is available on ${date}. Select a time below to continue.`
          );
        } else {
          const openCount = slots.filter((s) => s.available).length;
          setCheckMessage(
            openCount > 0
              ? `${formatTime12h(
                  time
                )} is unavailable (${match?.reason || "booked"}). Other open slots for ${date} are shown below.`
              : `No slots remain open on ${date}. Try another date.`
          );
        }
      }
      setCheckState("ready");
    } catch (err) {
      if (controller.signal.aborted) return;
      setCheckMessage(
        err instanceof Error
          ? err.message
          : "Could not load live slots right now. You can proceed directly to booking."
      );
      setCheckState("error");
    }
  };

  const handleBookSlot = (slotStart: string) => {
    const endTime = minutesToTime(
      Math.min(21 * 60, timeToMinutes(slotStart) + 60)
    );
    const params = new URLSearchParams({
      space: spaceType === "dedicated-desk" ? "coworking-hall-desk" : spaceType,
      date,
      startTime: slotStart,
      endTime,
      durationType: "HOURLY",
      seats: "1",
    });
    router.push(`/book?${params.toString()}`);
  };

  const spaceCards = [
    {
      title: "Hot desk",
      subtitle: "Coworking hall",
      description:
        "Drop in with your laptop to a quiet, sunlit marble work counter with ergonomic chairs and power at every seat.",
      image: "/images/coworking-hall.jpg",
      imageClass: "object-cover object-left",
      alt: "Hot desk seating along the marble counter at CoWorkMysore",
      href: "/book?space=coworking-hall-desk",
    },
    {
      title: "Dedicated desk",
      subtitle: "Reserved daily seat",
      description:
        "A consistent personal desk in our Saraswathipuram hall so you can settle into a steady daily rhythm.",
      image: "/images/coworking-hall.jpg",
      imageClass: "object-cover object-right",
      alt: "Dedicated coworking workspace at CoWorkMysore in Saraswathipuram",
      href: "/plans",
    },
    {
      title: "Meeting room",
      subtitle: "Seats 7",
      description:
        "A glass-partitioned conference room for client meetings, team workshops, and interviews, seated for up to 7.",
      image: "/images/meeting-room.jpg",
      imageClass: "object-cover object-center",
      alt: "7-seater meeting room with wooden table and projector screen at CoWorkMysore",
      href: "/book?space=executive-meeting-room",
    },
  ];

  const amenities = [
    {
      icon: Wifi,
      title: "Wi-Fi",
      desc: "High-speed fiber internet across the hall and meeting room.",
    },
    {
      icon: Presentation,
      title: "Projector / TV",
      desc: "Wall-mounted presentation screen ready for slides and calls.",
    },
    {
      icon: PenTool,
      title: "Whiteboard",
      desc: "Clean whiteboard and markers for workshops and planning.",
    },
    {
      icon: Coffee,
      title: "Tea / coffee",
      desc: "Fresh tea, coffee, and drinking water available on site.",
    },
    {
      icon: Zap,
      title: "Power backup",
      desc: "Uninterrupted backup power to keep your workday steady.",
    },
    {
      icon: Car,
      title: "Parking",
      desc: "Convenient parking access right off 1st Main Road.",
    },
    {
      icon: Headset,
      title: "Reception support",
      desc: "On-site front desk support for guests and check-ins.",
    },
  ];

  const steps = [
    {
      num: "01",
      title: "Choose a space",
      desc: "Select a hot desk, dedicated desk, or our 7-seater meeting room.",
    },
    {
      num: "02",
      title: "Pick a time",
      desc: "Check open hours between 9 AM and 9 PM on any day of the week.",
    },
    {
      num: "03",
      title: "Pay online",
      desc: "Complete your reservation securely through Razorpay in seconds.",
    },
    {
      num: "04",
      title: "Start working",
      desc: "Walk into Suma Arcade, Saraswathipuram, and settle straight in.",
    },
  ];

  const officeGallery: GalleryItem[] =
    gallery && gallery.length > 0
      ? gallery.map((item) => ({
          ...item,
          src:
            item.src.includes("uploaded-workspace-1")
              ? "/images/coworking-hall.jpg"
              : item.src.includes("uploaded-workspace-2")
              ? "/images/meeting-room.jpg"
              : item.src,
        }))
      : [
          {
            src: "/images/coworking-hall.jpg",
            title: "Coworking Hall",
            category: "Saraswathipuram",
            alt: "CoWorkMysore coworking hall with marble work counter and ergonomic chairs",
          },
          {
            src: "/images/meeting-room.jpg",
            title: "7-Seater Meeting Room",
            category: "Saraswathipuram",
            alt: "CoWorkMysore 7-seater meeting room with conference table and projector screen",
          },
        ];

  return (
    <div className="bg-[#FFFAF3] text-[#172033]">
      {/* 2. Full-screen Hero */}
      <section className="relative flex min-h-[92vh] items-center justify-center overflow-hidden bg-[#172033] pt-20 pb-28 text-white">
        <Image
          src="/images/coworking-hall.jpg"
          alt="CoWorkMysore coworking hall in Saraswathipuram, Mysuru"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#172033]/85 via-[#172033]/70 to-[#172033]/92"
        />

        {/* Subtle geometric concentric arcs inspired by calm studio design */}
        <svg
          aria-hidden="true"
          viewBox="0 0 800 800"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2 text-[#F6B84B]/15 sm:h-[820px] sm:w-[820px]"
          fill="none"
        >
          <circle cx="400" cy="400" r="220" stroke="currentColor" strokeWidth="1" />
          <circle cx="400" cy="400" r="320" stroke="currentColor" strokeWidth="0.9" />
          <path
            d="M160 660V380C160 220 267 110 400 80C533 110 640 220 640 380V660"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>

        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, ease: EASE_SERENE }}
            className="space-y-7"
          >
            <p className="inline-flex items-center gap-2 rounded-full border border-[#F6B84B]/40 bg-[#172033]/60 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.22em] text-[#F6B84B]">
              Saraswathipuram · Mysuru
            </p>

            <h1 className="font-serif text-4xl font-semibold leading-[1.08] tracking-[-0.02em] text-[#FFFAF3] sm:text-6xl lg:text-[4.25rem]">
              Find your focus in <span className="text-[#F6B84B]">Mysuru</span>
            </h1>

            <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-200 sm:text-xl">
              A calm, well-equipped space to work and meet in Saraswathipuram
            </p>

            <div className="flex flex-col items-center justify-center gap-3.5 pt-2 sm:flex-row">
              <Button
                asChild
                variant="gold"
                size="lg"
                className="h-13 rounded-full bg-[#F6B84B] px-8 text-base font-semibold text-[#172033] hover:bg-[#e5a83c]"
              >
                <Link href="/book">
                  Book a space
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-13 rounded-full border-white/35 bg-white/5 px-8 text-base text-white hover:bg-white/15 hover:text-white"
              >
                <a href="#spaces">See our spaces</a>
              </Button>
            </div>
          </motion.div>
        </div>

        {/* Gentle curved section divider */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 inset-x-0 overflow-hidden leading-none"
        >
          <svg
            viewBox="0 0 1440 80"
            preserveAspectRatio="none"
            className="h-12 w-full sm:h-16 text-[#FFFAF3]"
            fill="currentColor"
          >
            <path d="M0,32 C360,84 1080,84 1440,32 L1440,80 L0,80 Z" />
          </svg>
        </div>
      </section>

      {/* 3. Availability Bar */}
      <section className="relative z-20 mx-auto -mt-12 max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#EADFCF] bg-white p-5 shadow-[0_20px_50px_-24px_rgba(23,32,51,0.22)] sm:p-7">
          <form
            onSubmit={handleCheckAvailability}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <div>
              <label
                htmlFor="avail-space"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                <Building2 className="h-3.5 w-3.5 text-[#E8693A]" strokeWidth={1.6} />
                Space type
              </label>
              <select
                id="avail-space"
                value={spaceType}
                onChange={(e) => {
                  setSpaceType(
                    e.target.value as
                      | "executive-meeting-room"
                      | "coworking-hall-desk"
                      | "dedicated-desk"
                  );
                  resetAvailability();
                }}
                className="h-11 w-full rounded-xl border border-[#DECDB7] bg-[#FFFAF3] px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
              >
                <option value="executive-meeting-room">
                  Meeting room (seats 7)
                </option>
                <option value="coworking-hall-desk">Hot desk</option>
                <option value="dedicated-desk">Dedicated desk</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="avail-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                <Calendar className="h-3.5 w-3.5 text-[#E8693A]" strokeWidth={1.6} />
                Date
              </label>
              <input
                id="avail-date"
                type="date"
                min={initialDate}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  resetAvailability();
                }}
                required
                className="h-11 w-full rounded-xl border border-[#DECDB7] bg-[#FFFAF3] px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="avail-time"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                <Clock className="h-3.5 w-3.5 text-[#E8693A]" strokeWidth={1.6} />
                Time
              </label>
              <select
                id="avail-time"
                value={time}
                disabled={spaceType === "dedicated-desk"}
                onChange={(e) => {
                  setTime(e.target.value);
                  resetAvailability();
                }}
                className="h-11 w-full rounded-xl border border-[#DECDB7] bg-[#FFFAF3] px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none disabled:opacity-50"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 9).map((h) => {
                  const val = `${String(h).padStart(2, "0")}:00`;
                  return (
                    <option key={val} value={val}>
                      {formatTime12h(val)}
                    </option>
                  );
                })}
              </select>
            </div>

            <Button
              type="submit"
              variant="default"
              disabled={checkState === "loading"}
              className="h-11 w-full rounded-xl bg-[#172033] text-white hover:bg-[#24324d]"
            >
              {checkState === "loading" ? "Checking..." : "Check availability"}
            </Button>
          </form>

          {checkState !== "idle" && (
            <div className="mt-5 border-t border-[#EADDCF] pt-4" aria-live="polite">
              {checkMessage && (
                <p
                  className={`text-sm ${
                    checkState === "error" ? "text-[#E8693A]" : "text-[#172033]"
                  }`}
                >
                  {checkMessage}
                </p>
              )}

              {checkState === "dedicated" && (
                <div className="mt-3">
                  <Button
                    asChild
                    variant="gold"
                    size="sm"
                    className="rounded-full bg-[#F6B84B] text-[#172033]"
                  >
                    <Link href="/plans">
                      View dedicated desk plan
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}

              {checkState === "ready" && daySlots.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {daySlots
                    .filter((slot) => slot.available)
                    .map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        onClick={() => handleBookSlot(slot.time)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          slot.time === time
                            ? "border-[#172033] bg-[#F6B84B] text-[#172033]"
                            : "border-[#DECDB7] bg-[#FFFAF3] text-[#172033] hover:border-[#E8693A]"
                        }`}
                      >
                        {formatTime12h(slot.time)} – {formatTime12h(slot.endTime)}
                      </button>
                    ))}
                </div>
              )}

              {checkState === "error" && (
                <div className="mt-3">
                  <Button
                    asChild
                    variant="gold"
                    size="sm"
                    className="rounded-full bg-[#F6B84B] text-[#172033]"
                  >
                    <Link href="/book">Continue to booking</Link>
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Welcome */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-16 lg:px-8">
          <motion.div {...fadeUp(0)} className="lg:col-span-5">
            <div className="relative mx-auto aspect-[3/4] max-w-sm overflow-hidden rounded-t-[999px] rounded-b-3xl border border-[#EADDCF] bg-white p-2 shadow-[0_24px_60px_-28px_rgba(23,32,51,0.28)]">
              <div className="relative h-full w-full overflow-hidden rounded-t-[999px] rounded-b-2xl">
                <Image
                  src="/images/meeting-room.jpg"
                  alt="Calm sunlit meeting room at CoWorkMysore in Saraswathipuram"
                  fill
                  sizes="(max-width: 1024px) 90vw, 380px"
                  className="object-cover"
                />
              </div>
            </div>
          </motion.div>

          <motion.div {...fadeUp(0.1)} className="space-y-6 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8693A]">
              Welcome
            </p>
            <h2 className="font-serif text-3xl font-semibold leading-tight text-[#172033] sm:text-5xl">
              An unhurried place to do meaningful work.
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Set on 1st Main Road in Saraswathipuram, CoWorkMysore brings
              together quiet focus, natural warmth, and dependable office
              essentials under one roof. Whether you need a single desk for the
              day or a private room to host your team, everything is ready when
              you arrive.
            </p>
            <div className="flex flex-wrap gap-4 pt-1">
              <Button
                asChild
                variant="outline"
                className="rounded-full border-[#172033]/20 bg-white px-6 text-[#172033] hover:border-[#F6B84B]"
              >
                <Link href="/about">About our space</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="rounded-full px-4 text-[#172033] hover:text-[#E8693A]"
              >
                <Link href="/book-tour">
                  Schedule a visit <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Gentle curved transition */}
      <div aria-hidden="true" className="overflow-hidden leading-none text-white">
        <svg
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="h-8 w-full sm:h-12"
          fill="currentColor"
        >
          <path d="M0,48 C480,0 960,0 1440,48 L1440,48 L0,48 Z" />
        </svg>
      </div>

      {/* 5. Our Spaces */}
      <section id="spaces" className="bg-white py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mx-auto mb-14 max-w-2xl text-center space-y-3"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8693A]">
              Our spaces
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
              Room to focus, room to gather
            </h2>
            <p className="text-base text-slate-600">
              Three simple ways to work at Suma Arcade, tailored to solo workdays
              and small team sessions.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
            {spaceCards.map((card, index) => (
              <motion.div
                key={card.title}
                {...fadeUp(index * 0.08)}
                className="group flex flex-col justify-between rounded-3xl border border-[#EADDCF]/80 bg-[#FFFAF3] p-6 transition-shadow duration-300 hover:shadow-[0_20px_48px_-24px_rgba(23,32,51,0.22)]"
              >
                <div>
                  <div className="relative mb-6 aspect-[4/4.4] w-full overflow-hidden rounded-t-[999px] rounded-b-2xl bg-[#172033]">
                    <Image
                      src={card.image}
                      alt={card.alt}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className={`${card.imageClass} transition-transform duration-700 group-hover:scale-105`}
                    />
                  </div>

                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8693A]">
                    {card.subtitle}
                  </p>
                  <h3 className="mt-1.5 font-serif text-2xl font-semibold text-[#172033]">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {card.description}
                  </p>
                </div>

                <div className="mt-6">
                  <Button
                    asChild
                    variant="gold"
                    className="w-full rounded-full bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]"
                  >
                    <Link href={card.href}>
                      Book
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Gentle curved transition back to cream */}
      <div aria-hidden="true" className="overflow-hidden leading-none bg-white text-[#FFFAF3]">
        <svg
          viewBox="0 0 1440 48"
          preserveAspectRatio="none"
          className="h-8 w-full sm:h-12"
          fill="currentColor"
        >
          <path d="M0,48 C480,0 960,0 1440,48 L1440,48 L0,48 Z" />
        </svg>
      </div>

      {/* 6. Why work here */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mx-auto mb-14 max-w-2xl text-center space-y-3"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8693A]">
              Why work here
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
              Everyday essentials, thoughtfully handled
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {amenities.map((item, index) => (
              <motion.div
                key={item.title}
                {...fadeUp(index * 0.04)}
                className="rounded-3xl border border-[#EADDCF] bg-white p-6 transition-colors duration-300 hover:border-[#F6B84B]"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#EADDCF] bg-[#FFFAF3] text-[#172033]">
                  <item.icon className="h-5 w-5" strokeWidth={1.35} />
                </div>
                <h3 className="font-serif text-lg font-semibold text-[#172033]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. How it works */}
      <section className="border-y border-[#EADDCF]/80 bg-white py-20 sm:py-28">
        <div className="mx-auto grid max-w-6xl items-start gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <motion.div {...fadeUp(0)} className="space-y-5 lg:col-span-5 lg:sticky lg:top-28">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8693A]">
              How it works
            </p>
            <h2 className="font-serif text-3xl font-semibold leading-tight text-[#172033] sm:text-5xl">
              From booking to your desk in four calm steps.
            </h2>
            <p className="text-base leading-relaxed text-slate-600">
              No lengthy paperwork or back-and-forth calls. Check open times,
              reserve online, and walk right in.
            </p>
            <div className="pt-2">
              <Button
                asChild
                variant="gold"
                className="rounded-full bg-[#F6B84B] px-7 text-[#172033] hover:bg-[#e5a83c]"
              >
                <Link href="/book">
                  Book a space
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {steps.map((step, index) => (
              <motion.div
                key={step.num}
                {...fadeUp(index * 0.06)}
                className="rounded-3xl border border-[#EADDCF] bg-[#FFFAF3] p-6 sm:p-7"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#172033] font-serif text-sm font-semibold text-[#F6B84B]">
                  {step.num}
                </span>
                <h3 className="mt-4 font-serif text-xl font-semibold text-[#172033]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Gallery */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
          >
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E8693A]">
                Our office
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
                Inside CoWorkMysore
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              className="rounded-full border-[#172033]/20 bg-white px-6"
            >
              <Link href="/gallery">View full gallery</Link>
            </Button>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {officeGallery.slice(0, 4).map((item, idx) => (
              <motion.button
                key={`${item.src}-${idx}`}
                {...fadeUp(idx * 0.08)}
                type="button"
                onClick={() => setLightboxImg(item)}
                className="group relative h-80 w-full overflow-hidden rounded-3xl border border-[#EADDCF] bg-[#172033] text-left cursor-pointer sm:h-96"
              >
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/75 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between text-white">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-widest text-[#F6B84B]">
                      {item.category}
                    </p>
                    <p className="mt-0.5 font-serif text-xl font-semibold">
                      {item.title}
                    </p>
                  </div>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 backdrop-blur-xs">
                    <Maximize2 className="h-4 w-4" />
                  </span>
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Closing Banner */}
      <section className="relative overflow-hidden bg-[#172033] pt-20 pb-24 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-0 overflow-hidden leading-none text-[#FFFAF3]"
        >
          <svg
            viewBox="0 0 1440 56"
            preserveAspectRatio="none"
            className="h-8 w-full sm:h-12"
            fill="currentColor"
          >
            <path d="M0,0 L1440,0 L1440,16 C1080,62 360,62 0,16 Z" />
          </svg>
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 600 600"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 text-[#F6B84B]/12"
          fill="none"
        >
          <circle cx="300" cy="300" r="190" stroke="currentColor" strokeWidth="1" />
          <circle cx="300" cy="300" r="270" stroke="currentColor" strokeWidth="0.9" />
        </svg>

        <motion.div
          {...fadeUp(0)}
          className="relative z-10 mx-auto max-w-3xl px-4 text-center space-y-6"
        >
          <h2 className="font-serif text-3xl font-semibold text-[#FFFAF3] sm:text-5xl">
            Bring your ideas. We&apos;ve got the space.
          </h2>
          <p className="mx-auto max-w-xl text-base text-slate-300">
            Open Monday to Sunday, 9 AM to 9 PM in Saraswathipuram, Mysuru.
          </p>
          <div className="pt-2">
            <Button
              asChild
              variant="gold"
              size="lg"
              className="h-13 rounded-full bg-[#F6B84B] px-9 text-base font-semibold text-[#172033] hover:bg-[#e5a83c]"
            >
              <Link href="/book">
                Book now
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </motion.div>
      </section>

      {/* Lightbox Modal */}
      {lightboxImg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImg.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-[#172033]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-[70vh] w-full">
              <Image
                src={lightboxImg.src}
                alt={lightboxImg.alt}
                fill
                sizes="(max-width: 1024px) 95vw, 896px"
                className="object-contain"
              />
            </div>
            <div className="flex items-center justify-between px-6 py-4 text-white">
              <div>
                <p className="font-serif text-lg font-semibold">
                  {lightboxImg.title}
                </p>
                <p className="text-xs text-slate-300">{lightboxImg.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImg(null)}
                aria-label="Close gallery preview"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
