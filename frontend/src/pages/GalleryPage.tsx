import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { DEFAULT_GALLERY, type GalleryItem } from "@/lib/constants";
import { apiFetch } from "@/lib/api";

export function GalleryPage() {
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);

  useEffect(() => {
    let active = true;
    apiFetch("/api/public/policies")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.gallery) && data.gallery.length > 0) {
          const mapped: GalleryItem[] = data.gallery.map((item: GalleryItem) => ({
            ...item,
            src: item.src.includes("uploaded-workspace-1")
              ? "/images/coworking-space.jpg"
              : item.src.includes("uploaded-workspace-2")
              ? "/images/meeting-room.jpg"
              : item.src,
          }));
          if (!mapped.some((item) => item.src === "/images/coworking-space.jpg")) {
            mapped.unshift({
              src: "/images/coworking-space.jpg",
              title: "Coworking Space",
              category: "Saraswathipuram",
              alt: "CoWorkMysore coworking space with marble work counter, ergonomic chairs, and wall posters",
            });
          }
          const seen = new Set<string>();
          setGallery(
            mapped.filter((item) => {
              if (seen.has(item.src)) return false;
              seen.add(item.src);
              return true;
            })
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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
        <Button asChild variant="gold">
          <Link to="/book">Book now</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {gallery.map((item, idx) => (
          <Card key={idx} className="overflow-hidden">
            <div className="relative w-full bg-[#172033]">
              <img
                src={item.src}
                alt={item.alt}
                className="w-full h-auto object-contain"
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
                <Link to="/book">Book Space</Link>
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
