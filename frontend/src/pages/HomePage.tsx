import { useEffect, useState } from "react";
import { HomeClient, type SpaceDTO } from "@/components/HomeClient";
import { apiFetch } from "@/lib/api";
import { DEFAULT_GALLERY, type GalleryItem } from "@/lib/constants";
import { getIstTodayString } from "@/lib/time";

export function HomePage() {
  const [initialDate, setInitialDate] = useState(() => getIstTodayString());
  const [spaces, setSpaces] = useState<SpaceDTO[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>(DEFAULT_GALLERY);

  useEffect(() => {
    let active = true;
    apiFetch("/api/public/home")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.initialDate) setInitialDate(data.initialDate);
        if (Array.isArray(data.spaces)) setSpaces(data.spaces);
        if (Array.isArray(data.gallery) && data.gallery.length > 0) {
          setGallery(data.gallery);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <HomeClient initialDate={initialDate} spaces={spaces} gallery={gallery} />
  );
}
