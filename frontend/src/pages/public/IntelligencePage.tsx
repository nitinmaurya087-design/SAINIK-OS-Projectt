import React from "react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ShowcaseVideoFrame } from "../../components/ShowcaseVideoFrame";
import { ScrollReveal } from "../../components/MotionPrimitives";

export const IntelligencePage: React.FC = () => {
  return (
    <PublicLayout>
      <PageHero
        index="04"
        eyebrow="PREDICTIVE ANALYTICS · READINESS · WHAT-IF"
        title="AI & Decision Intelligence"
        subtitle="Compute multi-day force readiness verdicts, run zero-mutation What-If availability simulations, and query grounded maintenance doctrine."
        ctaLabel="View Security Architecture"
        ctaTo="/security-overview"
      />

      <ShowcaseVideoFrame
        index="04A"
        eyebrow="LIVE CAPTURE · PLANNER & ASSISTANT"
        title="Readiness Planner & What-If Simulator"
        description="Commanders model vehicle/drone requirements over multi-day missions to receive GO, CAUTION, or NO-GO verdicts alongside non-destructive What-If readiness impact analysis."
        videoSrc="/media/intelligence-security.mp4"
        posterSrc="/media/intelligence-security-poster.jpg"
        theme="stone"
        highlights={[
          "Multi-day force requirement modeling with persistent plan history",
          "Zero-mutation What-If simulator showing exact readiness delta before committing",
          "Grounded Maintenance Assistant with source citations",
        ]}
        specs={[
          { label: "Readiness Engine", value: "GO / CAUTION / NO-GO threshold scoring" },
          { label: "What-If Mode", value: "Read-only simulation (mutated_database: false)" },
          { label: "Risk Scoring", value: "Top-risk asset ranking & anomaly correlation" },
          { label: "Connectivity", value: "Online required for server-side analytics" },
        ]}
      />

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ScrollReveal>
              <figure className="h-full border border-[#232B26] bg-[#0B0E0C]">
                <img
                  src="/media/screens/planner.jpg"
                  alt="Readiness Planner"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full object-cover"
                />
                <figcaption className="p-5">
                  <p className="font-display text-base font-semibold">
                    Advisory Resource Readiness Planner
                  </p>
                  <p className="mt-1 text-xs text-[#A7B09F]">
                    Commander-only multi-day mission requirement calculator with historical verdict ledger.
                  </p>
                </figcaption>
              </figure>
            </ScrollReveal>
            <ScrollReveal delayMs={90}>
              <figure className="h-full border border-[#232B26] bg-[#0B0E0C]">
                <img
                  src="/media/screens/assistant.jpg"
                  alt="Maintenance Assistant & What-If Simulator"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full object-cover"
                />
                <figcaption className="p-5">
                  <p className="font-display text-base font-semibold">
                    Maintenance Assistant &amp; What-If Simulator
                  </p>
                  <p className="mt-1 text-xs text-[#A7B09F]">
                    Doctrine-cited maintenance Q&amp;A paired with non-destructive readiness simulation.
                  </p>
                </figcaption>
              </figure>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
