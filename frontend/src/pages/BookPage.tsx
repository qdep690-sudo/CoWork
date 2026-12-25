import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  BookingWizardClient,
  type BookingSpaceDTO,
} from "@/components/BookingWizardClient";
import { Button } from "@/components/ui/primitives";
import { fetchSpacesCached, getCachedSpaces } from "@/lib/spaces-cache";

export function BookPage() {
  const [searchParams] = useSearchParams();
  const [spaces, setSpaces] = useState<BookingSpaceDTO[]>(
    () => getCachedSpaces() || []
  );
  const [loadError, setLoadError] = useState("");
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetchSpacesCached()
      .then((list) => {
        if (!active) return;
        setLoadError("");
        setSpaces(list);
      })
      .catch((err) => {
        if (!active) return;
        if (!getCachedSpaces()) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Unable to load spaces. Please try again."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [reloadCount]);

  if (loadError && spaces.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <p className="text-slate-700 font-medium">{loadError}</p>
        <Button
          variant="gold"
          onClick={() => {
            setLoadError("");
            setReloadCount((c) => c + 1);
          }}
        >
          Retry loading spaces
        </Button>
      </div>
    );
  }

  return (
    <BookingWizardClient
      spaces={spaces}
      initial={{
        spaceId: searchParams.get("spaceId") || undefined,
        space: searchParams.get("space") || undefined,
        date: searchParams.get("date") || undefined,
        startTime: searchParams.get("startTime") || undefined,
        endTime: searchParams.get("endTime") || undefined,
        durationType: searchParams.get("durationType") || undefined,
        seats: searchParams.get("seats") || undefined,
      }}
    />
  );
}
