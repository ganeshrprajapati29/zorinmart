import { iconFor } from '@/lib/icons';

export function HowItWorks({ steps }) {
  if (!steps?.items?.length) return null;
  return (
    <section className="border-y border-line bg-gradient-to-b from-white to-gray-50/70" aria-labelledby="steps-heading">
      <div className="container-page py-12 sm:py-16">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="steps-heading" className="section-title">{steps.title}</h2>
          {steps.subtitle && <p className="mt-2 text-sm text-muted sm:text-base">{steps.subtitle}</p>}
        </div>
        <ol className="relative mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-6">
          <span className="absolute top-10 right-[12.5%] left-[12.5%] hidden border-t-2 border-dotted border-cta/50 lg:block" aria-hidden />
          {steps.items.map((s, i) => {
            const Icon = iconFor(s.icon);
            return (
              <li key={s.title} className="relative flex flex-col items-center text-center">
                <span className="relative grid size-16 place-items-center rounded-full border-2 border-cta bg-white text-cta shadow-[0_0_0_8px_white] sm:size-20">
                  <Icon className="size-7 sm:size-8" aria-hidden />
                  <span className="absolute -top-1 -right-1 grid size-7 place-items-center rounded-full bg-cta text-xs font-bold text-white ring-4 ring-white">{i + 1}</span>
                </span>
                <h3 className="mt-4 text-sm font-bold text-navy-800 sm:mt-5 sm:text-base">{s.title}</h3>
                <p className="mt-1.5 max-w-[240px] text-xs leading-5 text-muted sm:text-sm sm:leading-6">{s.text}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
