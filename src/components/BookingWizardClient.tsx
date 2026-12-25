"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  Check,
  Clock,
  Calendar,
  ShieldCheck,
  Repeat,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { Badge, Button, Card, Input, Label, Textarea } from "./ui/primitives";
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

interface SpaceDTO {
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
  images: unknown;
}

interface SlotItem {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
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

export function BookingWizardClient({
  spaces,
  initial,
}: {
  spaces: SpaceDTO[];
  initial: InitialParams;
}) {
  const router = useRouter();
  const { data: session } = useSession();

  const [step, setStep] = useState(1);
  const [selectedSlug, setSelectedSlug] = useState(
    spaces.find((s) => s.id === initial.spaceId)?.slug ||
      spaces.find((s) => s.slug === initial.space)?.slug ||
      spaces[0]?.slug ||
      "executive-meeting-room"
  );
  const selectedSpace =
    spaces.find((s) => s.slug === selectedSlug) || spaces[0];

  const [bookingDate, setBookingDate] = useState(
    initial.date || getIstTodayString()
  );
  const [durationType, setDurationType] = useState<
    "HOURLY" | "HALF_DAY" | "FULL_DAY"
  >(
    initial.durationType === "HALF_DAY" || initial.durationType === "FULL_DAY"
      ? initial.durationType
      : "HOURLY"
  );
  const [startTime, setStartTime] = useState(initial.startTime || "10:00");
  const [hoursCount, setHoursCount] = useState(() => {
    if (initial.startTime && initial.endTime) {
      const diff =
        (timeToMinutes(initial.endTime) - timeToMinutes(initial.startTime)) /
        60;
      if (diff >= 1 && diff <= 12) return diff;
    }
    return 2;
  });
  const [seats, setSeats] = useState(
    Math.max(1, Number(initial.seats || "1"))
  );
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringWeeks, setRecurringWeeks] = useState(4);

  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [customerName, setCustomerName] = useState(session?.user?.name || "");
  const [customerEmail, setCustomerEmail] = useState(
    session?.user?.email || ""
  );
  const [customerPhone, setCustomerPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [customerCompany, setCustomerCompany] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Sync user email if session loads later
  useEffect(() => {
    if (session?.user?.email && !customerEmail) {
      setCustomerEmail(session.user.email);
    }
    if (session?.user?.name && !customerName) {
      setCustomerName(session.user.name);
    }
  }, [session, customerEmail, customerName]);

  // Fetch live slots whenever space, date, or seats change
  useEffect(() => {
    if (!selectedSpace) return;
    let active = true;
    setLoadingSlots(true);
    fetch(
      `/api/availability?spaceSlug=${encodeURIComponent(
        selectedSpace.slug
      )}&date=${bookingDate}&seats=${seats}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: SlotItem[] = data.slots || [];
        setSlots(list);
        setStartTime((prev) => {
          const currentOk = list.some((s) => s.time === prev && s.available);
          if (currentOk) return prev;
          const firstOpen = list.find((s) => s.available);
          return firstOpen ? firstOpen.time : prev;
        });
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSpace, bookingDate, seats]);

  if (!selectedSpace) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <p className="text-slate-600">
          Spaces are not configured yet. Please run the database seed script.
        </p>
      </div>
    );
  }

  const effectiveStart = durationType === "FULL_DAY" ? "09:00" : startTime;
  const effectiveHours =
    durationType === "FULL_DAY"
      ? 12
      : durationType === "HALF_DAY"
      ? 4
      : hoursCount;
  const effectiveEnd = minutesToTime(
    Math.min(21 * 60, timeToMinutes(effectiveStart) + effectiveHours * 60)
  );

  // Check whether every hour in [effectiveStart, effectiveEnd) is open
  const rangeHasConflict = (() => {
    if (slots.length === 0) return false;
    const sMins = timeToMinutes(effectiveStart);
    const eMins = timeToMinutes(effectiveEnd);
    for (let m = sMins; m < eMins; m += 60) {
      const slot = slots.find((sl) => timeToMinutes(sl.time) === m);
      if (!slot || !slot.available) return true;
    }
    return false;
  })();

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

  const handlePayNow = async () => {
    setError("");
    if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
      setError("Please enter your name, email, and phone number.");
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await fetch("/api/bookings/create-order", {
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
          customerEmail,
          customerPhone,
          whatsappOptIn,
          customerCompany,
          notes,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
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
          contact: customerPhone,
        },
        theme: { color: "#172033" },
        handler: async (response) => {
          const verifyRes = await fetch("/api/payments/verify", {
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
          router.push(`/booking/confirmation/${verifyData.bookingCode}`);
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

  const stepsMeta = [
    "1. Space",
    "2. Date & Slots",
    "3. Details",
    "4. Pay",
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2">
        <Badge variant="gold">10-Minute Slot Hold · Admin Review After Payment</Badge>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#172033]">
          Book the Executive Meeting Room
        </h1>
      </div>

      {/* Stepper */}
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
        {/* Left Wizard Steps */}
        <div className="lg:col-span-8">
          <Card className="p-6 sm:p-8">
            {/* STEP 1: SPACE */}
            {step === 1 && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Choose a Space
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {spaces.map((sp) => {
                    const imgs = Array.isArray(sp.images)
                      ? (sp.images as string[])
                      : ["/images/uploaded-workspace-1.png"];
                    const isSelected = sp.slug === selectedSpace.slug;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => {
                          setSelectedSlug(sp.slug);
                          setSeats(1);
                        }}
                        className={`text-left rounded-2xl border-2 overflow-hidden transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#F6B84A] ring-4 ring-[#F6B84A]/15"
                            : "border-[#EADDCF] hover:border-[#E66A3C]"
                        }`}
                      >
                        <div className="relative h-44 w-full bg-[#172033]">
                          <Image
                            src={
                              sp.type === "MEETING_ROOM"
                                ? "/images/uploaded-workspace-2.png"
                                : imgs[0] || "/images/uploaded-workspace-1.png"
                            }
                            alt={sp.name}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="p-4 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold uppercase text-[#E66A3C]">
                              Up to {sp.capacity}{" "}
                              {sp.type === "MEETING_ROOM" ? "People" : "Seats"}
                            </span>
                            {isSelected && <Badge variant="gold">Selected</Badge>}
                          </div>
                          <p className="font-serif text-lg font-bold text-[#172033]">
                            {sp.name}
                          </p>
                          <p className="text-xs text-slate-600">
                            From {formatInr(sp.hourlyRatePaise)}/hr ·{" "}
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
                      <span className="text-xs text-slate-600">
                        Repeat every week for
                      </span>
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
                    Select Date & Time <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 2: DATE & TIME SLOTS */}
            {step === 2 && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Choose Date & Time Slots
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>Booking Date</Label>
                    <Input
                      type="date"
                      min={getIstTodayString()}
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Pricing Package</Label>
                    <select
                      value={durationType}
                      onChange={(e) =>
                        setDurationType(
                          e.target.value as "HOURLY" | "HALF_DAY" | "FULL_DAY"
                        )
                      }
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

                {durationType === "HOURLY" && (
                  <div>
                    <Label>How Many Hours?</Label>
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                      {[1, 2, 3, 4, 5, 6].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setHoursCount(h)}
                          className={`rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                            hoursCount === h
                              ? "bg-[#172033] text-white border-[#172033]"
                              : "bg-white text-[#172033] border-[#DECDB7]"
                          }`}
                        >
                          {h} hr{h > 1 ? "s" : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {durationType !== "FULL_DAY" && (
                  <div>
                    <Label>Available Start Times (IST)</Label>
                    {loadingSlots ? (
                      <p className="text-sm text-slate-500 py-4">
                        Loading real-time slots...
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {slots.map((slot) => {
                          const isSelected = startTime === slot.time;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={!slot.available}
                              onClick={() => setStartTime(slot.time)}
                              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                                !slot.available
                                  ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                                  : isSelected
                                  ? "bg-[#F6B84A] text-[#172033] border-[#E66A3C] shadow-xs cursor-pointer"
                                  : "bg-white text-[#172033] border-[#DECDB7] hover:border-[#E66A3C] cursor-pointer"
                              }`}
                            >
                              <div>{formatTime12h(slot.time)}</div>
                              <div className="text-[10px] font-normal opacity-75">
                                {slot.available
                                  ? selectedSpace.type === "COWORKING_HALL"
                                    ? `${slot.remainingSeats} left`
                                    : "Available"
                                  : slot.reason || "Booked"}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {rangeHasConflict && (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                    Some hours in your selected range ({formatTime12h(effectiveStart)} –{" "}
                    {formatTime12h(effectiveEnd)}) are unavailable. Please adjust
                    start time or duration.
                  </p>
                )}

                <div className="flex justify-between pt-2">
                  <Button variant="outline" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    variant="gold"
                    size="lg"
                    disabled={rangeHasConflict}
                    onClick={() => setStep(3)}
                  >
                    Enter Your Details <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* STEP 3: CUSTOMER DETAILS */}
            {step === 3 && (
              <div className="space-y-5">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Your Contact Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                    <Label>Phone / WhatsApp *</Label>
                    <Input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="+91 98455 40209"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label>Email Address *</Label>
                    <Input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                    />
                  </div>
                  <div>
                    <Label>Company Name (Optional)</Label>
                    <Input
                      value={customerCompany}
                      onChange={(e) => setCustomerCompany(e.target.value)}
                      placeholder="Mysuru Ventures Pvt Ltd"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#172033]"
                  />
                  <span>
                    Send me WhatsApp updates about this booking, including
                    payment, approval, and refund status.
                  </span>
                </label>

                <div>
                  <Label>Special Requests (Optional)</Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="HDMI adapter, seating layout, or visitor list..."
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
                      if (!customerName || !customerEmail || !customerPhone) {
                        setError("Please fill in name, email, and phone.");
                        return;
                      }
                      setError("");
                      setStep(4);
                    }}
                  >
                    Review & Pay <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
                {error && <p className="text-xs text-red-600">{error}</p>}
              </div>
            )}

            {/* STEP 4: REVIEW & PAY */}
            {step === 4 && (
              <div className="space-y-6">
                <h2 className="font-serif text-2xl font-bold text-[#172033]">
                  Confirm & Pay via Razorpay
                </h2>

                <div className="rounded-xl bg-[#FFF9F2] p-5 border border-[#EADDCF] space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Space</span>
                    <span className="font-semibold text-[#172033]">
                      {selectedSpace.name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Date & Time</span>
                    <span className="font-semibold text-[#172033]">
                      {formatDateDisplay(bookingDate)} ·{" "}
                      {formatTime12h(effectiveStart)} –{" "}
                      {formatTime12h(effectiveEnd)}
                    </span>
                  </div>
                  {isRecurring && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Recurring</span>
                      <span className="font-semibold text-[#E66A3C]">
                        Weekly × {recurringWeeks} occurrences
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Customer</span>
                    <span className="font-semibold text-[#172033]">
                      {customerName} ({customerPhone})
                    </span>
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-700">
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
                  Payment is collected now. Your booking is confirmed after our
                  team reviews it. Rejected bookings are refunded.
                </p>
              </div>
            )}
          </Card>
        </div>

        {/* Right Sticky Summary */}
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
              {formatTime12h(effectiveStart)} – {formatTime12h(effectiveEnd)} (
              {effectiveHours}h)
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
