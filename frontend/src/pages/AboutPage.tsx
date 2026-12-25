import { Link } from "react-router-dom";
import { ArrowRight, Focus, Users, TrendingUp } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";
import { BUSINESS_INFO } from "@/lib/constants";

export function AboutPage() {
  const pillars = [
    {
      icon: Focus,
      title: "Focus",
      desc: "Calm, well-lit seating along our marble coworking counter so you can settle into uninterrupted work.",
    },
    {
      icon: Users,
      title: "Collaborate",
      desc: "A sunlit 7-seater meeting room with a glass partition and projector screen for crisp team sessions and client pitches.",
    },
    {
      icon: TrendingUp,
      title: "Grow",
      desc: "Dependable essentials and steady day-to-day support on 1st Main Road in Saraswathipuram, open 7 days a week.",
    },
  ];

  const photos = [
    {
      src: "/images/coworking-hall.jpg",
      title: "Coworking Hall",
      alt: "CoWorkMysore coworking hall with marble work counter and ergonomic chairs",
    },
    {
      src: "/images/meeting-room.jpg",
      title: "7-Seater Meeting Room",
      alt: "CoWorkMysore 7-seater meeting room with conference table and projector screen",
    },
  ];

  return (
    <div className="bg-[#FFFAF3] text-[#172033]">
      {/* Large office photo banner */}
      <section className="relative flex min-h-[52vh] items-center justify-center overflow-hidden bg-[#172033] px-4 py-24 text-center text-white sm:px-6">
        <img
          src="/images/coworking-hall.jpg"
          alt="CoWorkMysore coworking hall in Saraswathipuram"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#172033]/55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(23,32,51,0.82)_0%,rgba(23,32,51,0.45)_65%,rgba(23,32,51,0.6)_100%)]"
        />

        <div className="relative z-10 mx-auto max-w-3xl space-y-4">
          <h1 className="font-serif text-4xl font-semibold leading-tight text-white sm:text-5xl lg:text-6xl">
            A space made for doing good work
          </h1>
          <p className="mx-auto max-w-xl text-base text-white/90 sm:text-lg">
            Saraswathipuram, Mysuru · Open {BUSINESS_INFO.hoursDisplay}
          </p>
        </div>
      </section>

      {/* Short introduction beside a meeting room photo */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="space-y-5 lg:col-span-6">
            <h2 className="font-serif text-3xl font-semibold text-[#172033] sm:text-4xl">
              Quiet clarity at Suma Arcade
            </h2>
            <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
              Located on the 2nd Floor of Suma Arcade on 1st Main Road (opposite
              Devi Hanumanthu), CoWorkMysore gives individuals and small teams
              in Mysuru a composed, ready-to-use workspace without long-term
              lease friction.
            </p>
            <p className="text-base leading-relaxed text-slate-600">
              Whether you drop in for a morning of focused desk work or reserve
              our glass-partitioned 7-seater meeting room for your team, every
              corner is arranged for comfort and practical day-to-day progress.
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-[#EADDCF] bg-white p-2 shadow-lg">
              <div className="aspect-[4/3] overflow-hidden rounded-2xl">
                <img
                  src="/images/meeting-room.jpg"
                  alt="CoWorkMysore 7-seater meeting room in Saraswathipuram"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three cards: Focus, Collaborate, Grow */}
      <section className="border-y border-[#EADDCF] bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {pillars.map((item) => (
              <Card
                key={item.title}
                className="rounded-3xl border border-[#EADDCF] bg-[#FFFAF3] p-7 space-y-4"
              >
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#172033] text-[#F6B84B]">
                  <item.icon className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <h3 className="font-serif text-2xl font-semibold text-[#172033]">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  {item.desc}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Small photo gallery */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold text-[#172033]">
            Inside the workspace
          </h2>
          <Button
            asChild
            variant="outline"
            className="rounded-full border-[#172033]/25 bg-white text-[#172033]"
          >
            <Link to="/gallery">View gallery</Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {photos.map((photo) => (
            <div
              key={photo.src}
              className="group relative h-72 overflow-hidden rounded-3xl border border-[#EADDCF] bg-[#172033] sm:h-80"
            >
              <img
                src={photo.src}
                alt={photo.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/75 via-transparent to-transparent" />
              <p className="absolute bottom-5 left-5 font-serif text-xl font-semibold text-[#FFFAF3]">
                {photo.title}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Closing Book now banner */}
      <section className="bg-[#172033] py-16 text-center text-[#FFFAF3] sm:py-20">
        <div className="mx-auto max-w-2xl space-y-5 px-4">
          <h2 className="font-serif text-3xl font-semibold text-white sm:text-4xl">
            Ready when you are
          </h2>
          <p className="text-base text-slate-300">
            Reserve a seat or meeting room online at {BUSINESS_INFO.shortAddress}.
          </p>
          <div className="pt-1">
            <Button
              asChild
              variant="gold"
              size="lg"
              className="rounded-full bg-[#F6B84B] px-9 font-semibold text-[#172033] hover:bg-[#e5a83c]"
            >
              <Link to="/book">
                Book now
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
