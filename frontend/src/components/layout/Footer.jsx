import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { SocialIcon } from '@/components/brand/SocialIcons';
import { SOCIAL_LABELS } from '@/lib/constants';
import { catalogKeys, catalogService, formsService } from '@/services/catalog';

const newsletterSchema = z.object({ email: z.string().trim().email('Enter a valid email') });

function Newsletter() {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(newsletterSchema) });
  const onSubmit = async ({ email }) => {
    try {
      await formsService.subscribe(email);
      toast.success('Subscribed! Deals and offers are on their way.');
      reset();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <label htmlFor="footer-email" className="sr-only">Email address</label>
      <div className="flex overflow-hidden rounded-lg bg-white/10 ring-1 ring-white/15 focus-within:ring-cta">
        <input id="footer-email" type="email" placeholder="Your business email" {...register('email')} aria-invalid={errors.email ? 'true' : undefined} className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm text-white placeholder:text-white/50 focus:outline-none" />
        <button type="submit" disabled={isSubmitting} className="grid w-12 place-items-center bg-cta text-white hover:bg-cta-600 disabled:opacity-60" aria-label="Subscribe">
          <Send className="size-4" />
        </button>
      </div>
      {errors.email && <p className="mt-1 text-xs text-red-300" role="alert">{errors.email.message}</p>}
    </form>
  );
}

function LinkColumn({ title, links = [] }) {
  return (
    <div>
      <h3 className="text-sm font-bold tracking-wide text-white">{title}</h3>
      <ul className="mt-4 space-y-2.5">
        {links.map((l) => (
          <li key={l.href}><Link to={l.href} className="text-sm text-white/65 transition hover:text-white">{l.label}</Link></li>
        ))}
      </ul>
    </div>
  );
}

export function Footer() {
  const { data: site } = useQuery({ queryKey: catalogKeys.site, queryFn: catalogService.site, staleTime: 10 * 60_000 });
  const social = Object.entries(site?.social || {}).filter(([, url]) => url);
  const contact = site?.contact || {};
  const year = new Date().getFullYear();

  return (
    <footer className="bg-navy-900 text-white">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr]">
        <div>
          <Logo inverted />
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">{site?.about || 'Shop Global • Live Better. A trusted marketplace of verified Indian sellers.'}</p>
          {social.length > 0 && (
            <ul className="mt-5 flex gap-2">
              {social.map(([name, url]) => (
                <li key={name}>
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABELS[name]} className="grid size-9 place-items-center rounded-full bg-white/10 text-white transition hover:bg-cta">
                    <SocialIcon name={name} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <LinkColumn title="For Buyers" links={site?.footerLinks?.buyers} />
        <LinkColumn title="For Sellers" links={site?.footerLinks?.sellers} />
        <LinkColumn title="Company" links={site?.footerLinks?.company} />
        <div>
          <h3 className="text-sm font-bold tracking-wide text-white">Stay in the loop</h3>
          <p className="mt-4 mb-3 text-sm text-white/65">Big savings, new arrivals and festive offers — straight to your inbox.</p>
          <Newsletter />
          <ul className="mt-6 space-y-2.5 text-sm text-white/70">
            {contact.email && <li className="flex items-center gap-2.5"><Mail className="size-4 text-cta" /> <a href={`mailto:${contact.email}`} className="hover:text-white">{contact.email}</a></li>}
            {contact.phone && <li className="flex items-center gap-2.5"><Phone className="size-4 text-cta" /> <a href={`tel:${contact.phone}`} className="hover:text-white">{contact.phone}</a></li>}
            {contact.whatsapp && (
              <li>
                <a href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#25D366] px-3 py-2 font-semibold text-white">
                  <SocialIcon name="whatsapp" /> WhatsApp support
                </a>
              </li>
            )}
            {!contact.email && !contact.phone && (
              <li className="flex items-center gap-2.5"><Mail className="size-4 text-cta" /> <Link to="/contact" className="hover:text-white">Contact us via the support form</Link></li>
            )}
            {contact.hours && <li className="flex items-center gap-2.5"><Clock className="size-4 text-cta" /> {contact.hours}</li>}
          </ul>
        </div>
      </div>

      {site?.offices?.length > 0 && (
        <div className="container-page grid gap-6 border-t border-white/10 py-8 sm:grid-cols-3">
          {site.offices.map((o) => (
            <div key={o.title} className="flex gap-3 text-sm">
              <MapPin className="mt-0.5 size-4 shrink-0 text-cta" />
              <div><p className="font-semibold">{o.title}</p><p className="mt-1 text-white/60">{o.address}</p></div>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-5 text-xs text-white/55 sm:flex-row">
          <p>© {year} ZorinMart. All rights reserved.</p>
          <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            <Link to="/privacy" className="hover:text-white">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-white">Terms of Use</Link>
            <Link to="/refund-policy" className="hover:text-white">Refund Policy</Link>
            <Link to="/shipping-policy" className="hover:text-white">Shipping Policy</Link>
            <Link to="/delete-account" className="hover:text-white">Delete Account</Link>
            <Link to="/photo-credits" className="hover:text-white">Photo Credits</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
