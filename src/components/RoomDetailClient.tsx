"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Users,
  Clock,
  ShieldAlert,
  ArrowRight,
  Calendar,
  Maximize2,
} from "lucide-react";
import { Badge, Button, Card } from "./ui/primitives";
import { formatInr } from "@/lib/utils";
import { formatTime12h, getIstTodayString, minutesToTime, timeToMinutes } from "@/lib/time";
import { calculateBookingPrice } from "@/lib/pricing";

interface SpaceDetail {
  id: string;
  slug: string;
  name: string;
  type: "MEETING_ROOM" | "COWORKING_HALL";
  tagline: string;
  description: string;
  capacity: number;
  hourlyRatePaise: number;
  halfDayRatePaise: number;
  fullDayRatePaise: number;
  peakMultiplier: number;
  peakStartHour: number;
  peakEndHour: number;
  amenities: unknown;
  rules: unknown;
  images: unknown;
}

interface SlotItem {
  time: string;
  endTime: string;
  available: boolean;
  remainingSeats: number;
  reason?: string;
}

export function RoomDetailClient({ space }: { space: SpaceDetail }) {
  const router = useRouter();
  const images =
    Array.isArray(space.images) && space.images.length > 0
      ? (space.images as string[])
      : ["/images/uploaded-workspace-2.png"];
  const amenities = Array.isArray(space.amenities)
    ? (space.amenities as string[])
    : [];
  const rules = Array.isArray(space.rules) ? (space.rules as string[]) : [];

  const [lightbox, setLightbox] = useState<string | null>(null);
  const [date, setDate] = useState(getIstTodayString());
  const [seats, setSeats] = useState(1);
  const [durationType, setDurationType] = useState<
    "HOURLY" | "HALF_DAY" | "FULL_DAY"
  >("HOURLY");
  const [hoursCount, setHoursCount] = useState(2);
  const [selectedStart, setSelectedStart] = useState("10:00");
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingSlots(true);
    fetch(
      `/api/availability?spaceSlug=${encodeURIComponent(
        space.slug
      )}&date=${date}&seats=${seats}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: SlotItem[] = data.slots || [];
        setSlots(list);
        const firstOpen = list.find((s) => s.available);
        if (firstOpen) {
          setSelectedStart((prev) => {
            const stillOpen = list.find(
              (s) => s.time === prev && s.available
            );
            return stillOpen ? prev : firstOpen.time;
          });
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [space.slug, date, seats]);

  const effectiveHours =
    durationType === "FULL_DAY" ? 12 : durationType === "HALF_DAY" ? 4 : hoursCount;
  const startTime = durationType === "FULL_DAY" ? "09:00" : selectedStart;
  const startMins = timeToMinutes(startTime);
  const endMins = Math.min(21 * 60, startMins + effectiveHours * 60);
  const endTime = minutesToTime(endMins);

  const preview = calculateBookingPrice({
    space,
    startTime,
    endTime,
    durationType,
    seats,
    addons: [],
  });

  const handleProceed = () => {
    const params = new URLSearchParams({
      space: space.slug,
      date,
      startTime,
      endTime,
      durationType,
      seats: String(seats),
    });
    router.push(`/book?${params.toString()}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      {/* Breadcrumb */}
      <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
        <Link href="/" className="hover:text-[#172033]">
          Home
        </Link>
        <span>/</span>
        <Link href="/meeting-rooms" className="hover:text-[#172033]">
          Spaces
        </Link>
        <span>/</span>
        <span className="text-[#172033] font-semibold">{space.name}</span>
      </div>

      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Badge variant="gold">
            <Users className="h-3.5 w-3.5 mr-1" />
            Up to {space.capacity}{" "}
            {space.type === "MEETING_ROOM" ? "People" : "Seats"}
          </Badge>
          <Badge variant="outline">
            <Clock className="h-3.5 w-3.5 mr-1" />
            9:00 AM – 9:00 PM Daily
          </Badge>
        </div>
        <h1 className="font-serif text-3xl sm:text-5xl font-bold text-[#172033]">
          {space.name}
        </h1>
        <p className="text-slate-600 max-w-3xl">{space.tagline}</p>
      </div>

      {/* Gallery with Lightbox */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {images.map((src, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setLightbox(src)}
            className="group relative h-80 sm:h-96 rounded-2xl overflow-hidden border border-[#EADDCF] cursor-pointer"
          >
            <Image
              src={src}
              alt={`${space.name} image ${idx + 1}`}
              fill
              className="object-cover transition-transform duration-500 group-hover:scale-105"
              sizes="(max-width: 768px) 100vw, 50vw"
            />
            <span className="absolute bottom-3 right-3 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-medium text-white inline-flex items-center gap-1">
              <Maximize2 className="h-3.5 w-3.5" /> Zoom
            </span>
          </button>
        ))}
      </div>

      {/* Main Content + Booking Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-8">
          <Card className="p-6 sm:p-8 space-y-4">
            <h2 className="font-serif text-2xl font-bold text-[#172033]">
              About This Space
            </h2>
            <p className="text-slate-600 leading-relaxed">{space.description}</p>
          </Card>

          <Card className="p-6 sm:p-8 space-y-4">
            <h2 className="font-serif text-2xl font-bold text-[#172033]">
              Included Amenities
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {amenities.map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2.5 rounded-xl bg-[#FFF9F2] px-4 py-3 border border-[#EADDCF] text-sm font-medium text-[#172033]"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  {item}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 sm:p-8 space-y-4">
            <h2 className="font-serif text-2xl font-bold text-[#172033]">
              House Rules & Policy
            </h2>
            <ul className="space-y-2.5">
              {rules.map((rule) => (
                <li
                  key={rule}
                  className="flex items-start gap-2.5 text-sm text-slate-600"
                >
                  <ShieldAlert className="h-4 w-4 text-[#E66A3C] shrink-0 mt-0.5" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        {/* Live Availability & Booking Panel */}
        <Card className="lg:col-span-5 p-6 sm:p-7 sticky top-24 border-2 border-[#F6B84A]/50 space-y-5">
          <div className="flex items-center justify-between border-b border-[#EADDCF] pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#E66A3C]">
                Live Availability
              </p>
              <p className="font-serif text-xl font-bold text-[#172033]">
                Reserve Your Slot
              </p>
            </div>
            <Calendar className="h-5 w-5 text-[#E66A3C]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Date
              </label>
              <input
                type="date"
                min={getIstTodayString()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#DECDB7] bg-[#FFF9F2] px-3 text-sm"
              />
            </div>

            {space.type === "COWORKING_HALL" ? (
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Seats
                </label>
                <select
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value))}
                  className="h-10 w-full rounded-lg border border-[#DECDB7] bg-[#FFF9F2] px-3 text-sm"
                >
                  {Array.from({ length: Math.min(8, space.capacity) }, (_, i) => i + 1).map(
                    (n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? "Seat" : "Seats"}
                      </option>
                    )
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  Package
                </label>
                <select
                  value={durationType}
                  onChange={(e) =>
                    setDurationType(
                      e.target.value as "HOURLY" | "HALF_DAY" | "FULL_DAY"
                    )
                  }
                  className="h-10 w-full rounded-lg border border-[#DECDB7] bg-[#FFF9F2] px-3 text-sm"
                >
                  <option value="HOURLY">Hourly</option>
                  <option value="HALF_DAY">Half Day (4 hrs)</option>
                  <option value="FULL_DAY">Full Day (9 AM – 9 PM)</option>
                </select>
              </div>
            )}
          </div>

          {durationType === "HOURLY" && (
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Duration (Hours)
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHoursCount(h)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-semibold cursor-pointer ${
                      hoursCount === h
                        ? "bg-[#172033] text-white border-[#172033]"
                        : "bg-white text-slate-700 border-[#DECDB7]"
                    }`}
                  >
                    {h} hr{h > 1 ? "s" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Slot Grid */}
          {durationType !== "FULL_DAY" && (
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-2">
                Select Start Time (IST)
              </label>
              {loadingSlots ? (
                <p className="text-xs text-slate-500 py-4">
                  Checking live calendar...
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {slots.map((slot) => {
                    const isSelected = selectedStart === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedStart(slot.time)}
                        title={slot.reason || "Available"}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-all ${
                          !slot.available
                            ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through"
                            : isSelected
                            ? "bg-[#F6B84A] text-[#172033] border-[#E66A3C] shadow-xs cursor-pointer"
                            : "bg-white text-[#172033] border-[#DECDB7] hover:border-[#E66A3C] cursor-pointer"
                        }`}
                      >
                        {formatTime12h(slot.time)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl bg-[#FFF9F2] p-4 border border-[#EADDCF] space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Selected Slot</span>
              <span className="font-semibold text-[#172033]">
                {formatTime12h(startTime)} – {formatTime12h(endTime)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#EADDCF] pt-2 text-base font-bold text-[#172033]">
              <span>Total</span>
              <span>{formatInr(preview.totalAmountPaise)}</span>
            </div>
          </div>

          <Button
            type="button"
            variant="gold"
            size="lg"
            className="w-full"
            onClick={handleProceed}
          >
            Continue to Checkout
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      </div>

      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div className="relative h-[78vh] w-full max-w-4xl">
            <Image src={lightbox} alt={space.name} fill className="object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
