import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  Label,
  Textarea,
} from "@/components/ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";
import { GoogleMapEmbed } from "@/components/GoogleMapEmbed";
import { apiFetch } from "@/lib/api";

export function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await apiFetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send message");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="max-w-2xl space-y-3">
        <Badge variant="gold">Get in Touch</Badge>
        <h1 className="font-serif text-4xl sm:text-5xl font-bold text-[#172033]">
          Contact CoWorkMysore
        </h1>
        <p className="text-slate-600">
          Have questions about corporate bookings, monthly team passes, or
          availability? Reach us by form, phone, or WhatsApp.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6 space-y-5">
            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-[#E66A3C] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-semibold text-[#172033]">Address</h2>
                <p className="text-sm text-slate-600 mt-1">
                  {BUSINESS_INFO.address}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="h-5 w-5 text-[#E66A3C] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-semibold text-[#172033]">Phone</h2>
                <a
                  href={BUSINESS_INFO.phoneHref}
                  className="text-sm text-[#172033] hover:underline"
                >
                  {BUSINESS_INFO.phoneShort}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-[#E66A3C] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-semibold text-[#172033]">Working Hours</h2>
                <p className="text-sm text-slate-600">
                  {BUSINESS_INFO.hoursDisplay}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                asChild
                className="flex-1 min-w-[180px] bg-emerald-600 hover:bg-emerald-500"
              >
                <a
                  href={BUSINESS_INFO.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-4 w-4" />
                  Chat on WhatsApp ({BUSINESS_INFO.phoneDisplay})
                </a>
              </Button>
              <Button
                asChild
                variant="gold"
                className="flex-1 min-w-[140px]"
              >
                <Link to="/book">
                  <CalendarCheck className="h-4 w-4" />
                  Book now
                </Link>
              </Button>
            </div>
          </Card>

          <GoogleMapEmbed heightClass="h-72" />
        </div>

        <Card className="lg:col-span-7 p-6 sm:p-8">
          {done ? (
            <div className="py-12 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-[#172033]">
                Message Received!
              </h2>
              <p className="text-sm text-slate-600">
                Thank you for reaching out. Our Mysuru team will get back to you
                shortly.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="font-serif text-2xl font-bold text-[#172033]">
                Send Us a Message
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Name *</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <Label>Phone Number (10 digits) *</Label>
                  <Input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[0-9]{10}"
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    required
                    placeholder="9845540209"
                  />
                </div>
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
                <Button
                  type="submit"
                  variant="gold"
                  size="lg"
                  disabled={submitting}
                >
                  <Send className="h-4 w-4" />
                  {submitting ? "Sending..." : "Submit"}
                </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
