import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Clock,
  CreditCard,
  MapPin,
  Ticket,
} from "lucide-react";
import { Button } from "./ui/primitives";
import {
  formatDateDisplay,
  formatTime12h,
  minutesToTime,
  timeToMinutes,
} from "@/lib/time";
import { apiFetch } from "@/lib/api";

interface DeskPassSectionProps {
  initialDate: string;
}

interface SlotInfo {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
}

type PassSpaceSlug = "coworking-hall-desk" | "executive-meeting-room";

const SPACE_CHIPS: ReadonlyArray<{
  slug: PassSpaceSlug;
  label: string;
  badge: string;
}> = [
  { slug: "coworking-hall-desk", label: "Hot desk", badge: "Coworking hall" },
  {
    slug: "executive-meeting-room",
    label: "Meeting room (7 seats)",
    badge: "Private room",
  },
];

const OPEN_HOUR = 9;
const CLOSE_HOUR = 21;

export function DeskPassSection({ initialDate }: DeskPassSectionProps) {
  const shouldReduceMotion = useReducedMotion();

  const [selectedSlug, setSelectedSlug] = useState<PassSpaceSlug>(
    "coworking-hall-desk"
  );
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("12:00");

  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotError, setSlotError] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch(
      `/api/availability?spaceSlug=${encodeURIComponent(
        selectedSlug
      )}&date=${encodeURIComponent(date)}&seats=1`
    )
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("fail"))))
      .then((data) => {
        if (!active) return;
        const list: SlotInfo[] = Array.isArray(data.slots) ? data.slots : [];
        setSlots(list);
        setSlotError(false);

        setStartTime((prevStart) => {
          const ok = list.some((s) => s.time === prevStart && s.available);
          const nextStart = ok
            ? prevStart
            : list.find((s) => s.available)?.time || prevStart;

          setEndTime((prevEnd) => {
            const sMins = timeToMinutes(nextStart);
            const eMins = timeToMinutes(prevEnd);
            if (eMins > sMins && eMins <= CLOSE_HOUR * 60) {
              let clean = true;
              for (let m = sMins; m < eMins; m += 60) {
                const sl = list.find((item) => timeToMinutes(item.time) === m);
                if (!sl || !sl.available) {
                  clean = false;
                  break;
                }
              }
              if (clean) return prevEnd;
            }
            return minutesToTime(Math.min(CLOSE_HOUR * 60, sMins + 60));
          });
          return nextStart;
        });
      })
      .catch(() => {
        if (!active) return;
        setSlotError(true);
        setSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSlug, date]);

  const isRangeOpen = useMemo(() => {
    if (slotError || loadingSlots || slots.length === 0) return false;
    const sMins = timeToMinutes(startTime);
    const eMins = timeToMinutes(endTime);
    if (eMins <= sMins || sMins < OPEN_HOUR * 60 || eMins > CLOSE_HOUR * 60) {
      return false;
    }
    for (let m = sMins; m < eMins; m += 60) {
      const sl = slots.find((item) => timeToMinutes(item.time) === m);
      if (!sl || !sl.available) return false;
    }
    return true;
  }, [slots, loadingSlots, slotError, startTime, endTime]);

  const startOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; disabled: boolean }> = [];
    for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
      const val = minutesToTime(h * 60);
      const sl = slots.find((s) => s.time === val);
      opts.push({
        value: val,
        label:
          sl && !sl.available
            ? `${formatTime12h(val)} — Not available`
            : formatTime12h(val),
        disabled: Boolean(sl && !sl.available),
      });
    }
    return opts;
  }, [slots, loadingSlots, slotError]);

  const endOptions = useMemo(() => {
    const sMins = timeToMinutes(startTime);
    const opts: Array<{ value: string; label: string; disabled: boolean }> = [];
    for (let m = sMins + 60; m <= CLOSE_HOUR * 60; m += 60) {
      const val = minutesToTime(m);
      let canBook = true;
      if (slots.length > 0) {
        for (let k = sMins; k < m; k += 60) {
          const sl = slots.find((item) => timeToMinutes(item.time) === k);
          if (!sl || !sl.available) {
            canBook = false;
            break;
          }
        }
      }
      opts.push({
        value: val,
        label: canBook
          ? formatTime12h(val)
          : `${formatTime12h(val)} — Not available`,
        disabled: !canBook,
      });
    }
    return opts;
  }, [startTime, slots]);

  const activeSpace =
    SPACE_CHIPS.find((c) => c.slug === selectedSlug) ?? SPACE_CHIPS[0];

  const bookHref = useMemo(() => {
    const params = new URLSearchParams({
      space: selectedSlug,
      date,
      startTime,
      endTime,
      durationType: "HOURLY",
      seats: "1",
    });
    return `/book?${params.toString()}`;
  }, [selectedSlug, date, startTime, endTime]);

  const isPassReady = Boolean(selectedSlug && date && isRangeOpen);
  const progressPercent = isPassReady ? 100 : selectedSlug && date ? 50 : 25;

  return (
    <section className="border-y border-[#EADDCF]/80 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-12 max-w-2xl space-y-3">
          <span className="inline-block rounded-full bg-[#F6B84B]/25 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#172033]">
            How it works
          </span>
          <h2 className="font-serif text-3xl font-semibold leading-tight text-[#172033] sm:text-5xl">
            Your desk pass, ready in four moves.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: Four Steps with Gold Progress Line */}
          <div className="relative lg:col-span-7">
            {/* Base line */}
            <div
              aria-hidden="true"
              className="absolute left-[19px] top-5 bottom-5 w-0.5 bg-[#EADDCF]"
            />
            {/* Animated gold progress line */}
            <motion.div
              aria-hidden="true"
              className="absolute left-[19px] top-5 w-0.5 origin-top bg-[#F6B84B]"
              initial={false}
              animate={{ height: `${progressPercent}%` }}
              transition={
                shouldReduceMotion
                  ? { duration: 0 }
                  : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
              }
              style={{ maxHeight: "calc(100% - 2.5rem)" }}
            />

            <ol className="relative space-y-6">
              {/* Step 1: Claim your seat */}
              <li className="flex gap-4">
                <span className="relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172033] font-serif text-sm font-semibold text-[#F6B84B] ring-4 ring-white">
                  01
                </span>
                <div className="flex-1 rounded-2xl border border-[#EADDCF] bg-[#FFFAF3] p-5 space-y-3">
                  <h3 className="font-serif text-xl font-semibold text-[#172033]">
                    Claim your seat
                  </h3>
                  <div
                    role="group"
                    aria-label="Choose a space for your desk pass"
                    className="flex flex-wrap gap-2"
                  >
                    {SPACE_CHIPS.map((chip) => {
                      const active = chip.slug === selectedSlug;
                      return (
                        <button
                          key={chip.slug}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setLoadingSlots(true);
                            setSelectedSlug(chip.slug);
                          }}
                          className={`rounded-full border px-4 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#172033] ${
                            active
                              ? "border-[#172033] bg-[#172033] text-[#F6B84B]"
                              : "border-[#DECDB7] bg-white text-[#172033] hover:border-[#F6B84B]"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </li>

              {/* Step 2: Pick a time */}
              <li className="flex gap-4">
                <span className="relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172033] font-serif text-sm font-semibold text-[#F6B84B] ring-4 ring-white">
                  02
                </span>
                <div className="flex-1 rounded-2xl border border-[#EADDCF] bg-[#FFFAF3] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-serif text-xl font-semibold text-[#172033]">
                      Pick a time
                    </h3>
                    <span className="text-xs font-medium text-slate-600">
                      {loadingSlots
                        ? "Checking live slots..."
                        : slotError
                        ? "Check live slots on booking page"
                        : isRangeOpen
                        ? "Available (IST)"
                        : "Selected time not available"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="pass-date"
                        className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                      >
                        <Calendar className="h-3 w-3" /> Date
                      </label>
                      <input
                        id="pass-date"
                        type="date"
                        min={initialDate}
                        value={date}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLoadingSlots(true);
                          setDate(!val || val < initialDate ? initialDate : val);
                        }}
                        className="h-10 w-full rounded-xl border border-[#DECDB7] bg-white px-3 text-xs font-medium text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pass-start"
                        className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                      >
                        <Clock className="h-3 w-3" /> Start
                      </label>
                      <select
                        id="pass-start"
                        value={startTime}
                        onChange={(e) => {
                          const next = e.target.value;
                          setStartTime(next);
                          const sMins = timeToMinutes(next);
                          if (timeToMinutes(endTime) <= sMins) {
                            setEndTime(
                              minutesToTime(Math.min(CLOSE_HOUR * 60, sMins + 60))
                            );
                          }
                        }}
                        className="h-10 w-full rounded-xl border border-[#DECDB7] bg-white px-2.5 text-xs font-medium text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                      >
                        {startOptions.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.disabled}
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="pass-end"
                        className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-600"
                      >
                        <Clock className="h-3 w-3" /> End
                      </label>
                      <select
                        id="pass-end"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="h-10 w-full rounded-xl border border-[#DECDB7] bg-white px-2.5 text-xs font-medium text-[#172033] focus:border-[#F6B84B] focus:outline-none"
                      >
                        {endOptions.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.disabled}
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </li>

              {/* Step 3: Pay online */}
              <li className="flex gap-4">
                <span className="relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172033] font-serif text-sm font-semibold text-[#F6B84B] ring-4 ring-white">
                  03
                </span>
                <div className="flex-1 rounded-2xl border border-[#EADDCF] bg-[#FFFAF3] p-5 flex items-start gap-3">
                  <CreditCard
                    className="h-5 w-5 text-[#172033] shrink-0 mt-0.5"
                    strokeWidth={1.75}
                  />
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#172033]">
                      Pay online
                    </h3>
                    <p className="text-sm text-slate-600">
                      Securely with Razorpay.
                    </p>
                  </div>
                </div>
              </li>

              {/* Step 4: Walk in */}
              <li className="flex gap-4">
                <span className="relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#172033] font-serif text-sm font-semibold text-[#F6B84B] ring-4 ring-white">
                  04
                </span>
                <div className="flex-1 rounded-2xl border border-[#EADDCF] bg-[#FFFAF3] p-5 flex items-start gap-3">
                  <MapPin
                    className="h-5 w-5 text-[#172033] shrink-0 mt-0.5"
                    strokeWidth={1.75}
                  />
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#172033]">
                      Walk in
                    </h3>
                    <p className="text-sm text-slate-600">
                      2nd floor, Suma Arcade, Saraswathipuram.
                    </p>
                  </div>
                </div>
              </li>
            </ol>
          </div>

          {/* Right: Ticket-Style Desk Pass with Perforated Edge & Tear-Off Stub */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="relative overflow-hidden rounded-3xl border border-[#EADDCF] bg-[#172033] text-[#FFFAF3] shadow-[0_24px_60px_-24px_rgba(23,32,51,0.38)]">
              {/* Top Pass Body */}
              <div className="relative p-6 sm:p-7 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#F6B84B]">
                      <Ticket className="h-4 w-4" />
                      Desk Pass
                    </div>
                    <p className="mt-1 font-serif text-2xl font-semibold text-white">
                      CoWorkMysore
                    </p>
                  </div>

                  {isPassReady && (
                    <motion.span
                      initial={
                        shouldReduceMotion ? false : { scale: 0.8, opacity: 0, rotate: -14 }
                      }
                      animate={{ scale: 1, opacity: 1, rotate: -8 }}
                      transition={{ duration: 0.35 }}
                      className="inline-block rounded-md border-2 border-[#F6B84B] px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-[#F6B84B]"
                    >
                      Ready
                    </motion.span>
                  )}
                </div>

                <div className="space-y-4 rounded-2xl bg-white/6 border border-white/10 p-4 text-sm">
                  <div>
                    <span className="block text-[11px] uppercase tracking-wider text-slate-300">
                      Space
                    </span>
                    <span className="font-serif text-xl font-semibold text-[#F6B84B]">
                      {activeSpace.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3">
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider text-slate-300">
                        Date
                      </span>
                      <span className="font-semibold text-white">
                        {formatDateDisplay(date)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] uppercase tracking-wider text-slate-300">
                        Time (IST)
                      </span>
                      <span className="font-semibold text-white">
                        {formatTime12h(startTime)} – {formatTime12h(endTime)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-3">
                    <span className="block text-[11px] uppercase tracking-wider text-slate-300">
                      Location
                    </span>
                    <span className="text-xs text-slate-200">
                      2nd floor, Suma Arcade, Saraswathipuram
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-300">
                  Pass preview only — not booked or paid yet.
                </p>
              </div>

              {/* Perforated Tear Line with Side Notches */}
              <div className="relative flex items-center" aria-hidden="true">
                <span className="absolute -left-3 h-6 w-6 rounded-full bg-white" />
                <div className="mx-5 w-full border-t-2 border-dashed border-[#F6B84B]/45" />
                <span className="absolute -right-3 h-6 w-6 rounded-full bg-white" />
              </div>

              {/* Tear-Off Stub */}
              <div className="bg-[#121929] p-6 sm:p-7 flex flex-col gap-3">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="uppercase tracking-widest">Pass Stub</span>
                  <span>{activeSpace.badge}</span>
                </div>
                <Button
                  asChild
                  variant="gold"
                  size="lg"
                  className="h-12 w-full rounded-full bg-[#F6B84B] text-base font-semibold text-[#172033] hover:bg-[#e5a83c]"
                >
                  <Link to={bookHref}>
                    Book this pass
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
