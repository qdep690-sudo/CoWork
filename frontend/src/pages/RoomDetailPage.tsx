import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  RoomDetailClient,
  type SpaceDetail,
} from "@/components/RoomDetailClient";
import { apiFetch } from "@/lib/api";
import { Button } from "@/components/ui/primitives";

export function RoomDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [space, setSpace] = useState<SpaceDetail | null>(null);
  const [loadedSlug, setLoadedSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    apiFetch(`/api/public/spaces/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        setSpace(data?.space || null);
        setLoadedSlug(slug);
      })
      .catch(() => {
        if (active) setLoadedSlug(slug);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loadedSlug !== slug) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-slate-500">
        Loading space details...
      </div>
    );
  }

  if (!space) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl font-bold text-[#172033]">
          Space Not Found
        </h1>
        <Button asChild variant="gold">
          <Link to="/meeting-rooms">Back to Spaces</Link>
        </Button>
      </div>
    );
  }

  return <RoomDetailClient space={space} />;
}
