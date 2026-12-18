import React from "react";
import { Play } from "lucide-react";
import { PublicLayout } from "../../components/PublicLayout";
import { PageHero } from "../../components/PageHero";
import { ScrollReveal } from "../../components/MotionPrimitives";
import { TacticalButton3D, TiltCard3D } from "../../components/Tactical3D";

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

      <section className="border-b border-[#C8C8C0] bg-[#EAEAE4] text-[#101311]">
        <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10">
          <TiltCard3D variant="stone" intensity={4} className="border border-[#B8B8AF] bg-[#F4F4EF] p-8">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <p className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#4D5742]">
                  04A · PLANNER, WHAT-IF &amp; RAG ASSISTANT
                </p>
                <h2 className="font-display mt-2 text-3xl font-bold">
                  Non-Destructive Readiness Simulation
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#3D433C]">
                  Model vehicle/drone requirements over multi-day missions to receive GO, CAUTION,
                  or NO-GO verdicts alongside zero-mutation What-If readiness impact analysis.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <TacticalButton3D to="/media" variant="olive">
                    <Play className="h-3.5 w-3.5" /> Watch Master Walkthrough
                  </TacticalButton3D>
                  <TacticalButton3D to="/login" variant="ghost">
                    Enter Dashboard
                  </TacticalButton3D>
                </div>
              </div>
              <div className="lg:col-span-6">
                <img
                  src="/media/screens/planner.jpg"
                  alt="SAINIK OS Readiness Planner"
                  loading="lazy"
                  width={1280}
                  height={720}
                  className="aspect-video w-full border border-[#101311] object-cover"
                />
              </div>
            </div>
          </TiltCard3D>
        </div>
      </section>

      <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
        <div className="mx-auto max-w-[1360px] px-5 py-20 sm:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <ScrollReveal>
              <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
                <figure>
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
              </TiltCard3D>
            </ScrollReveal>
            <ScrollReveal delayMs={90}>
              <TiltCard3D variant="dark" className="h-full border border-[#232B26] bg-[#0B0E0C]">
                <figure>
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
              </TiltCard3D>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
};
