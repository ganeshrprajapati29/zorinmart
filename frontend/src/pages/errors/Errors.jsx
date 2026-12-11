import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { Compass, Home, Lock, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Seo } from '@/components/ui/Seo';

function ErrorShell({ icon: Icon, code, title, text, children }) {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16 text-center">
      <div>
        <div className="mx-auto grid size-20 place-items-center rounded-full bg-navy-50 text-navy-800"><Icon className="size-9" aria-hidden /></div>
        {code && <p className="mt-6 text-sm font-bold tracking-widest text-cta">{code}</p>}
        <h1 className="mt-2 text-3xl font-extrabold text-navy-800">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <>
      <Seo title="Page not found" noindex />
      <ErrorShell icon={Compass} code="404" title="We couldn't find that page" text="The link may be broken or the listing may have been removed.">
        <Button to="/"><Home className="size-4" /> Back to home</Button>
        <Button to="/search" variant="outline">Browse products</Button>
      </ErrorShell>
    </>
  );
}

export function Unauthorized() {
  return (
    <>
      <Seo title="Access denied" noindex />
      <ErrorShell icon={Lock} code="403" title="You don't have access to this page" text="Sign in with an account that has the right role, or return to the marketplace.">
        <Button to="/login">Sign in</Button>
        <Button to="/" variant="outline">Go home</Button>
      </ErrorShell>
    </>
  );
}

/** Route-level error boundary. */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <ErrorShell icon={RefreshCw} title="Something went wrong" text="An unexpected error occurred while loading this page. Please try again.">
      <Button onClick={() => window.location.reload()}>Reload page</Button>
      <Link to="/" className="inline-flex h-11 items-center px-4 text-sm font-semibold text-navy-800">Go home</Link>
    </ErrorShell>
  );
}
