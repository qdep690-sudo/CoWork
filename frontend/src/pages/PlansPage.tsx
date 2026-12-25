import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlansClient, type PlanItem } from "@/components/PlansClient";
import { apiFetch } from "@/lib/api";

export function PlansPage() {
  const [searchParams] = useSearchParams();
  const selected = searchParams.get("selected") || undefined;
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch("/api/spaces")
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setPlans(data.plans || []);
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
        Loading coworking plans...
      </div>
    );
  }

  return <PlansClient plans={plans} initialSelectedSlug={selected} />;
}
