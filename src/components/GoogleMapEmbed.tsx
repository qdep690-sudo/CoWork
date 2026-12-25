import React from "react";
import { MapPin, Navigation } from "lucide-react";
import { BUSINESS_INFO } from "@/lib/constants";
import { Button } from "./ui/primitives";

export function GoogleMapEmbed({ heightClass = "h-80" }: { heightClass?: string }) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const query = encodeURIComponent(
    "Suma Arcade, 1st Main Road, Saraswathipuram, Mysuru, Karnataka 570009"
  );

  const src = apiKey
    ? `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${query}&zoom=16`
    : `https://maps.google.com/maps?q=${query}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${query}`;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#EADDCF] bg-white shadow-sm">
      <div className={`w-full ${heightClass} bg-[#EFE9DD] relative`}>
        <iframe
          title="CoWorkMysore Location Map - Saraswathipuram, Mysuru"
          src={src}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#FFF9F2] border-t border-[#EADDCF]">
        <div className="flex items-start gap-2.5 text-sm text-[#172033]">
          <MapPin className="h-4 w-4 text-[#E66A3C] shrink-0 mt-0.5" />
          <span>{BUSINESS_INFO.address}</span>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <a href={directionsUrl} target="_blank" rel="noopener noreferrer">
            <Navigation className="h-3.5 w-3.5 text-[#E66A3C]" />
            Get Directions
          </a>
        </Button>
      </div>
    </div>
  );
}
