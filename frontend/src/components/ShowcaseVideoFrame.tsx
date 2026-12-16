import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

interface ShowcaseVideoFrameProps {
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  videoSrc: string;
  posterSrc: string;
  specs: Array<{ label: string; value: string }>;
  highlights: string[];
  theme?: "dark" | "stone";
}

export const ShowcaseVideoFrame: React.FC<ShowcaseVideoFrameProps> = ({
  index,
  eyebrow,
  title,
  description,
  videoSrc,
  posterSrc,
  specs,
  highlights,
  theme = "dark",
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [tab, setTab] = useState<"video" | "specs">("video");
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            obs.disconnect();
          }
        }
      },
      { threshold: 0.12 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setIsPlaying(true);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const isStone = theme === "stone";

  return (
    <section
      ref={sectionRef}
      className={`border-b transition-colors ${
        isStone
          ? "border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]"
          : "border-[#232B26] bg-[#0B0E0C] text-[#E7EBDD]"
      }`}
    >
      <div
        className={`mx-auto max-w-[1360px] px-5 py-16 sm:px-10 sm:py-24 ${
          visible ? "reveal-visible" : "reveal-hidden"
        }`}
      >
        {/* Top Metadata Row */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span
              className={`font-mono-tech text-xs tracking-widest ${
                isStone ? "text-[#4D5742]" : "text-[#79845A]"
              }`}
            >
              [ {index} ]
            </span>
            <span
              className={`font-mono-tech text-xs uppercase tracking-[0.18em] ${
                isStone ? "text-[#555B54]" : "text-[#A7B09F]"
              }`}
            >
              {eyebrow}
            </span>
          </div>

          {/* VIDEO | SPECS Toggle (Palantir Gotham style) */}
          <div
            className={`inline-flex border p-0.5 ${
              isStone
                ? "border-[#B8B8AF] bg-[#DFDFD8]"
                : "border-[#2B352E] bg-[#131815]"
            }`}
          >
            <button
              type="button"
              onClick={() => setTab("video")}
              className={`font-mono-tech px-3.5 py-1.5 text-[11px] uppercase tracking-wider transition ${
                tab === "video"
                  ? isStone
                    ? "bg-[#101311] text-[#EAEAE4]"
                    : "bg-[#79845A] text-[#080A09] font-semibold"
                  : isStone
                  ? "text-[#474D46] hover:text-[#101311]"
                  : "text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
            >
              Video Demo
            </button>
            <button
              type="button"
              onClick={() => setTab("specs")}
              className={`font-mono-tech px-3.5 py-1.5 text-[11px] uppercase tracking-wider transition ${
                tab === "specs"
                  ? isStone
                    ? "bg-[#101311] text-[#EAEAE4]"
                    : "bg-[#79845A] text-[#080A09] font-semibold"
                  : isStone
                  ? "text-[#474D46] hover:text-[#101311]"
                  : "text-[#A7B09F] hover:text-[#E7EBDD]"
              }`}
            >
              Architecture &amp; Specs
            </button>
          </div>
        </div>

        {/* Asymmetric Editorial Grid */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-4 space-y-5">
            <h2 className="font-display text-3xl font-semibold leading-[1.08] tracking-tight sm:text-4xl">
              {title}
            </h2>
            <p
              className={`text-sm leading-relaxed sm:text-base ${
                isStone ? "text-[#3D433C]" : "text-[#A7B09F]"
              }`}
            >
              {description}
            </p>
            <ul
              className={`space-y-2 border-t pt-4 text-xs ${
                isStone
                  ? "border-[#C8C8C0] text-[#2A2F2A]"
                  : "border-[#232B26] text-[#C8D0C0]"
              }`}
            >
              {highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span
                    className={`font-mono-tech mt-0.5 text-[10px] ${
                      isStone ? "text-[#4D5742]" : "text-[#79845A]"
                    }`}
                  >
                    +
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-8">
            {tab === "video" ? (
              <div
                className={`group relative overflow-hidden border ${
                  isStone
                    ? "border-[#B8B8AF] bg-[#101311]"
                    : "border-[#2B352E] bg-[#050706]"
                }`}
              >
                <video
                  ref={videoRef}
                  src={videoSrc}
                  poster={posterSrc}
                  width={1280}
                  height={720}
                  preload="metadata"
                  muted
                  loop
                  playsInline
                  controls
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  {...({ loading: "lazy" } as Record<string, string>)}
                  className="aspect-video w-full object-cover"
                />
                <div
                  className={`flex items-center justify-between border-t px-4 py-2 text-[11px] ${
                    isStone
                      ? "border-[#2B352E] bg-[#131815] text-[#A7B09F]"
                      : "border-[#232B26] bg-[#101412] text-[#A7B09F]"
                  }`}
                >
                  <span className="font-mono-tech uppercase tracking-wider">
                    LIVE SYSTEM CAPTURE · SAINIK OS PRODUCTION
                  </span>
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 border border-[#344238] bg-[#19231D] px-2.5 py-1 text-[11px] text-[#E7EBDD] hover:border-[#79845A]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3 w-3" /> Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" /> Play Demo
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className={`border p-6 sm:p-8 ${
                  isStone
                    ? "border-[#B8B8AF] bg-[#F4F4EF] text-[#101311]"
                    : "border-[#2B352E] bg-[#111613] text-[#E7EBDD]"
                }`}
              >
                <p
                  className={`font-mono-tech mb-4 text-xs uppercase tracking-widest ${
                    isStone ? "text-[#4D5742]" : "text-[#79845A]"
                  }`}
                >
                  Technical Specifications
                </p>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {specs.map((s) => (
                    <div
                      key={s.label}
                      className={`border-b pb-3 ${
                        isStone ? "border-[#D5D5CD]" : "border-[#232B26]"
                      }`}
                    >
                      <dt
                        className={`font-mono-tech text-[11px] uppercase tracking-wider ${
                          isStone ? "text-[#555B54]" : "text-[#A7B09F]"
                        }`}
                      >
                        {s.label}
                      </dt>
                      <dd className="mt-1 text-sm font-medium">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
