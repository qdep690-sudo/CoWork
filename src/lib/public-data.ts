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

export async function getPublicHomeData() {
  try {
    const [spaces, plans, settings] = await Promise.all([
      prisma.space.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.plan.findMany({
        where: { isActive: true, slug: "coworking-monthly" },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.siteSetting.findMany(),
    ]);

    const settingsMap = Object.fromEntries(
      settings.map((s) => [s.key, s.value])
    );

    return {
      spaces,
      plans,
      hero:
        (settingsMap.hero_content as unknown as HeroContent) ||
        DEFAULT_HERO_CONTENT,
      faqs: (settingsMap.faqs as unknown as FaqItem[]) || DEFAULT_FAQS,
      gallery:
        (settingsMap.gallery as unknown as GalleryItem[]) || DEFAULT_GALLERY,
      cancellationPolicy:
        (settingsMap.cancellation_policy as unknown as CancellationPolicy) ||
        DEFAULT_CANCELLATION_POLICY,
    };
  } catch {
    return {
      spaces: [],
      plans: [],
      hero: DEFAULT_HERO_CONTENT,
      faqs: DEFAULT_FAQS,
      gallery: DEFAULT_GALLERY,
      cancellationPolicy: DEFAULT_CANCELLATION_POLICY,
    };
  }
}
