import { apiFetch } from "./api";
import type { BookingSpaceDTO } from "@/components/BookingWizardClient";

let cachedSpaces: BookingSpaceDTO[] | null = null;
let inflightPromise: Promise<BookingSpaceDTO[]> | null = null;

export function getCachedSpaces(): BookingSpaceDTO[] | null {
  return cachedSpaces;
}

export function fetchSpacesCached(): Promise<BookingSpaceDTO[]> {
  if (cachedSpaces) return Promise.resolve(cachedSpaces);
  if (inflightPromise) return inflightPromise;

  inflightPromise = apiFetch("/api/spaces")
    .then(async (res) => {
      if (!res.ok) throw new Error("Unable to load spaces from the server.");
      const data = await res.json();
      const list: BookingSpaceDTO[] = Array.isArray(data.spaces)
        ? data.spaces
        : [];
      cachedSpaces = list;
      return list;
    })
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function prefetchSpaces(): void {
  if (cachedSpaces || inflightPromise) return;
  void fetchSpacesCached().catch(() => {
    // Non-blocking prefetch; errors are handled when visiting /book
  });
}
