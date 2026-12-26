import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Clock,
  Building2,
  Maximize2,
  X,
  Focus,
  Briefcase,
  Users,
  Wifi,
  Coffee,
  Droplets,
  Zap,
  MapPin,
  FileText,
  Landmark,
  Phone,
  CheckCircle2,
} from "lucide-react";
import { Button } from "./ui/primitives";
import { formatTime12h, minutesToTime, timeToMinutes } from "@/lib/time";
import { BUSINESS_INFO, type GalleryItem } from "@/lib/constants";
import { apiFetch } from "@/lib/api";
import { DeskPassSection } from "./DeskPassSection";
import { CinematicHero } from "./CinematicHero";

export interface SpaceDTO {
  id: string;
  slug: string;
  name: string;
  nameKn?: string;
  type: "MEETING_ROOM" | "COWORKING_HALL";
  tagline?: string;
  taglineKn?: string;
  description?: string;
  descriptionKn?: string;
  capacity: number;
  hourlyRatePaise?: number;
  halfDayRatePaise?: number;
  fullDayRatePaise?: number;
  amenities?: unknown;
  rules?: unknown;
  images?: unknown;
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

type IntentKey = "focus-alone" | "work-every-day" | "meet-my-team";

const EASE_SERENE = [0.22, 1, 0.36, 1] as const;

export function HomeClient({ initialDate, gallery }: HomeClientProps) {
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [selectedIntent, setSelectedIntent] =
    useState<IntentKey>("focus-alone");

  const [spaceType, setSpaceType] = useState<
    "executive-meeting-room" | "coworking-hall-desk"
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

  const [enquiryService, setEnquiryService] = useState<string | null>(null);
  const [enqName, setEnqName] = useState("");
  const [enqPhone, setEnqPhone] = useState("");
  const [enqEmail, setEnqEmail] = useState("");
  const [enqMessage, setEnqMessage] = useState("");
  const [enqState, setEnqState] = useState<
    "idle" | "submitting" | "success" | "error"
  >("idle");
  const [enqError, setEnqError] = useState("");

  useEffect(() => {
    if (!lightboxImg && !enquiryService) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxImg(null);
        setEnquiryService(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxImg, enquiryService]);

  const openEnquiry = (service: string) => {
    setEnquiryService(service);
    setEnqState("idle");
    setEnqError("");
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryService) return;
    setEnqState("submitting");
    setEnqError("");

    try {
      const res = await apiFetch("/api/business-enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: enqName,
          phone: enqPhone,
          service: enquiryService,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to submit enquiry right now.");
      }
      setEnqState("success");
      setEnqName("");
      setEnqPhone("");
      setEnqEmail("");
      setEnqMessage("");
    } catch (err) {
      setEnqError(
        err instanceof Error ? err.message : "Unable to submit enquiry."
      );
      setEnqState("error");
    }
  };

  const fadeUp = (delay = 0) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.15 },
          transition: { duration: 0.7, ease: EASE_SERENE, delay },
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
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCheckState("loading");
    setCheckMessage("");
    setDaySlots([]);

    try {
      const res = await apiFetch(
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
      space: spaceType,
      date,
      startTime: slotStart,
      endTime,
      durationType: "HOURLY",
      seats: "1",
    });
    navigate(`/book?${params.toString()}`);
  };

  const amenitiesStrip = [
    { icon: Wifi, label: "Wi-Fi" },
    { icon: Coffee, label: "Tea/Coffee" },
    { icon: Droplets, label: "Drinking water" },
    { icon: Zap, label: "Power backup" },
  ];

  const intentOptions = useMemo(
    () => [
      {
        key: "focus-alone" as const,
        choiceTitle: "Focus alone",
        choiceHint: "Drop in with your laptop",
        icon: Focus,
        spaceName: "Hot desk",
        tag: "Coworking Hall · Flexible seating",
        description:
          "Pull up an ergonomic chair at our sunlit marble work counter in Saraswathipuram. Plug in, stay quiet, and move cleanly through your workday.",
        image: "/images/coworking-hall.jpg",
        imageClass: "object-cover object-center",
        alt: "Hot desk seating in the coworking hall at CoWorkMysore",
        href: "/book?space=coworking-hall-desk",
        panelClass: "bg-[#172033] text-[#FFFAF3]",
        badgeClass: "bg-[#F6B84B] text-[#172033]",
        subtextClass: "text-[#FFFAF3]/90",
        buttonClass: "bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]",
        tabActiveClass:
          "bg-[#172033] text-[#FFFAF3] border-[#172033] shadow-lg shadow-[#172033]/20",
      },
      {
        key: "work-every-day" as const,
        choiceTitle: "Coworking per month",
        choiceHint: "₹999 / month",
        icon: Briefcase,
        spaceName: "Coworking per month",
        tag: "Monthly Access · ₹999/month",
        description:
          "Monthly coworking access in Saraswathipuram with reliable Wi-Fi, ambient lighting, ergonomic seating, and a calm workday routine.",
        image: "/images/coworking-space.jpg",
        imageClass: "object-contain bg-[#172033]",
        alt: "Coworking space at CoWorkMysore in Saraswathipuram with marble counter, chairs, and posters",
        href: "/book?space=coworking-hall-desk",
        isEnquiry: true,
        panelClass: "bg-[#F6B84B] text-[#172033]",
        badgeClass: "bg-[#172033] text-[#FFFAF3]",
        subtextClass: "text-[#172033]/90",
        buttonClass: "bg-[#172033] text-[#FFFAF3] hover:bg-[#24324d]",
        tabActiveClass:
          "bg-[#F6B84B] text-[#172033] border-[#F6B84B] shadow-lg shadow-[#F6B84B]/25",
      },
      {
        key: "meet-my-team" as const,
        choiceTitle: "Meet my team",
        choiceHint: "Pitch, plan & collaborate",
        icon: Users,
        spaceName: "Meeting room (seats 7)",
        tag: "Private Room · Glass partition",
        description:
          "Bring up to 7 people around a solid wood conference table equipped with a wall-mounted projector screen, air conditioning, and glass partition privacy.",
        image: "/images/meeting-room.jpg",
        imageClass: "object-cover object-center",
        alt: "7-seater meeting room with wooden conference table and projector screen at CoWorkMysore",
        href: "/book?space=executive-meeting-room",
        panelClass: "bg-white border border-[#EADDCF] text-[#172033]",
        badgeClass: "bg-[#F6B84B] text-[#172033]",
        subtextClass: "text-slate-600",
        buttonClass: "bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]",
        tabActiveClass:
          "bg-[#172033] text-[#F6B84B] border-[#172033] shadow-lg shadow-[#172033]/20",
      },
    ],
    []
  );

  const activeIntent =
    intentOptions.find((item) => item.key === selectedIntent) ??
    intentOptions[0];

  const businessServices = [
    {
      icon: MapPin,
      title: "Virtual office",
      desc: "A business address in Saraswathipuram without renting a full-time desk.",
    },
    {
      icon: FileText,
      title: "GST registration support",
      desc: "Help with the address documents and process for your GST application.",
    },
    {
      icon: Landmark,
      title: "Private limited company registration",
      desc: "Guidance to set up your Pvt Ltd company, from documents to registration.",
    },
  ];

  const officeGallery: GalleryItem[] = (() => {
    const raw: GalleryItem[] =
      gallery && gallery.length > 0
        ? gallery.map((item) => ({
            ...item,
            src: item.src.includes("uploaded-workspace-1")
              ? "/images/coworking-space.jpg"
              : item.src.includes("uploaded-workspace-2")
              ? "/images/meeting-room.jpg"
              : item.src,
          }))
        : [
            {
              src: "/images/coworking-space.jpg",
              title: "Coworking Space",
              category: "Saraswathipuram",
              alt: "CoWorkMysore coworking space with marble counter, chairs, and posters",
            },
            {
              src: "/images/meeting-room.jpg",
              title: "7-Seater Meeting Room",
              category: "Saraswathipuram",
              alt: "CoWorkMysore 7-seater meeting room with conference table and projector screen",
            },
          ];
    if (!raw.some((item) => item.src === "/images/coworking-space.jpg")) {
      raw.unshift({
        src: "/images/coworking-space.jpg",
        title: "Coworking Space",
        category: "Saraswathipuram",
        alt: "CoWorkMysore coworking space with marble counter, chairs, and posters",
      });
    }
    const seen = new Set<string>();
    return raw.filter((item) => {
      if (seen.has(item.src)) return false;
      seen.add(item.src);
      return true;
    });
  })();

  return (
    <div className="bg-[#FFFAF3] text-[#172033]">
      {/* 1. Door-Opening Hero revealing "What are you here to do?" directly behind the doors */}
      <CinematicHero
        behindDoor={
          <section className="w-full bg-[#FFFAF3] py-6 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mb-10 text-center space-y-3"
          >
            <span className="inline-block rounded-full bg-[#F6B84B]/25 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#172033]">
              Pick your rhythm
            </span>
            <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
              What are you here to do?
            </h2>
            <p className="mx-auto max-w-2xl text-sm sm:text-base text-slate-600">
              A plug-and-play workspace and office space for startups and
              freelancers — choose a hot desk, monthly coworking, or a meeting
              room on rent in Mysore.
            </p>
          </motion.div>

          {/* Three Large Choices */}
          <div
            role="tablist"
            aria-label="Choose how you want to use CoWorkMysore"
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            {intentOptions.map((option) => {
              const active = option.key === selectedIntent;
              const Icon = option.icon;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedIntent(option.key)}
                  className={`flex items-center gap-4 rounded-2xl border-2 px-6 py-5 text-left transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#172033] ${
                    active
                      ? option.tabActiveClass
                      : "border-[#EADDCF] bg-white text-[#172033] hover:border-[#F6B84B]"
                  }`}
                >
                  <span
                    className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? "bg-white/15 text-[#F6B84B]"
                        : "bg-[#FFFAF3] text-[#172033] border border-[#EADDCF]"
                    }`}
                  >
                    <Icon
                      className={`h-6 w-6 ${
                        active && option.key === "work-every-day"
                          ? "text-[#172033]"
                          : ""
                      }`}
                      strokeWidth={1.75}
                    />
                  </span>
                  <span>
                    <span className="block font-serif text-xl font-semibold">
                      {option.choiceTitle}
                    </span>
                    <span
                      className={`block text-sm ${
                        active ? "opacity-90" : "text-slate-600"
                      }`}
                    >
                      {option.choiceHint}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Interactive Showcase Panel (Navy / Gold / Cream) */}
          <div className="mt-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeIntent.key}
                role="tabpanel"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.32, ease: EASE_SERENE }}
                className={`overflow-hidden rounded-3xl shadow-[0_24px_60px_-24px_rgba(23,32,51,0.22)] transition-colors duration-300 ${activeIntent.panelClass}`}
              >
                <div className="grid grid-cols-1 items-center lg:grid-cols-12">
                  <div className="relative aspect-[16/11] w-full overflow-hidden lg:col-span-6 lg:aspect-auto lg:h-[420px]">
                    <img
                      src={activeIntent.image}
                      alt={activeIntent.alt}
                      className={`h-full w-full ${activeIntent.imageClass}`}
                    />
                  </div>

                  <div className="flex flex-col justify-center space-y-5 p-7 sm:p-10 lg:col-span-6 lg:p-12">
                    <span
                      className={`inline-flex w-fit items-center rounded-full px-3.5 py-1 text-xs font-semibold uppercase tracking-wider ${activeIntent.badgeClass}`}
                    >
                      {activeIntent.tag}
                    </span>

                    <h3 className="font-serif text-3xl font-semibold sm:text-4xl">
                      {activeIntent.spaceName}
                    </h3>

                    <p
                      className={`text-base font-medium leading-relaxed sm:text-lg ${activeIntent.subtextClass}`}
                    >
                      {activeIntent.description}
                    </p>

                    <div className="pt-2">
                      {"isEnquiry" in activeIntent && activeIntent.isEnquiry ? (
                        <Button
                          type="button"
                          size="lg"
                          onClick={() => openEnquiry(activeIntent.spaceName)}
                          className={`h-12 rounded-full px-8 text-base font-semibold shadow-md ${activeIntent.buttonClass}`}
                        >
                          Enquire now
                          <ArrowRight className="h-4 w-4" />
                        </Button>
                      ) : (
                        <Button
                          asChild
                          size="lg"
                          className={`h-12 rounded-full px-8 text-base font-semibold shadow-md ${activeIntent.buttonClass}`}
                        >
                          <Link to={activeIntent.href}>
                            Book this
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </section>
        }
      />

      {/* Compact Amenities Strip (Wi-Fi, Tea/Coffee, Drinking water, Power backup only) */}
      <section aria-label="Included essentials" className="relative z-20 mx-auto -mt-8 max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#EADDCF] bg-white px-5 py-4 shadow-[0_14px_36px_-20px_rgba(23,32,51,0.22)] sm:grid-cols-4 sm:gap-4">
          {amenitiesStrip.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-center justify-center gap-2.5 py-1 text-sm font-semibold text-[#172033]"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFFAF3] border border-[#EADDCF] text-[#172033]">
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Live Availability Check */}
      <section className="bg-[#172033] py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="mb-7 text-center">
            <h2 className="font-serif text-3xl font-semibold text-[#FFFAF3] sm:text-4xl">
              Check live slot availability
            </h2>
          </div>

          <div className="rounded-3xl border border-[#EADDCF] bg-[#FFFAF3] p-5 text-[#172033] shadow-[0_24px_56px_-24px_rgba(0,0,0,0.35)] sm:p-7">
            <form
              onSubmit={handleCheckAvailability}
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
            >
              <div>
                <label
                  htmlFor="avail-space"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  <Building2
                    className="h-3.5 w-3.5 text-[#172033]"
                    strokeWidth={1.75}
                  />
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
                    );
                    resetAvailability();
                  }}
                  className="h-11 w-full rounded-xl border border-[#DECDB7] bg-white px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                >
                  <option value="executive-meeting-room">
                    Meeting room (seats 7)
                  </option>
                  <option value="coworking-hall-desk">Hot desk</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="avail-date"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  <Calendar
                    className="h-3.5 w-3.5 text-[#172033]"
                    strokeWidth={1.75}
                  />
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
                  className="h-11 w-full rounded-xl border border-[#DECDB7] bg-white px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="avail-time"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  <Clock
                    className="h-3.5 w-3.5 text-[#172033]"
                    strokeWidth={1.75}
                  />
                  Time
                </label>
                <select
                  id="avail-time"
                  value={time}
                  onChange={(e) => {
                    setTime(e.target.value);
                    resetAvailability();
                  }}
                  className="h-11 w-full rounded-xl border border-[#DECDB7] bg-white px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none disabled:opacity-50"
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
                variant="gold"
                disabled={checkState === "loading"}
                className="h-11 w-full rounded-xl bg-[#F6B84B] font-semibold text-[#172033] hover:bg-[#e5a83c]"
              >
                {checkState === "loading"
                  ? "Checking..."
                  : "Check availability"}
              </Button>
            </form>

            {checkState !== "idle" && (
              <div
                className="mt-5 border-t border-[#EADDCF] pt-4"
                aria-live="polite"
              >
                {checkMessage && (
                  <p className="text-sm font-medium text-[#172033]">
                    {checkMessage}
                  </p>
                )}

                {checkState === "dedicated" && (
                  <div className="mt-3">
                    <Button
                      asChild
                      variant="gold"
                      size="sm"
                      className="rounded-full bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]"
                    >
                      <Link to="/plans?selected=coworking-monthly">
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
                              : "border-[#DECDB7] bg-white text-[#172033] hover:border-[#172033]"
                          }`}
                        >
                          {formatTime12h(slot.time)} –{" "}
                          {formatTime12h(slot.endTime)}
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
                      className="rounded-full bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]"
                    >
                      <Link to="/book">Continue to booking</Link>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Business Address & Registration Services */}
      <section className="border-t border-[#EADDCF] bg-white py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mx-auto mb-12 max-w-2xl text-center space-y-3"
          >
            <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
              Start and grow your business 
            </h2>
            <p className="text-base text-slate-600 sm:text-lg">
              A business address and registration help, along with your
              workspace.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {businessServices.map((service, idx) => {
              const Icon = service.icon;
              return (
                <motion.div
                  key={service.title}
                  {...fadeUp(idx * 0.06)}
                  className="flex flex-col justify-between rounded-3xl border border-[#EADDCF] bg-[#FFFAF3] p-6 sm:p-7"
                >
                  <div className="space-y-4">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#172033] text-[#F6B84B]">
                      <Icon className="h-6 w-6" strokeWidth={1.75} />
                    </span>
                    <h3 className="font-serif text-2xl font-semibold text-[#172033]">
                      {service.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {service.desc}
                    </p>
                  </div>

                  <div className="mt-6">
                    <Button
                      type="button"
                      variant="gold"
                      onClick={() => openEnquiry(service.title)}
                      className="w-full rounded-full bg-[#F6B84B] text-[#172033] hover:bg-[#e5a83c]"
                    >
                      Enquire now
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </motion.div>
              );
            })}
          </div>

          <div className="mt-10 flex flex-col items-center gap-4 text-center">
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-full border-[#172033] bg-[#172033] px-7 text-[#FFFAF3] hover:bg-[#24324d] hover:text-white"
            >
              <a href={BUSINESS_INFO.phoneHref}>
                <Phone className="h-4 w-4 text-[#F6B84B]" />
                Call us: {BUSINESS_INFO.phoneShort}
              </a>
            </Button>
            <p className="text-xs text-slate-500">
              Registrations are subject to government verification and approval.
            </p>
          </div>
        </div>
      </section>

      {/* 5. How it works (Interactive Desk Pass) */}
      <DeskPassSection initialDate={initialDate} />

      {/* 6. Gallery */}
      <section className="bg-[#FFFAF3] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp(0)}
            className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
          >
            <div className="space-y-2">
              <span className="inline-block rounded-full bg-[#F6B84B]/25 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#172033]">
                Our office
              </span>
              <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-5xl">
                Inside CoWorkMysore
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              className="rounded-full border-[#172033]/25 bg-white px-6 text-[#172033] hover:border-[#F6B84B]"
            >
              <Link to="/gallery">View full gallery</Link>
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
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/80 via-transparent to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between text-[#FFFAF3]">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-[#F6B84B]">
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

      {/* 7. Closing Banner */}
      <section className="relative overflow-hidden bg-[#172033] pt-20 pb-24 text-[#FFFAF3]">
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
              <Link to="/book">
                Book space
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </motion.div>
      </section>

      {/* Business Service Enquiry Modal */}
      {enquiryService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Enquire about ${enquiryService}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172033]/75 p-4 backdrop-blur-xs"
          onClick={() => setEnquiryService(null)}
        >
          <div
            className="relative w-full max-w-lg rounded-3xl border border-[#EADDCF] bg-[#FFFAF3] p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEnquiryService(null)}
              aria-label="Close enquiry form"
              className="absolute right-5 top-5 rounded-full p-2 text-[#172033]/70 hover:bg-[#EADDCF]/50 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            {enqState === "success" ? (
              <div className="py-8 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#172033] text-[#F6B84B]">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h3 className="font-serif text-2xl font-semibold text-[#172033]">
                  Enquiry received
                </h3>
                <p className="text-sm text-slate-600">
                  Thank you for enquiring about{" "}
                  <strong>{enquiryService}</strong>. We will get back to you
                  shortly.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <Button
                    asChild
                    variant="gold"
                    className="rounded-full bg-[#F6B84B] text-[#172033]"
                  >
                    <a href={BUSINESS_INFO.phoneHref}>
                      <Phone className="h-4 w-4" />
                      Call us: {BUSINESS_INFO.phoneShort}
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setEnquiryService(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleEnquirySubmit} className="space-y-4">
                <div className="pr-8">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Business enquiry
                  </p>
                  <h3 className="font-serif text-2xl font-semibold text-[#172033]">
                    {enquiryService}
                  </h3>
                </div>

                <div>
                  <label
                    htmlFor="enq-name"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#172033]"
                  >
                    Name *
                  </label>
                  <input
                    id="enq-name"
                    required
                    value={enqName}
                    onChange={(e) => setEnqName(e.target.value)}
                    placeholder="Your full name"
                    className="h-11 w-full rounded-xl border border-[#DECDB7] bg-white px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="enq-phone"
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[#172033]"
                  >
                    Phone Number (10 digits) *
                  </label>
                  <input
                    id="enq-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    required
                    value={enqPhone}
                    onChange={(e) =>
                      setEnqPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="9845540209"
                    className="h-11 w-full rounded-xl border border-[#DECDB7] bg-white px-3.5 text-sm text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                  />
                </div>

                {enqError && (
                  <p className="text-xs font-medium text-red-600">{enqError}</p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setEnquiryService(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="gold"
                    disabled={enqState === "submitting"}
                    className="rounded-full bg-[#F6B84B] px-6 text-[#172033] hover:bg-[#e5a83c]"
                  >
                    {enqState === "submitting" ? "Sending..." : "Submit enquiry"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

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
            className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-[#F6B84B]/30 bg-[#172033]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative flex h-[70vh] w-full items-center justify-center bg-black/40">
              <img
                src={lightboxImg.src}
                alt={lightboxImg.alt}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div className="flex items-center justify-between px-6 py-4 text-[#FFFAF3]">
              <div>
                <p className="font-serif text-lg font-semibold">
                  {lightboxImg.title}
                </p>
                <p className="text-xs text-[#F6B84B]">{lightboxImg.category}</p>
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
