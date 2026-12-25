import { useEffect, useState } from "react";
import {
  MeetingRoomsClient,
  type SpaceItem,
} from "@/components/MeetingRoomsClient";
import { apiFetch } from "@/lib/api";

export function MeetingRoomsPage() {
  const [spaces, setSpaces] = useState<SpaceItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch("/api/spaces")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setSpaces(data.spaces || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center text-slate-500">
        Loading spaces...
      </div>
    );
  }

  return <MeetingRoomsClient spaces={spaces} />;
}
