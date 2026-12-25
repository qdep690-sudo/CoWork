import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { MeetingRoomsClient } from "@/components/MeetingRoomsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Executive Meeting Room in Mysuru",
  description:
    "Rent a 5–7 seater executive meeting room in Mysuru for ₹200 per hour.",
};

export default async function MeetingRoomsPage() {
  const spaces = await prisma.space
    .findMany({
      where: { isActive: true, type: "MEETING_ROOM" },
      orderBy: { sortOrder: "asc" },
    })
    .catch(() => []);

  return <MeetingRoomsClient spaces={spaces} />;
}
