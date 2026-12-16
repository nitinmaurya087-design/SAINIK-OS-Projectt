import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

interface PageHeroProps {
  index: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaTo?: string;
}

export const PageHero: React.FC<PageHeroProps> = ({
  index,
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  ctaTo,
}) => {
  return (
    <section className="border-b border-[#232B26] bg-[#080A09] text-[#E7EBDD]">
      <div className="mx-auto max-w-[1360px] px-5 py-16 sm:px-10 sm:py-24">
        <div className="mb-6 flex items-center gap-4">
          <span className="font-mono-tech text-xs tracking-widest text-[#79845A]">
            [ {index} ]
          </span>
          <span className="font-mono-tech text-xs uppercase tracking-[0.2em] text-[#A7B09F]">
            {eyebrow}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
          <h1 className="font-display text-4xl font-bold leading-[0.98] tracking-tight sm:text-6xl lg:col-span-7">
            {title}
          </h1>
          <div className="space-y-5 lg:col-span-5">
            <p className="text-sm leading-relaxed text-[#A7B09F] sm:text-base">
              {subtitle}
            </p>
            {ctaLabel && ctaTo && (
              <Link
                to={ctaTo}
                className="inline-flex items-center gap-2 border border-[#79845A] bg-[#79845A] px-5 py-2.5 font-mono-tech text-xs font-semibold uppercase tracking-wider text-[#080A09] transition hover:bg-[#D6BA82]"
              >
                {ctaLabel} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
