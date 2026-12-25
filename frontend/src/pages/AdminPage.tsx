import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AdminDashboardClient,
  type AdminSession,
} from "@/components/AdminDashboardClient";
import { apiFetch } from "@/lib/api";

export function AdminPage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch("/api/admin/me")
      .then(async (res) => {
        if (!res.ok) {
          navigate("/admin/login", { replace: true });
          return;
        }
        const data = await res.json();
        if (active) setAdmin(data.admin);
      })
      .catch(() => {
        navigate("/admin/login", { replace: true });
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  if (checking || !admin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FFFAF3] text-slate-500">
        Verifying admin session...
      </div>
    );
  }

  return <AdminDashboardClient admin={admin} />;
}
