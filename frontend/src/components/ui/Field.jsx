import { useId } from 'react';
import { cn } from '@/lib/formatters';

/** Label + control + error wrapper. Pass a render function to receive the generated id/aria props. */
export function Field({ label, error, hint, required, className, children }) {
  const id = useId();
  const errorId = `${id}-error`;
  const control = children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': error ? errorId : undefined });
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="field-label">
          {label} {required && <span className="text-cta" aria-hidden>*</span>}
        </label>
      )}
      {control}
      {error ? (
        <p id={errorId} className="mt-1 text-xs font-medium text-red-600" role="alert">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }) {
  return <input className={cn('field-input', className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn('field-input min-h-24 resize-y', className)} {...props} />;
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn('field-input appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27 fill=%27%236B7280%27%3E%3Cpath d=%27M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z%27/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_10px_center] bg-no-repeat pr-9', className)} {...props}>
      {children}
    </select>
  );
}

/** Invisible honeypot input — bots fill it, humans never see it. */
export function Honeypot({ register }) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        Website
        <input type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
      </label>
    </div>
  );
}
