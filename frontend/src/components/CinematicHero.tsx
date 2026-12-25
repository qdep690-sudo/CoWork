import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Button } from "./ui/primitives";

gsap.registerPlugin(ScrollTrigger);

interface CinematicHeroProps {
  behindDoor: ReactNode;
}

export function CinematicHero({ behindDoor }: CinematicHeroProps) {
  const pinRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const introRef = useRef<HTMLDivElement | null>(null);
  const entranceRef = useRef<HTMLDivElement | null>(null);
  const doorLeftRef = useRef<HTMLDivElement | null>(null);
  const doorRightRef = useRef<HTMLDivElement | null>(null);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) =>
      setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion || !pinRef.current) return;

    const ctx = gsap.context(() => {
      gsap.set(introRef.current, { autoAlpha: 1, y: 0 });
      gsap.set(entranceRef.current, { autoAlpha: 0, scale: 1 });
      gsap.set([doorLeftRef.current, doorRightRef.current], { xPercent: 0 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: pinRef.current,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * 1.8)}`,
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (progressRef.current) {
              progressRef.current.style.transform = `scaleX(${self.progress})`;
            }
          },
        },
      });

      // Fade intro out, show full glass double doors, then slowly part them to reveal "What are you here to do?"
      tl.to(introRef.current, { autoAlpha: 0, y: -24, duration: 0.5 }, 0.1)
        .to(entranceRef.current, { autoAlpha: 1, duration: 0.45 }, 0.25)
        .to(
          doorLeftRef.current,
          { xPercent: -102, duration: 1.8, ease: "power2.inOut" },
          0.65
        )
        .to(
          doorRightRef.current,
          { xPercent: 102, duration: 1.8, ease: "power2.inOut" },
          0.65
        )
        .to(entranceRef.current, { autoAlpha: 0, duration: 0.25 }, 2.45);
    }, pinRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) {
    return (
      <>
        <section className="relative flex min-h-[75dvh] items-center justify-center overflow-hidden bg-[#10243A] px-4 pt-24 pb-16 text-center text-[#F8F7F2] sm:px-6">
          <div className="mx-auto max-w-3xl space-y-6">
            <img
              src="/images/logo.png"
              alt="CoWork Mysuru logo"
              className="mx-auto h-14 w-14 rounded-full bg-white object-contain p-2 shadow-lg"
            />
            <h1 className="font-serif text-4xl font-semibold leading-tight sm:text-6xl">
              Your Ambition Deserves a{" "}
              <span className="text-[#F6A623]">Better Workspace.</span>
            </h1>
            <p className="mx-auto max-w-2xl text-base text-[#F8F7F2]/85 sm:text-xl">
              From productive workdays to impactful meetings, find the right
              space to focus, collaborate, and move your business forward.
            </p>
            <div className="pt-2">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-[#F6A623] px-9 font-semibold text-[#10243A]"
              >
                <Link to="/book">
                  Book now <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
        {behindDoor}
        <div id="after-hero" />
      </>
    );
  }

  return (
    <>
      <section
        ref={pinRef}
        className="relative h-[100dvh] w-full overflow-hidden bg-[#FFFAF3] text-[#172033]"
      >
        {/* Skip link */}
        <a
          href="#after-hero"
          className="absolute right-4 top-20 z-50 rounded-full border border-[#F6A623]/60 bg-[#10243A]/80 px-4 py-1.5 text-xs font-semibold text-[#F6A623] backdrop-blur-md hover:bg-[#10243A] transition-colors sm:right-8 sm:top-24"
        >
          Skip
        </a>

        {/* Layer 1 (z-10): "What are you here to do?" revealed directly behind the doors */}
        <div className="relative z-10 flex h-full w-full items-start md:items-center justify-center overflow-y-auto md:overflow-hidden bg-[#FFFAF3] pt-16 pb-24 md:py-4">
          {behindDoor}
        </div>

        {/* Layer 2 (z-20): Double Glass Doors sized cleanly for both mobile (320-430px) and desktop */}
        <div
          ref={entranceRef}
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden bg-[#0E1826] pt-16 md:pt-0 will-change-transform"
        >
          <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
            {/* Left door half */}
            <div
              ref={doorLeftRef}
              className="relative h-full w-1/2 overflow-hidden border-r border-[#F6A623]/45 shadow-2xl"
            >
              <img
                src="/hero/entrance.jpg"
                alt="Office entrance left glass door"
                className="h-full w-[200%] max-w-none object-cover object-[28%_center] sm:object-left"
              />
            </div>
            {/* Right door half */}
            <div
              ref={doorRightRef}
              className="relative h-full w-1/2 overflow-hidden border-l border-[#F6A623]/45 shadow-2xl"
            >
              <img
                src="/hero/entrance.jpg"
                alt="Office entrance right glass door"
                className="h-full w-[200%] max-w-none -translate-x-1/2 object-cover object-[72%_center] sm:object-right"
              />
            </div>
          </div>
        </div>

        {/* Layer 3 (z-30): Deep Navy Introduction */}
        <div
          ref={introRef}
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#10243A] px-4 pt-20 pb-20 text-center text-[#F8F7F2] sm:px-6"
        >
          <div className="mx-auto max-w-3xl space-y-5 sm:space-y-6">
            <img
              src="/images/logo.png"
              alt="CoWork Mysuru logo"
              className="mx-auto h-12 w-12 sm:h-14 sm:w-14 rounded-full bg-white object-contain p-2 shadow-lg"
            />
            <h1 className="font-serif text-3xl font-semibold leading-[1.08] tracking-[-0.02em] text-[#F8F7F2] sm:text-6xl lg:text-[4.25rem]">
              Your Ambition Deserves a{" "}
              <span className="text-[#F6A623]">Better Workspace.</span>
            </h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[#F8F7F2]/85 sm:text-xl">
              From productive workdays to impactful meetings, find the right
              space to focus, collaborate, and move your business forward.
            </p>
            <div className="pt-2">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-[#F6A623] px-9 text-base font-semibold text-[#10243A] shadow-lg hover:bg-[#e5981b]"
              >
                <Link to="/book">
                  Book now <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
            <div
              aria-hidden="true"
              className="flex flex-col items-center gap-1 pt-4 sm:pt-6 text-[11px] uppercase tracking-[0.22em] text-[#F6A623]"
            >
              <span>Scroll to enter</span>
              <ArrowDown className="h-4 w-4 animate-bounce" />
            </div>
          </div>
        </div>

        {/* Bottom Gold Progress Line */}
        <div className="absolute inset-x-0 bottom-0 z-40 h-1.5 bg-[#10243A]/15">
          <div
            ref={progressRef}
            className="h-full w-full origin-left scale-x-0 bg-[#F6A623]"
          />
        </div>
      </section>
      <div id="after-hero" />
    </>
  );
}
