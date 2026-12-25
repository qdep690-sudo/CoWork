import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Award, ShieldCheck, Users, Wifi } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";

export const metadata: Metadata = {
  title: "About CoWorkMysore",
  description:
    "Learn about CoWorkMysore — a boutique coworking space and meeting room on 1st Main Road, Saraswathipuram, Mysuru.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div className="space-y-5">
          <Badge variant="gold">Built Exclusively for Mysuru</Badge>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold text-[#172033]">
            A Calm, Professional Meeting Space in Mysuru
          </h1>
          <p className="text-slate-600 leading-relaxed">
            CoWorkMysore was created with a single purpose: giving Mysuru’s
            founders, consultants, remote engineers, and creators a quiet,
            well-lit office on 1st Main Road without long-term commercial lease
            headaches.
          </p>
          <p className="text-slate-600 leading-relaxed">
            Operating from our single curated floor at Suma Arcade (opposite
            Devi Hanumanthu), we focus on quality over crowding — ergonomic
            headrest chairs, a 5–7 seater executive meeting room, and a
            14+ seat coworking hall with straightforward online booking.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild variant="gold">
              <Link href="/book">Book the Meeting Room</Link>
            </Button>
          </div>
        </div>

        <div className="relative h-96 rounded-2xl overflow-hidden border border-[#EADDCF] shadow-lg">
          <Image
            src="/images/uploaded-workspace-1.png"
            alt="CoWorkMysore interior in Saraswathipuram"
            fill
            className="object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          {
            icon: Wifi,
            title: "Meeting Room Essentials",
            desc: "Fiber Wi-Fi, a projector screen, whiteboard, and ergonomic seating.",
          },
          {
            icon: Users,
            title: "Saraswathipuram Location",
            desc: "A convenient office location for focused work and meetings.",
          },
          {
            icon: ShieldCheck,
            title: "Straightforward Pricing",
            desc: "See the full amount before booking and access payment receipts online.",
          },
          {
            icon: Award,
            title: "Open 7 Days",
            desc: `Available ${BUSINESS_INFO.hoursDisplay} for weekend sprints and weekday client pitches.`,
          },
        ].map((item) => (
          <Card key={item.title} className="p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-[#172033] text-[#F6B84A] flex items-center justify-center">
              <item.icon className="h-5 w-5" />
            </div>
            <h2 className="font-serif text-xl font-bold text-[#172033]">
              {item.title}
            </h2>
            <p className="text-sm text-slate-600">{item.desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
