"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, MapPin, MessageCircle, Phone, Send } from "lucide-react";
import { Badge, Button, Card, Input, Label, Textarea } from "@/components/ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";
import { GoogleMapEmbed } from "@/components/GoogleMapEmbed";

export default function ContactPage() {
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
      const res = await fetch("/api/contact", {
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
                  href={`tel:${BUSINESS_INFO.phoneRaw}`}
                  className="text-sm text-[#172033] hover:underline"
                >
                  {BUSINESS_INFO.phoneDisplay}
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

            <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-500">
              <a
                href={BUSINESS_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle className="h-4 w-4" />
                Chat on WhatsApp ({BUSINESS_INFO.phoneDisplay})
              </a>
            </Button>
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
                  <Label>Phone / WhatsApp *</Label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                    placeholder="+91 98455 40209"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Email *</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="you@company.com"
                  />
                </div>
                <div>
                  <Label>Subject *</Label>
                  <Input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    required
                    placeholder="Corporate booking / Team pass"
                  />
                </div>
              </div>
              <div>
                <Label>Message *</Label>
                <Textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  rows={5}
                  placeholder="Tell us how we can help..."
                />
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button
                type="submit"
                variant="gold"
                size="lg"
                disabled={submitting}
              >
                <Send className="h-4 w-4" />
                {submitting ? "Sending..." : "Send Message"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
