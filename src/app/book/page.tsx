import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { BookingWizardClient } from "@/components/BookingWizardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book the Executive Meeting Room",
  description:
    "Book the executive meeting room in Mysuru for ₹200 per hour.",
};

export default async function BookPage(context: {
  searchParams: Promise<{
    spaceId?: string;
    space?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    durationType?: string;
    seats?: string;
  }>;
}) {
  const sp = await context.searchParams;
  const spaces = await prisma.space
    .findMany({
      where: { isActive: true, type: "MEETING_ROOM" },
      orderBy: { sortOrder: "asc" },
    })
    .catch(() => []);

  if (sp.spaceId && !spaces.some((space) => space.id === sp.spaceId)) {
    notFound();
  }

  return <BookingWizardClient spaces={spaces} initial={sp} />;
}
