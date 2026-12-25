import { HomeClient } from "@/components/HomeClient";
import { getPublicHomeData } from "@/lib/public-data";
import { getIstTodayString } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [data, initialDate] = await Promise.all([
    getPublicHomeData(),
    Promise.resolve(getIstTodayString()),
  ]);

  return (
    <HomeClient
      initialDate={initialDate}
      spaces={data.spaces}
      gallery={data.gallery}
    />
  );
}
