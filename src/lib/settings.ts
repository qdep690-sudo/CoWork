import { prisma } from "./prisma";
import {
  DEFAULT_CANCELLATION_POLICY,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
  DEFAULT_HERO_CONTENT,
  type CancellationPolicy,
  type FaqItem,
  type GalleryItem,
  type HeroContent,
} from "./constants";

export async function getSiteSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await prisma.siteSetting.findUnique({ where: { key } });
    if (!row || row.value == null) return fallback;
    return row.value as T;
  } catch {
    return fallback;
  }
}

export async function getHeroContent(): Promise<HeroContent> {
  return getSiteSetting("hero_content", DEFAULT_HERO_CONTENT);
}

export async function getCancellationPolicy(): Promise<CancellationPolicy> {
  return getSiteSetting("cancellation_policy", DEFAULT_CANCELLATION_POLICY);
}

export async function getFaqs(): Promise<FaqItem[]> {
  return getSiteSetting("faqs", DEFAULT_FAQS);
}

export async function getGallery(): Promise<GalleryItem[]> {
  return getSiteSetting("gallery", DEFAULT_GALLERY);
}

export async function getWorkingHours(): Promise<{
  openHour: number;
  closeHour: number;
  days: string;
  holidays: string[];
}> {
  return getSiteSetting("working_hours", {
    openHour: 9,
    closeHour: 21,
    days: "Monday to Sunday",
    holidays: [],
  });
}
