import { ClipboardList } from 'lucide-react';
import { RFQForm } from '@/components/forms/RFQForm';
import { iconFor } from '@/lib/icons';

export function RequirementSection({ rfq }) {
  const lines = rfq?.titleLines || ['Tell Us What You Need.', 'Let Suppliers Come To You.'];
  return (
    <section id="post-requirement" className="relative overflow-hidden bg-gradient-to-br from-navy-50 via-white to-cream" aria-labelledby="rfq-heading">
      <div className="absolute -top-32 -left-32 size-96 rounded-full bg-brand-blue/10 blur-3xl" aria-hidden />
      <div className="absolute -right-24 -bottom-32 size-96 rounded-full bg-cta/10 blur-3xl" aria-hidden />
      <div className="container-page relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-navy-800 shadow-sm ring-1 ring-line">
            <ClipboardList className="size-3.5 text-cta" aria-hidden /> Request for Quotation
          </span>
          <h2 id="rfq-heading" className="mt-5 text-[32px] leading-[1.12] font-extrabold tracking-tight sm:text-[44px]">
            <span className="block text-navy-800">{lines[0]}</span>
            <span className="block text-cta">{lines[1]}</span>
          </h2>
          <p className="mt-4 max-w-lg text-base leading-7 text-gray-600">
            Buying in bulk for an office, event or gifting? Share one requirement and get quotes from verified sellers across India.
          </p>
          <ul className="mt-8 space-y-4">
            {(rfq?.benefits || []).map((b) => {
              const Icon = iconFor(b.icon);
              return (
                <li key={b.text} className="flex items-center gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-cta shadow-sm ring-1 ring-line"><Icon className="size-5" aria-hidden /></span>
                  <span className="text-sm font-medium text-ink sm:text-base">{b.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_60px_-20px_rgb(6_39_111/0.35)] ring-1 ring-line">
          <div className="bg-gradient-to-r from-navy-900 to-navy-800 px-6 py-5">
            <h3 className="text-lg font-bold text-white">Post Your Buy Requirement</h3>
            <p className="text-sm text-white/70">Takes less than a minute</p>
          </div>
          <div className="p-5 sm:p-6">
            <RFQForm source="home-form" />
          </div>
        </div>
      </div>
    </section>
  );
}
