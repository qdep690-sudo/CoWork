import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "./ui/primitives";

interface SceneDef {
  id: string;
  time: string;
  word: string;
  caption: string;
  side: "left" | "right";
}

const SCENES: ReadonlyArray<SceneDef> = [
  {
    id: "arrive",
    time: "9:00 AM",
    word: "ARRIVE",
    caption: "Walks in through the door, ready for the day.",
    side: "left",
  },
  {
    id: "settle",
    time: "10:00 AM",
    word: "SETTLE",
    caption: "Sits at a hot desk and opens a laptop.",
    side: "right",
  },
  {
    id: "focus",
    time: "12:00 PM",
    word: "FOCUS",
    caption: "Deep work flows as the desk lamp glows.",
    side: "left",
  },
  {
    id: "sip",
    time: "3:00 PM",
    word: "SIP",
    caption: "Pauses for a warm coffee break.",
    side: "right",
  },
  {
    id: "meet",
    time: "5:00 PM",
    word: "MEET",
    caption: "Joins the team in the 7-seat meeting room.",
    side: "left",
  },
  {
    id: "shine",
    time: "9:00 PM",
    word: "SHINE",
    caption: "Walks out smiling, progress made.",
    side: "right",
  },
];

const TICKER_ITEMS = [
  "Hot desk",
  "Meeting room",
  "Virtual office",
  "GST",
  "Mysuru",
];

function CharacterSceneSvg({ sceneIndex }: { sceneIndex: number }) {
  // Consistent character geometry across all 6 scenes
  const isSitting = sceneIndex === 1 || sceneIndex === 2 || sceneIndex === 3 || sceneIndex === 4;
  const charX =
    sceneIndex === 0 ? 115 : sceneIndex === 5 ? 290 : sceneIndex === 4 ? 195 : 200;
  const charY = isSitting ? 198 : 178;
  const isNight = sceneIndex === 5;
  const isSunset = sceneIndex === 3 || sceneIndex === 4;

  const skyFill = isNight
    ? "#0E1525"
    : isSunset
    ? "#4C2E4F"
    : sceneIndex === 2
    ? "#2A4B6E"
    : "#3F6F99";

  return (
    <svg
      viewBox="0 0 400 320"
      className="h-full w-full max-w-[440px] select-none"
      role="img"
      aria-label={`${SCENES[sceneIndex].time} ${SCENES[sceneIndex].word} - ${SCENES[sceneIndex].caption}`}
    >
      {/* Window Frame in Background */}
      <rect
        x="48"
        y="24"
        width="304"
        height="182"
        rx="18"
        fill={skyFill}
        stroke="#F6B84B"
        strokeOpacity="0.45"
        strokeWidth="3"
      />
      <clipPath id="day-window-clip">
        <rect x="50" y="26" width="300" height="178" rx="16" />
      </clipPath>

      <g clipPath="url(#day-window-clip)">
        {/* Morning Sun */}
        {sceneIndex <= 2 && (
          <circle
            cx={sceneIndex === 0 ? 110 : sceneIndex === 1 ? 190 : 250}
            cy={sceneIndex === 0 ? 92 : sceneIndex === 1 ? 68 : 58}
            r="22"
            fill="#F6B84B"
            opacity="0.9"
          />
        )}

        {/* Sunset glow over Chamundi Hills (3 PM & 5 PM) */}
        {isSunset && (
          <>
            <circle cx="290" cy="128" r="34" fill="#F6B84B" opacity="0.7" />
            <circle cx="290" cy="128" r="20" fill="#FFD980" opacity="0.95" />
          </>
        )}

        {/* Chamundi Hills silhouette */}
        <path
          d="M 48 190 Q 125 130 205 162 Q 285 110 352 170 L 352 210 L 48 210 Z"
          fill={isNight ? "#121B2E" : isSunset ? "#2E1C36" : "#1D324A"}
        />

        {/* Lit Mysore Palace silhouette at night (9 PM) */}
        {isNight && (
          <g>
            <rect x="132" y="148" width="136" height="46" fill="#1E2942" />
            <rect x="176" y="122" width="48" height="28" fill="#1E2942" />
            <path d="M 184 122 Q 200 94 216 122 Z" fill="#F6B84B" opacity="0.85" />
            {[146, 162, 178, 194, 210, 226, 242, 258].map((lx) => (
              <circle key={lx} cx={lx} cy="156" r="2" fill="#F6B84B" />
            ))}
            {[146, 162, 178, 194, 210, 226, 242, 258].map((lx) => (
              <circle key={`b-${lx}`} cx={lx} cy="176" r="2" fill="#F6B84B" />
            ))}
            <circle cx="200" cy="94" r="2.5" fill="#FFE082" />
            <circle cx="92" cy="54" r="2" fill="#FFE082" />
            <circle cx="310" cy="64" r="1.8" fill="#FFE082" />
            <circle cx="268" cy="48" r="1.5" fill="#FFFAF3" />
          </g>
        )}

        {/* Window mullions */}
        <line x1="200" y1="24" x2="200" y2="206" stroke="#172033" strokeWidth="4" />
        <line x1="48" y1="120" x2="352" y2="120" stroke="#172033" strokeWidth="3" />
      </g>

      {/* Floor */}
      <rect x="20" y="268" width="360" height="8" rx="4" fill="#F6B84B" opacity="0.28" />

      {/* Doorway for Arrive (9 AM) & Shine (9 PM) */}
      {(sceneIndex === 0 || sceneIndex === 5) && (
        <rect
          x={sceneIndex === 0 ? 58 : 302}
          y="150"
          width="46"
          height="118"
          rx="6"
          fill="#22304B"
          stroke="#F6B84B"
          strokeOpacity="0.6"
          strokeWidth="2.5"
        />
      )}

      {/* Hot Desk & Laptop (10 AM, 12 PM, 3 PM) */}
      {(sceneIndex === 1 || sceneIndex === 2 || sceneIndex === 3) && (
        <g>
          <rect x="130" y="220" width="145" height="9" rx="3" fill="#FFFAF3" opacity="0.92" />
          <line x1="145" y1="229" x2="145" y2="268" stroke="#F6B84B" strokeWidth="4" />
          <line x1="260" y1="229" x2="260" y2="268" stroke="#F6B84B" strokeWidth="4" />
          {/* Laptop */}
          <path d="M 192 220 L 222 220 L 228 198 L 198 198 Z" fill="#172033" stroke="#F6B84B" strokeWidth="2" />
          {/* Glowing desk lamp at 12 PM Focus */}
          <line x1="252" y1="220" x2="252" y2="188" stroke="#F6B84B" strokeWidth="3" />
          <path d="M 240 190 L 264 190 L 258 178 L 246 178 Z" fill="#F6B84B" />
          {sceneIndex === 2 && (
            <polygon points="240,190 264,190 290,220 214,220" fill="#F6B84B" opacity="0.22" />
          )}
        </g>
      )}

      {/* Coffee cup at 3 PM Sip */}
      {sceneIndex === 3 && (
        <g transform="translate(226, 198)">
          <rect x="0" y="6" width="16" height="16" rx="3" fill="#FFFAF3" />
          <path d="M 16 10 Q 22 10 22 14 Q 22 18 16 18" fill="none" stroke="#FFFAF3" strokeWidth="2.5" />
          <path d="M 5 2 Q 7 -4 5 -8" fill="none" stroke="#F6B84B" strokeWidth="1.5" opacity="0.8" />
          <path d="M 11 2 Q 13 -4 11 -8" fill="none" stroke="#F6B84B" strokeWidth="1.5" opacity="0.8" />
        </g>
      )}

      {/* 7-seat meeting room table & teammates at 5 PM Meet */}
      {sceneIndex === 4 && (
        <g>
          <rect x="92" y="218" width="216" height="11" rx="4" fill="#F6B84B" opacity="0.85" />
          <line x1="115" y1="229" x2="115" y2="268" stroke="#FFFAF3" strokeOpacity="0.6" strokeWidth="4" />
          <line x1="285" y1="229" x2="285" y2="268" stroke="#FFFAF3" strokeOpacity="0.6" strokeWidth="4" />
          {/* Teammates left & right */}
          {[126, 274].map((tx) => (
            <g key={tx}>
              <circle cx={tx} cy="178" r="14" fill="#FFFAF3" opacity="0.72" />
              <rect x={tx - 15} y="194" width="30" height="24" rx="10" fill="#2B3D5E" />
            </g>
          ))}
        </g>
      )}

      {/* Consistent Main Illustrated Character */}
      <g
        style={{
          transform: `translate(${charX}px, ${charY}px)`,
          transition: "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Legs */}
        {!isSitting && (
          <>
            <line x1="-8" y1="44" x2={sceneIndex === 0 ? -18 : -10} y2="90" stroke="#FFFAF3" strokeWidth="9" strokeLinecap="round" />
            <line x1="8" y1="44" x2={sceneIndex === 5 ? 18 : 12} y2="90" stroke="#FFFAF3" strokeWidth="9" strokeLinecap="round" />
          </>
        )}
        {/* Torso */}
        <rect x="-18" y="4" width="36" height="44" rx="14" fill="#F6B84B" />
        {/* Head */}
        <circle cx="0" cy="-16" r="18" fill="#FFFAF3" />
        {/* Hair */}
        <path d="M -18 -18 Q 0 -38 18 -18 Q 8 -26 -18 -18 Z" fill="#172033" />
        {/* Smile */}
        <path
          d={sceneIndex === 5 ? "M -7 -11 Q 0 -4 7 -11" : "M -5 -11 Q 0 -7 5 -11"}
          fill="none"
          stroke="#172033"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Eyes */}
        <circle cx="-6" cy="-17" r="1.8" fill="#172033" />
        <circle cx="6" cy="-17" r="1.8" fill="#172033" />
      </g>
    </svg>
  );
}

export function DayAtCoworkSection() {
  const shouldReduceMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    const idx = Math.min(
      SCENES.length - 1,
      Math.max(0, Math.floor(latest * SCENES.length))
    );
    setActiveIndex(idx);
  });

  const progressWidth = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);
  const hourRotation = useTransform(scrollYProgress, [0, 1], [270, 630]); // 9 AM -> 9 PM

  const activeScene = SCENES[activeIndex];

  if (shouldReduceMotion) {
    return (
      <section
        id="day-at-cowork"
        className="bg-[#172033] py-16 text-[#FFFAF3]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-serif text-3xl font-semibold text-[#FFFAF3] sm:text-5xl">
              A day at CoWork
            </h2>
            <a
              href="#after-day-story"
              className="text-xs font-semibold uppercase tracking-wider text-[#F6B84B] underline underline-offset-4"
            >
              Skip
            </a>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SCENES.map((scene, idx) => (
              <div
                key={scene.id}
                className="rounded-3xl border border-white/10 bg-white/5 p-5 space-y-3"
              >
                <div className="h-44 flex items-center justify-center">
                  <CharacterSceneSvg sceneIndex={idx} />
                </div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#F6B84B]">
                  {scene.time}
                </p>
                <p className="font-serif text-2xl font-bold text-white">
                  {scene.word}
                </p>
                <p className="text-sm text-slate-300">{scene.caption}</p>
              </div>
            ))}
          </div>

          <div className="text-center space-y-4 pt-4">
            <h3 className="font-serif text-3xl font-semibold text-white">
              Your day starts here.
            </h3>
            <Button
              asChild
              variant="gold"
              size="lg"
              className="rounded-full bg-[#F6B84B] px-9 text-[#172033]"
            >
              <Link to="/book">
                Book now <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
        <div
          id="after-day-story"
          className="mt-12 overflow-hidden border-y border-[#F6B84B]/30 bg-[#121929] py-3"
        >
          <p className="text-center text-sm font-semibold tracking-wider text-[#F6B84B]">
            {TICKER_ITEMS.join(" • ")}
          </p>
        </div>
      </section>
    );
  }

  return (
    <div id="day-at-cowork" className="relative bg-[#172033] text-[#FFFAF3]">
      {/* Scroll container that pins the stage while scrolling */}
      <div ref={containerRef} className="relative h-[420vh]">
        <div className="sticky top-0 flex h-screen flex-col justify-between overflow-hidden px-4 py-6 sm:px-8 sm:py-8">
          {/* Top bar: section label, small animated clock, Skip link */}
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {/* Small Clock */}
              <svg
                width="36"
                height="36"
                viewBox="0 0 40 40"
                className="shrink-0"
                aria-hidden="true"
              >
                <circle
                  cx="20"
                  cy="20"
                  r="17"
                  fill="#121929"
                  stroke="#F6B84B"
                  strokeWidth="2"
                />
                <motion.line
                  x1="20"
                  y1="20"
                  x2="20"
                  y2="9"
                  stroke="#F6B84B"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  style={{ originX: "20px", originY: "20px", rotate: hourRotation }}
                />
                <circle cx="20" cy="20" r="2.2" fill="#FFFAF3" />
              </svg>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#F6B84B]">
                  A day at CoWork
                </p>
                <p className="text-xs font-medium text-slate-300">
                  {activeScene.time}
                </p>
              </div>
            </div>

            <a
              href="#after-day-story"
              className="rounded-full border border-[#F6B84B]/50 px-4 py-1.5 text-xs font-semibold text-[#F6B84B] hover:bg-[#F6B84B]/10 transition-colors"
            >
              Skip
            </a>
          </div>

          {/* Main Stage: Alternating Huge Word + SVG Scene */}
          <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-6 py-4 md:grid-cols-12">
            <div
              className={`space-y-3 text-center md:col-span-5 ${
                activeScene.side === "left"
                  ? "md:order-1 md:text-left"
                  : "md:order-2 md:text-right"
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScene.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.28 }}
                  className="space-y-2"
                >
                  <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#F6B84B]">
                    {activeScene.time}
                  </p>
                  <h2 className="font-serif text-5xl font-bold tracking-tight text-white sm:text-7xl lg:text-8xl">
                    {activeScene.word}
                  </h2>
                  <p className="mx-auto max-w-sm text-base text-slate-200 md:mx-0">
                    {activeScene.caption}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            <div
              className={`flex items-center justify-center md:col-span-7 ${
                activeScene.side === "left" ? "md:order-2" : "md:order-1"
              }`}
            >
              <div className="w-full max-w-[440px] h-[250px] sm:h-[320px] flex items-center justify-center">
                <CharacterSceneSvg sceneIndex={activeIndex} />
              </div>
            </div>
          </div>

          {/* Bottom Gold Scroll Progress Line & Final CTA on Last Scene */}
          <div className="mx-auto w-full max-w-6xl space-y-4">
            {activeIndex === SCENES.length - 1 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-wrap items-center justify-center gap-4 text-center"
              >
                <span className="font-serif text-2xl font-semibold text-white">
                  Your day starts here.
                </span>
                <Button
                  asChild
                  variant="gold"
                  size="sm"
                  className="rounded-full bg-[#F6B84B] px-6 text-[#172033] hover:bg-[#e5a83c]"
                >
                  <Link to="/book">
                    Book now <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </motion.div>
            )}

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <motion.div
                className="h-full bg-[#F6B84B]"
                style={{ width: progressWidth }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* End anchor + Moving Ticker */}
      <div
        id="after-day-story"
        className="overflow-hidden border-y border-[#F6B84B]/30 bg-[#121929] py-3.5"
      >
        <div className="flex w-max animate-[marquee_20s_linear_infinite] gap-8 whitespace-nowrap text-sm font-semibold tracking-wider text-[#F6B84B]">
          {[...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS, ...TICKER_ITEMS].map(
            (item, idx) => (
              <span key={`${item}-${idx}`} className="inline-flex items-center gap-8">
                <span>{item}</span>
                <span aria-hidden="true">•</span>
              </span>
            )
          )}
        </div>
      </div>
    </div>
  );
}
