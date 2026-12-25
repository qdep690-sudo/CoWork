import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Providers } from "@/components/Providers";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { FloatingActions } from "@/components/FloatingActions";
import { HomePage } from "@/pages/HomePage";
import { prefetchSpaces } from "@/lib/spaces-cache";

const MeetingRoomsPage = lazy(() =>
  import("@/pages/MeetingRoomsPage").then((m) => ({
    default: m.MeetingRoomsPage,
  }))
);
const RoomDetailPage = lazy(() =>
  import("@/pages/RoomDetailPage").then((m) => ({ default: m.RoomDetailPage }))
);
const PlansPage = lazy(() =>
  import("@/pages/PlansPage").then((m) => ({ default: m.PlansPage }))
);
const BookPage = lazy(() =>
  import("@/pages/BookPage").then((m) => ({ default: m.BookPage }))
);
const BookingConfirmationPage = lazy(() =>
  import("@/pages/BookingConfirmationPage").then((m) => ({
    default: m.BookingConfirmationPage,
  }))
);
const AboutPage = lazy(() =>
  import("@/pages/AboutPage").then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import("@/pages/ContactPage").then((m) => ({ default: m.ContactPage }))
);
const GalleryPage = lazy(() =>
  import("@/pages/GalleryPage").then((m) => ({ default: m.GalleryPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import("@/pages/PrivacyPolicyPage").then((m) => ({
    default: m.PrivacyPolicyPage,
  }))
);
const TermsPage = lazy(() =>
  import("@/pages/TermsPage").then((m) => ({ default: m.TermsPage }))
);
const RefundPolicyPage = lazy(() =>
  import("@/pages/RefundPolicyPage").then((m) => ({
    default: m.RefundPolicyPage,
  }))
);
const AdminLoginPage = lazy(() =>
  import("@/pages/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage }))
);
const AdminPage = lazy(() =>
  import("@/pages/AdminPage").then((m) => ({ default: m.AdminPage }))
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-20 text-center text-sm text-slate-500">
      Loading...
    </div>
  );
}

export default function App() {
  useEffect(() => {
    const id = window.setTimeout(() => prefetchSpaces(), 200);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <BrowserRouter>
      <Providers>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <main className="flex-1 pb-20 md:pb-0">
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/meeting-rooms" element={<MeetingRoomsPage />} />
                <Route path="/rooms/:slug" element={<RoomDetailPage />} />
                <Route path="/plans" element={<PlansPage />} />
                <Route path="/book" element={<BookPage />} />
                <Route
                  path="/booking/confirmation/:code"
                  element={<BookingConfirmationPage />}
                />
                <Route
                  path="/account"
                  element={<Navigate to="/book" replace />}
                />
                <Route
                  path="/book-tour"
                  element={<Navigate to="/book" replace />}
                />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route
                  path="/privacy-policy"
                  element={<PrivacyPolicyPage />}
                />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/refund-policy" element={<RefundPolicyPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
          <FloatingActions />
        </div>
      </Providers>
    </BrowserRouter>
  );
}
