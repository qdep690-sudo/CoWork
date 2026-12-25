import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { PlansClient } from "@/components/PlansClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "14+ Seat Coworking Membership in Mysuru",
  description:
    "Join CoWorkMysore's 14+ seat coworking hall in Mysuru for ₹999 per month.",
};

export default async function PlansPage() {
  const plans = await prisma.plan.findMany({
    where: { isActive: true, slug: "coworking-monthly" },
    orderBy: { sortOrder: "asc" },
  });

  return <PlansClient plans={plans} />;
}
