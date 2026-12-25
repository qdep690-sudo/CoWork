import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getGallery } from "@/lib/settings";
import { Badge, Button, Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Photo Gallery — Executive Meeting Room",
  description:
    "Explore photos of CoWorkMysore's executive meeting room in Mysuru.",
};

export default async function GalleryPage() {
  const gallery = await getGallery();

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <Badge variant="gold">2nd Floor, Suma Arcade</Badge>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold text-[#172033]">
            Space Gallery
          </h1>
          <p className="text-slate-600">
            Natural warmth, ergonomic seating, glass-partitioned privacy, and
            ambient lighting.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {gallery.map((item, idx) => (
          <Card key={idx} className="overflow-hidden">
            <div className="relative h-96 w-full bg-[#172033]">
              <Image
                src={item.src}
                alt={item.alt}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
            </div>
            <div className="p-5 flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#172033]">
                  {item.title}
                </h2>
                <p className="text-xs text-slate-500">{item.category}</p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/book">Book Space</Link>
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
