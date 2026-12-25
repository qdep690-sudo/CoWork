import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { RoomDetailClient } from "@/components/RoomDetailClient";

export const dynamic = "force-dynamic";

export async function generateMetadata(context: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await context.params;
  const space = await prisma.space.findUnique({ where: { slug } }).catch(() => null);
  if (!space) return { title: "Space Not Found" };
  return {
    title: `${space.name} | CoWorkMysore`,
    description: space.description,
  };
}

export default async function RoomDetailPage(context: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await context.params;
  const space = await prisma.space
    .findUnique({ where: { slug, isActive: true } })
    .catch(() => null);

  if (!space) {
    notFound();
  }

  return <RoomDetailClient space={space} />;
}
