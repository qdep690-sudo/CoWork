import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Clock,
  Calendar,
  ShieldCheck,
  Repeat,
  ArrowLeft,
  ArrowRight,
  Phone,
  RefreshCw,
} from "lucide-react";
import { Badge, Button, Card, Input, Label, Textarea } from "./ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";
import { formatInr } from "@/lib/utils";
import {
  formatDateDisplay,
  formatTime12h,
  getIstTodayString,
  minutesToTime,
  timeToMinutes,
} from "@/lib/time";
import { calculateBookingPrice } from "@/lib/pricing";
import { openRazorpayCheckout } from "@/lib/use-razorpay";
import { useAuth } from "@/lib/app-context";
import { apiFetch } from "@/lib/api";

export interface BookingSpaceDTO {
  id: string;
  slug: string;
  name: string;
  type: "MEETING_ROOM" | "COWORKING_HALL";
  tagline: string;
  capacity: number;
  hourlyRatePaise: number;
  halfDayRatePaise: number;
  fullDayRatePaise: number;
  peakMultiplier: number;
  peakStartHour: number;
  peakEndHour: number;
  openHour: number;
  closeHour: number;
  images: unknown;
}

interface InitialParams {
  spaceId?: string;
  space?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  durationType?: string;
  seats?: string;
}

interface SlotItem {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
}

const POLL_INTERVAL_MS = 10_000;

export function BookingWizardClient({
  spaces,
  initial,
}: {
  spaces: BookingSpaceDTO[];
  initial: InitialParams;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const todayIst = getIstTodayString();

  const [step, setStep] = useState(1);
  const [selectedSlug, setSelectedSlug] = useState(
    spaces.find((s) => s.id === initial.spaceId)?.slug ||
      spaces.find((s) => s.slug === initial.space)?.slug ||
      spaces[0]?.slug ||
      "coworking-hall-desk"
  );
  const selectedSpace =
    spaces.find((s) => s.slug === selectedSlug) || spaces[0];

  const [bookingDate, setBookingDate] = useState(() =>
    initial.date && initial.date >= todayIst ? initial.date : todayIst
  );
  const [durationType, setDurationType] = useState<
    "HOURLY" | "HALF_DAY" | "FULL_DAY"
  >(
    initial.durationType === "HALF_DAY" || initial.durationType === "FULL_DAY"
      ? initial.durationType
      : "HOURLY"
  );
  const [startTime, setStartTime] = useState(initial.startTime || "10:00");
  const [endTime, setEndTime] = useState(() => {
    if (initial.endTime && initial.startTime) {
      const s = timeToMinutes(initial.startTime);
      const e = timeToMinutes(initial.endTime);
      if (e > s && e <= 21 * 60) return initial.endTime;
    }
    const baseStart = timeToMinutes(initial.startTime || "10:00");
    return minutesToTime(Math.min(21 * 60, baseStart + 60));
  });
  const [seats, setSeats] = useState(
    Math.max(1, Number(initial.seats || "1"))
  );
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringWeeks, setRecurringWeeks] = useState(4);

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [isHoliday, setIsHoliday] = useState(false);
  const [loadedKey, setLoadedKey] = useState("");
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState("");
  const [conflictNotice, setConflictNotice] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const currentKey = selectedSpace
    ? `${selectedSpace.slug}:${bookingDate}:${seats}`
    : "";
  const loadingSlots = Boolean(selectedSpace) && loadedKey !== currentKey;

  const [customerNameInput, setCustomerName] = useState<string | null>(null);
  const [customerEmailInput, setCustomerEmail] = useState<string | null>(null);
  const customerName = customerNameInput ?? user?.name ?? "";
  const customerEmail = customerEmailInput ?? user?.email ?? "";
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerCompany, setCustomerCompany] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const fetchAvailability = useCallback(
    async (opts?: { autoSnap?: boolean }) => {
      if (!selectedSpace) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const reqKey = `${selectedSpace.slug}:${bookingDate}:${seats}`;
      try {
        const res = await apiFetch(
          `/api/availability?spaceSlug=${encodeURIComponent(
            selectedSpace.slug
          )}&date=${encodeURIComponent(bookingDate)}&seats=${seats}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (controller.signal.aborted) return;

        const list: SlotItem[] = Array.isArray(data.slots) ? data.slots : [];
        setSlots(list);
        setIsHoliday(Boolean(data.isHoliday));
        setLastUpdatedLabel(
          new Date().toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );

        if (opts?.autoSnap) {
          setStartTime((prevStart) => {
            const currentOk = list.some(
              (s) => s.time === prevStart && s.available
            );
            const nextStart = currentOk
              ? prevStart
              : list.find((s) => s.available)?.time || prevStart;

            setEndTime((prevEnd) => {
              const sMins = timeToMinutes(nextStart);
              const eMins = timeToMinutes(prevEnd);
              if (eMins > sMins && eMins <= (selectedSpace.closeHour || 21) * 60) {
                const rangeClean = (() => {
                  for (let m = sMins; m < eMins; m += 60) {
                    const sl = list.find((item) => timeToMinutes(item.time) === m);
                    if (!sl || !sl.available) return false;
                  }
                  return true;
                })();
                if (rangeClean) return prevEnd;
              }
              return minutesToTime(
                Math.min((selectedSpace.closeHour || 21) * 60, sMins + 60)
              );
            });
            return nextStart;
          });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) {
          setLoadedKey(reqKey);
        }
      }
    },
    [selectedSpace, bookingDate, seats]
  );

  // Initial fetch & re-fetch when space/date/seats change
  useEffect(() => {
    if (!selectedSpace) return;
    let active = true;
    const reqKey = `${selectedSpace.slug}:${bookingDate}:${seats}`;

    apiFetch(
      `/api/availability?spaceSlug=${encodeURIComponent(
        selectedSpace.slug
      )}&date=${encodeURIComponent(bookingDate)}&seats=${seats}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list: SlotItem[] = Array.isArray(data.slots) ? data.slots : [];
        setSlots(list);
        setIsHoliday(Boolean(data.isHoliday));
        setLastUpdatedLabel(
          new Date().toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
        setStartTime((prevStart) => {
          const currentOk = list.some(
            (s) => s.time === prevStart && s.available
          );
          const nextStart = currentOk
            ? prevStart
            : list.find((s) => s.available)?.time || prevStart;

          setEndTime((prevEnd) => {
            const sMins = timeToMinutes(nextStart);
            const eMins = timeToMinutes(prevEnd);
            if (eMins > sMins && eMins <= (selectedSpace.closeHour || 21) * 60) {
              const rangeClean = (() => {
                for (let m = sMins; m < eMins; m += 60) {
                  const sl = list.find((item) => timeToMinutes(item.time) === m);
                  if (!sl || !sl.available) return false;
                }
                return true;
              })();
              if (rangeClean) return prevEnd;
            }
            return minutesToTime(
              Math.min((selectedSpace.closeHour || 21) * 60, sMins + 60)
            );
          });
          return nextStart;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedKey(reqKey);
      });

    return () => {
      active = false;
    };
  }, [selectedSpace, bookingDate, seats]);

  // Live background polling every 10 seconds without reloading the page
  useEffect(() => {
    if (!selectedSpace) return;
    const timer = window.setInterval(() => {
      void fetchAvailability({ autoSnap: false });
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchAvailability({ autoSnap: false });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [selectedSpace, fetchAvailability]);

  const openHour = selectedSpace?.openHour || 9;
  const closeHour = selectedSpace?.closeHour || 21;
  const openMins = openHour * 60;
  const closeMins = closeHour * 60;

  const isRangeAvailable = useCallback(
    (rangeStart: string, rangeEnd: string) => {
      const sMins = timeToMinutes(rangeStart);
      const eMins = timeToMinutes(rangeEnd);
      if (sMins < openMins || eMins > closeMins || eMins <= sMins) {
        return false;
      }
      if (slots.length === 0) return false;
      for (let m = sMins; m < eMins; m += 60) {
        const slot = slots.find((sl) => timeToMinutes(sl.time) === m);
        if (!slot || !slot.available) return false;
      }
      return true;
    },
    [slots, openMins, closeMins]
  );

  const effectiveStart = durationType === "FULL_DAY" ? "09:00" : startTime;
  const effectiveEnd = useMemo(() => {
    if (durationType === "FULL_DAY") return "21:00";
    if (durationType === "HALF_DAY") {
      return minutesToTime(Math.min(closeMins, timeToMinutes(effectiveStart) + 240));
    }
    const sMins = timeToMinutes(effectiveStart);
    const eMins = timeToMinutes(endTime);
    if (eMins > sMins && eMins <= closeMins) return endTime;
    return minutesToTime(Math.min(closeMins, sMins + 60));
  }, [durationType, effectiveStart, endTime, closeMins]);

  const effectiveHours = Math.max(
    1,
    (timeToMinutes(effectiveEnd) - timeToMinutes(effectiveStart)) / 60
  );

  const rangeHasConflict = useMemo(() => {
    if (isHoliday || bookingDate < getIstTodayString()) return true;
    if (slots.length === 0) return false;
    return !isRangeAvailable(effectiveStart, effectiveEnd);
  }, [isHoliday, bookingDate, slots.length, isRangeAvailable, effectiveStart, effectiveEnd]);

  const startTimeOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string; disabled: boolean }> = [];
    for (let h = openHour; h < closeHour; h++) {
      const val = minutesToTime(h * 60);
      const slot = slots.find((s) => s.time === val);
      const neededEnd =
        durationType === "HALF_DAY"
          ? minutesToTime(h * 60 + 240)
          : minutesToTime((h + 1) * 60);
      const fitsDuration =
        durationType === "HALF_DAY"
          ? h * 60 + 240 <= closeMins && isRangeAvailable(val, neededEnd)
          : Boolean(slot?.available);
      opts.push({
        value: val,
        label: slot
          ? slot.available
            ? formatTime12h(val)
            : `${formatTime12h(val)} — Not available`
          : formatTime12h(val),
        disabled: slots.length > 0 ? !fitsDuration : false,
      });
    }
    return opts;
  }, [openHour, closeHour, closeMins, slots, durationType, isRangeAvailable]);

  const endTimeOptions = useMemo(() => {
    const sMins = timeToMinutes(effectiveStart);
    const opts: Array<{ value: string; label: string; disabled: boolean }> = [];
    for (let m = sMins + 60; m <= closeMins; m += 60) {
      const val = minutesToTime(m);
      const canBook = slots.length === 0 || isRangeAvailable(effectiveStart, val);
      opts.push({
        value: val,
        label: canBook
          ? `${formatTime12h(val)} (${(m - sMins) / 60} hr${
              (m - sMins) / 60 > 1 ? "s" : ""
            })`
          : `${formatTime12h(val)} — Not available`,
        disabled: !canBook,
      });
    }
    return opts;
  }, [effectiveStart, closeMins, slots.length, isRangeAvailable]);

  if (!selectedSpace) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <p className="text-slate-600">
          Spaces are temporarily unavailable. Please try refreshing the page or
          call{" "}
          <a href={BUSINESS_INFO.phoneHref} className="underline font-semibold">
            {BUSINESS_INFO.phoneShort}
          </a>
          .
        </p>
      </div>
    );
  }

  const occurrences = isRecurring ? recurringWeeks : 1;

  const price = calculateBookingPrice({
    space: selectedSpace,
    startTime: effectiveStart,
    endTime: effectiveEnd,
    durationType,
    seats,
    addons: [],
    occurrences,
  });

  const handleSelectStartTime = (nextStart: string) => {
    setConflictNotice("");
    setError("");
    setStartTime(nextStart);
    const sMins = timeToMinutes(nextStart);
    if (durationType === "HALF_DAY") {
      setEndTime(minutesToTime(Math.min(closeMins, sMins + 240)));
      return;
    }
    const currentEndMins = timeToMinutes(endTime);
    if (
      currentEndMins <= sMins ||
      currentEndMins > closeMins ||
      !isRangeAvailable(nextStart, endTime)
    ) {
      setEndTime(minutesToTime(Math.min(closeMins, sMins + 60)));
    }
  };

  const handleSelectSlotButton = (slot: SlotItem) => {
    if (!slot.available) return;
    setConflictNotice("");
    setError("");
    if (durationType === "FULL_DAY") {
      setDurationType("HOURLY");
    }
    setStartTime(slot.time);
    const sMins = timeToMinutes(slot.time);
    if (durationType === "HALF_DAY") {
      setEndTime(minutesToTime(Math.min(closeMins, sMins + 240)));
    } else {
      setEndTime(slot.endTime);
    }
  };

  const handlePayNow = async () => {
    setError("");
    setConflictNotice("");
    const normalizedPhone = customerPhone.replace(/\D/g, "");
    if (!customerName.trim()) {
      setError("Please enter your full name and 10-digit mobile number.");
      return;
    }
    if (!/^\d{10}$/.test(normalizedPhone)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (rangeHasConflict) {
      const msg = "Sorry, this time was just booked. Please choose another.";
      setConflictNotice(msg);
      setError(msg);
      setStep(2);
      void fetchAvailability({ autoSnap: false });
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await apiFetch("/api/bookings/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          spaceSlug: selectedSpace.slug,
          bookingDate,
          startTime: effectiveStart,
          endTime: effectiveEnd,
          durationType,
          seats,
          isRecurring,
          recurringWeeks: isRecurring ? recurringWeeks : 1,
          addons: [],
          couponCode: "",
                  customerName,
          customerEmail: "",
          customerPhone: normalizedPhone,
          whatsappOptIn: false,
          customerCompany: "",
          notes: "",
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        if (orderRes.status === 409) {
          const conflictMsg =
            orderData.error ||
            "Sorry, this time was just booked. Please choose another.";
          setConflictNotice(conflictMsg);
          setError(conflictMsg);
          setStep(2);
          void fetchAvailability({ autoSnap: false });
          setSubmitting(false);
          return;
        }
        throw new Error(orderData.error || "Unable to reserve slot.");
      }

      await openRazorpayCheckout({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency,
        name: "CoWorkMysore",
        description: `${selectedSpace.name} (${orderData.bookingCode})`,
        order_id: orderData.orderId,
        prefill: {
          name: customerName,
          email: customerEmail,
          contact: normalizedPhone,
        },
        theme: { color: "#172033" },
        handler: async (response) => {
          const verifyRes = await apiFetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...response,
              kind: "BOOKING",
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            setError(verifyData.error || "Payment verification failed");
            setSubmitting(false);
            return;
          }
          navigate(`/booking/confirmation/${verifyData.bookingCode}`);
        },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking checkout failed");
      setSubmitting(false);
    }
  };

  const stepsMeta = ["1. Space", "2. Date & Time", "3. Details", "4. Book & Pay"];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">
          10-Minute Slot Hold · Real-Time IST Availability
        </Badge>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#172033]">
          Book Your Workspace
        </h1>
        <p className="text-sm text-slate-600 flex items-center gap-2">
          <span>Need help before booking?</span>
          <a
            href={BUSINESS_INFO.phoneHref}
            className="inline-flex items-center gap-1 font-semibold text-[#172033] hover:underline"
          >
            <Phone className="h-3.5 w-3.5 text-[#E8693A]" />
            Call {BUSINESS_INFO.phoneShort}
          </a>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {stepsMeta.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <button
              key={label}
              type="button"
              onClick={() => num < step && setStep(num)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                active
                  ? "bg-[#172033] text-[#F6B84A]"
                  : done
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                  : "bg-white text-slate-500 border border-[#EADDCF]"
              }`}
            >
              {done && <Check className="inline h-3 w-3 mr-1" />}
              {label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8">
          <Card className="p-6 sm:p-8">
            {step === 1 && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Choose a Space
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {spaces.map((sp) => {
                    const isSelected = sp.slug === selectedSpace.slug;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          setSelectedSlug(sp.slug);
                          setSeats(1);
                          setConflictNotice("");
                        }}
                        className={`text-left rounded-2xl border-2 overflow-hidden transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? "border-[#F6B84A] ring-4 ring-[#F6B84A]/15"
                            : "border-[#EADDCF] hover:border-[#E66A3C]"
                        }`}
                      >
                        <div className="relative h-40 w-full bg-[#172033]">
                          <img
                            src={
                              sp.slug === "executive-meeting-room" ||
                              sp.type === "MEETING_ROOM"
                                ? "/images/meeting-room.jpg"
                                : sp.slug === "dedicated-desk"
                                ? "/images/dedicated-desk.jpg"
                                : "/images/coworking-hall.jpg"
                            }
                            alt={sp.name}
                            className="h-full w-full object-cover object-center"
                          />
                        </div>
                        <div className="p-4 space-y-1.5 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase text-[#E66A3C]">
                              {sp.type === "MEETING_ROOM"
                                ? `${sp.capacity} Seats (Private Room)`
                                : `${sp.capacity} Seats`}
                            </span>
                            {isSelected && <Badge variant="gold">Selected</Badge>}
                          </div>
                          <p className="font-serif text-lg font-bold text-[#172033]">
                            {sp.name}
                          </p>
                          <p className="text-xs text-slate-600">
                            {formatInr(sp.hourlyRatePaise)}/hr ·{" "}
                            {formatInr(sp.fullDayRatePaise)}/day
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedSpace.type === "COWORKING_HALL" && (
                  <div className="max-w-xs">
                    <Label>Number of Seats</Label>
                    <select
                      value={seats}
                      onChange={(e) => setSeats(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                    >
                      {Array.from(
                        { length: Math.min(10, selectedSpace.capacity) },
                        (_, i) => i + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "Seat" : "Seats"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="rounded-xl border border-[#EADDCF] bg-[#FFF9F2] p-4 space-y-3">
                  <label className="flex items-center gap-2.5 cursor-pointer text-sm font-semibold text-[#172033]">
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="h-4 w-4 accent-[#172033]"
                    />
                    <Repeat className="h-4 w-4 text-[#E66A3C]" />
                    Make this a recurring weekly booking
                  </label>
                  {isRecurring && (
                    <div className="flex items-center gap-3 pl-6">
                      <span className="text-xs text-slate-600">Repeat for</span>
                      <select
                        value={recurringWeeks}
                        onChange={(e) =>
                          setRecurringWeeks(Number(e.target.value))
                        }
                        className="h-9 rounded-lg border border-[#DECDB7] bg-white px-2.5 text-xs font-semibold"
                      >
                        {[2, 3, 4, 6, 8, 12].map((w) => (
                          <option key={w} value={w}>
                            {w} weeks
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button onClick={() => setStep(2)} variant="gold" size="lg">
                    Select Date &amp; Time <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-2xl font-bold text-[#172033]">
                    Choose Date &amp; Time (IST)
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <RefreshCw className="h-3.5 w-3.5 text-[#E66A3C]" />
                    Auto-updates every 10s
                    {lastUpdatedLabel ? ` · ${lastUpdatedLabel}` : ""}
                  </span>
                </div>

                {conflictNotice && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
                  >
                    {conflictNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="booking-date">Booking Date (Calendar)</Label>
                    <Input
                      id="booking-date"
                      type="date"
                      min={getIstTodayString()}
                      value={bookingDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        const minDate = getIstTodayString();
                        setConflictNotice("");
                        setError("");
                        if (!val || val < minDate) {
                          setBookingDate(minDate);
                        } else {
                          setBookingDate(val);
                        }
                      }}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pricing-package">Pricing Package</Label>
                    <select
                      id="pricing-package"
                      value={durationType}
                      onChange={(e) => {
                        const next = e.target.value as
                          | "HOURLY"
                          | "HALF_DAY"
                          | "FULL_DAY";
                        setConflictNotice("");
                        setDurationType(next);
                        if (next === "HALF_DAY") {
                          const sMins = timeToMinutes(startTime);
                          setEndTime(
                            minutesToTime(Math.min(closeMins, sMins + 240))
                          );
                        }
                      }}
                      className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                    >
                      <option value="HOURLY">
                        Hourly ({formatInr(selectedSpace.hourlyRatePaise)}/hr)
                      </option>
                      <option value="HALF_DAY">
                        Half Day — 4 hrs (
                        {formatInr(selectedSpace.halfDayRatePaise)})
                      </option>
                      <option value="FULL_DAY">
                        Full Day — 9 AM to 9 PM (
                        {formatInr(selectedSpace.fullDayRatePaise)})
                      </option>
                    </select>
                  </div>
                </div>

                {durationType !== "FULL_DAY" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="start-time">Start Time (9 AM – 9 PM IST)</Label>
                      <select
                        id="start-time"
                        value={effectiveStart}
                        onChange={(e) => handleSelectStartTime(e.target.value)}
                        className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                      >
                        {startTimeOptions.map((opt) => (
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
                      <Label htmlFor="end-time">End Time (After Start)</Label>
                      {durationType === "HALF_DAY" ? (
                        <Input
                          id="end-time"
                          readOnly
                          value={`${formatTime12h(effectiveEnd)} (4 hrs)`}
                          className="bg-slate-50"
                        />
                      ) : (
                        <select
                          id="end-time"
                          value={effectiveEnd}
                          onChange={(e) => {
                            setConflictNotice("");
                            setError("");
                            setEndTime(e.target.value);
                          }}
                          className="h-10 w-full rounded-lg border border-[#DECDB7] bg-white px-3 text-sm"
                        >
                          {endTimeOptions.map((opt) => (
                            <option
                              key={opt.value}
                              value={opt.value}
                              disabled={opt.disabled}
                            >
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <Label className="mb-0">
                      All Time Slots for {formatDateDisplay(bookingDate)} (IST)
                    </Label>
                    <span className="text-xs text-slate-500">
                      {selectedSpace.type === "MEETING_ROOM"
                        ? "1 booking holds the entire 7-seat room"
                        : `${selectedSpace.capacity} seats total`}
                    </span>
                  </div>

                  {loadingSlots ? (
                    <p className="text-sm text-slate-500 py-4">
                      Loading live availability...
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {slots.map((slot) => {
                        const slotStartMins = timeToMinutes(slot.time);
                        const selStartMins = timeToMinutes(effectiveStart);
                        const selEndMins = timeToMinutes(effectiveEnd);
                        const inSelectedRange =
                          slot.available &&
                          slotStartMins >= selStartMins &&
                          slotStartMins < selEndMins;

                        return (
                          <button
                            key={slot.time}
                            type="button"
                            disabled={!slot.available}
                            aria-disabled={!slot.available}
                            onClick={() => handleSelectSlotButton(slot)}
                            className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                              !slot.available
                                ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75"
                                : inSelectedRange
                                ? "bg-[#F6B84A] text-[#172033] border-[#172033] shadow-xs cursor-pointer"
                                : "bg-white text-[#172033] border-[#DECDB7] hover:border-[#172033] cursor-pointer"
                            }`}
                          >
                            <div className="truncate">
                              {formatTime12h(slot.time)} –{" "}
                              {formatTime12h(slot.endTime)}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium">
                              {!slot.available
                                ? "Not available"
                                : selectedSpace.type === "COWORKING_HALL"
                                ? `${slot.remainingSeats} ${
                                    slot.remainingSeats === 1 ? "seat" : "seats"
                                  } left`
                                : "Available"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {rangeHasConflict && (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900">
                    Selected range ({formatTime12h(effectiveStart)} –{" "}
                    {formatTime12h(effectiveEnd)}) overlaps unavailable or past
                    hours. Please select an open start and end time.
                  </p>
                )}

                <div className="rounded-xl border border-[#EADDCF] bg-[#FFF9F2] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Date</span>
                    <span className="font-semibold text-[#172033]">
                      {formatDateDisplay(bookingDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Time</span>
                    <span className="font-semibold text-[#172033]">
                      {formatTime12h(effectiveStart)} –{" "}
                      {formatTime12h(effectiveEnd)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Duration</span>
                    <span className="font-semibold text-[#172033]">
                      {effectiveHours} hr{effectiveHours > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Price</span>
                    <span className="font-bold text-[#172033]">
                      {formatInr(price.totalAmountPaise)}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    variant="gold"
                    size="lg"
                    disabled={rangeHasConflict || loadingSlots}
                    onClick={() => {
                      if (rangeHasConflict) return;
                      setError("");
                      setStep(3);
                    }}
                  >
                    Enter Your Details <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Your Contact Details
                </h2>

                <div>
                  <Label>Full Name *</Label>
                  <Input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    required
                  />
                </div>
                <div>
                  <Label>10-Digit Mobile Number *</Label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    value={customerPhone}
                    onChange={(e) =>
                      setCustomerPhone(
                        e.target.value.replace(/\D/g, "").slice(0, 10)
                      )
                    }
                    placeholder={BUSINESS_INFO.phoneShort}
                    required
                  />
                </div>

                <div className="flex justify-between pt-2">
                  <Button variant="outline" onClick={() => setStep(2)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    variant="gold"
                    size="lg"
                    onClick={() => {
                      const normalizedPhone = customerPhone.replace(/\D/g, "");
                      if (!customerName.trim()) {
                        setError(
                          "Please fill in your name and 10-digit mobile number."
                        );
                        return;
                      }
                      if (!/^\d{10}$/.test(normalizedPhone)) {
                        setError("Please enter a valid 10-digit mobile number.");
                        return;
                      }
                      setCustomerPhone(normalizedPhone);
                      setError("");
                      setStep(4);
                    }}
                  >
                    Review &amp; Pay <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Review &amp; Pay via Razorpay
                </h2>

                <div className="rounded-xl bg-[#FFF9F2] p-5 border border-[#EADDCF] space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Space</span>
                    <span className="font-semibold text-[#172033]">
                      {selectedSpace.name}
                      {selectedSpace.type === "COWORKING_HALL"
                        ? ` (${seats} ${seats === 1 ? "seat" : "seats"})`
                        : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Date</span>
                    <span className="font-semibold text-[#172033]">
                      {formatDateDisplay(bookingDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Time</span>
                    <span className="font-semibold text-[#172033]">
                      {formatTime12h(effectiveStart)} –{" "}
                      {formatTime12h(effectiveEnd)} IST
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Duration</span>
                    <span className="font-semibold text-[#172033]">
                      {effectiveHours} hr{effectiveHours > 1 ? "s" : ""}
                      {isRecurring ? ` · Weekly × ${recurringWeeks}` : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Customer</span>
                    <span className="font-semibold text-[#172033]">
                      {customerName} ({customerPhone})
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#EADDCF] pt-2.5">
                    <span className="font-semibold text-[#172033]">
                      Total Payable
                    </span>
                    <span className="font-bold text-[#172033]">
                      {formatInr(price.totalAmountPaise, true)}
                    </span>
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
                    {error}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row justify-between gap-3">
                  <Button variant="outline" onClick={() => setStep(3)}>
                    <ArrowLeft className="h-4 w-4" /> Edit Details
                  </Button>
                  <Button
                    variant="gold"
                    size="lg"
                    disabled={submitting}
                    onClick={handlePayNow}
                    className="sm:min-w-[240px]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {submitting
                      ? "Reserving Slot..."
                      : `Pay ${formatInr(price.totalAmountPaise)} Now`}
                  </Button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Clicking Pay places a 10-minute exclusive hold on your slot
                  while completing UPI, Card, Netbanking, or Wallet payment via
                  Razorpay.
                </p>
              </div>
            )}
          </Card>
        </div>

        <Card className="lg:col-span-4 p-6 sticky top-24 space-y-4 border-[#F6B84A]/40">
          <h3 className="font-serif text-xl font-bold text-[#172033]">
            Price Summary
          </h3>
          <div className="text-xs text-slate-600 space-y-1 border-b border-[#EADDCF] pb-3">
            <p className="font-semibold text-[#172033]">{selectedSpace.name}</p>
            <p className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-[#E66A3C]" />
              {formatDateDisplay(bookingDate)}
              {isRecurring ? ` (×${recurringWeeks} weeks)` : ""}
            </p>
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#E66A3C]" />
              {formatTime12h(effectiveStart)} – {formatTime12h(effectiveEnd)}{" "}
              IST ({effectiveHours}h)
            </p>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Space Charge</span>
              <span>{formatInr(price.spaceGrossPaise, true)}</span>
            </div>
            <div className="flex justify-between border-t border-[#EADDCF] pt-3 text-lg font-bold text-[#172033]">
              <span>Total Payable</span>
              <span>{formatInr(price.totalAmountPaise, true)}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
