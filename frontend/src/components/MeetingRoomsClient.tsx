import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Users,
  Check,
  Clock,
  ArrowRight,
} from "lucide-react";
import { Badge, Button, Card } from "./ui/primitives";
import { formatInr } from "@/lib/utils";
import { useLanguage } from "@/lib/app-context";

export interface SpaceItem {
  id: string;
  slug: string;
  name: string;
  nameKn: string;
  type: "MEETING_ROOM" | "COWORKING_HALL";
  tagline: string;
  taglineKn: string;
  description: string;
  descriptionKn: string;
  capacity: number;
  hourlyRatePaise: number;
  halfDayRatePaise: number;
  fullDayRatePaise: number;
  amenities: unknown;
  images: unknown;
}

export function MeetingRoomsClient({ spaces }: { spaces: SpaceItem[] }) {
  const { locale } = useLanguage();
  const [slideMap, setSlideMap] = useState<Record<string, number>>({});

  const nextSlide = (id: string, len: number) => {
    setSlideMap((prev) => ({ ...prev, [id]: ((prev[id] || 0) + 1) % len }));
  };
  const prevSlide = (id: string, len: number) => {
    setSlideMap((prev) => ({
      ...prev,
      [id]: ((prev[id] || 0) - 1 + len) % len,
    }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="max-w-3xl space-y-3">
        <Badge variant="gold">Saraswathipuram, Mysuru</Badge>
        <h1 className="font-serif text-4xl sm:text-5xl font-bold text-[#172033]">
          Meeting Room &amp; Workspaces
        </h1>
        <p className="text-slate-600 text-base sm:text-lg">
          Book our 7-seater glass-partitioned meeting room or reserve coworking
          seats by the hour, half day, or full day.
        </p>
      </div>

      <div className="space-y-10">
        {spaces.map((space) => {
          const images =
            Array.isArray(space.images) && space.images.length > 0
              ? (space.images as string[])
              : ["/images/meeting-room.jpg", "/images/coworking-hall.jpg"];
          const currentIdx = slideMap[space.id] || 0;
          const amenities = Array.isArray(space.amenities)
            ? (space.amenities as string[])
            : [];

          return (
            <Card key={space.id} className="overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-5 relative min-h-[320px] bg-[#172033]">
                  <img
                    src={images[currentIdx]}
                    alt={`${space.name} view ${currentIdx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() => prevSlide(space.id, images.length)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() => nextSlide(space.id, images.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                        {images.map((_, i) => (
                          <span
                            key={i}
                            className={`h-2 w-2 rounded-full ${
                              i === currentIdx ? "bg-[#F6B84B]" : "bg-white/60"
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="gold">
                        <Users className="h-3.5 w-3.5 mr-1" />
                        Capacity: {space.capacity}{" "}
                        {space.type === "MEETING_ROOM" ? "People" : "Seats"}
                      </Badge>
                      <Badge variant="outline">
                        <Clock className="h-3.5 w-3.5 mr-1" />9 AM – 9 PM Daily
                      </Badge>
                    </div>

                    <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#172033]">
                      {locale === "kn" ? space.nameKn : space.name}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {locale === "kn" ? space.descriptionKn : space.description}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {amenities.slice(0, 6).map((a) => (
                        <div
                          key={a}
                          className="flex items-center gap-2 text-xs font-medium text-slate-700"
                        >
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>{a}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4 pt-4 border-t border-[#EADDCF]">
                    {space.hourlyRatePaise > 0 && (
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-xl bg-[#FFF9F2] p-3 border border-[#EADDCF]">
                          <p className="text-[11px] uppercase text-slate-500 font-semibold">
                            Hourly
                          </p>
                          <p className="text-lg font-bold text-[#172033]">
                            {formatInr(space.hourlyRatePaise)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#FFF9F2] p-3 border border-[#EADDCF]">
                          <p className="text-[11px] uppercase text-slate-500 font-semibold">
                            Half Day (4h)
                          </p>
                          <p className="text-lg font-bold text-[#172033]">
                            {formatInr(space.halfDayRatePaise)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#FFF9F2] p-3 border border-[#EADDCF]">
                          <p className="text-[11px] uppercase text-slate-500 font-semibold">
                            Full Day
                          </p>
                          <p className="text-lg font-bold text-[#E66A3C]">
                            {formatInr(space.fullDayRatePaise)}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-3">
                      <Button asChild variant="gold" size="lg">
                        <Link to={`/rooms/${space.slug}`}>
                          Check Availability
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="lg">
                        <Link
                          to={
                            space.type === "MEETING_ROOM"
                              ? `/book?space=${space.slug}`
                              : "/plans"
                          }
                        >
                          {space.type === "MEETING_ROOM"
                            ? "Direct Book"
                            : "View Coworking Plans"}
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
