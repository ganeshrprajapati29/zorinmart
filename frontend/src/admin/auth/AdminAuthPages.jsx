import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Copy, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, ShieldCheck, Smartphone } from 'lucide-react';
import { adminAuthApi, refreshAdminSession, useAdminStore } from '@/admin/adminApi';
import { cn } from '@/lib/formatters';
import { BrandArtwork } from '@/components/brand/Logo';

/** Admin auth shell — no public header/footer. */
export function AdminAuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-dvh bg-[#F4F6FB] lg:grid-cols-[1.05fr_1fr]">
      <title>{`${title} · ZorinMart Admin`}</title>
      <meta name="robots" content="noindex, nofollow" />
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#061B45] via-[#08245A] to-[#0A3B8C] p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-[#1D4ED8]/30 blur-3xl" aria-hidden />
        <div className="absolute -bottom-32 -left-16 size-96 rounded-full bg-[#FF9A2E]/15 blur-3xl" aria-hidden />
        <div className="relative">
          <span className="inline-block rounded-2xl bg-white px-5 py-3 shadow-lg"><BrandArtwork size="large" /></span>
          <p className="mt-3 text-xs font-semibold tracking-[0.2em] text-white/60 uppercase">Admin console</p>
        </div>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl leading-tight font-extrabold">Run India's EV B2B marketplace from one secure place.</h2>
          <ul className="mt-8 space-y-4 text-sm text-white/80">
            {[[ShieldCheck, 'Secure sessions with automatic sign-out when idle'], [LockKeyhole, 'Role-based permissions enforced on every API'], [KeyRound, 'Every sign-in and change recorded in the audit log']].map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-lg bg-white/10"><Icon className="size-4" /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-white/40">Authorised ZorinMart staff only. Activity is monitored and logged.</p>
      </aside>
      <main className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandArtwork size="header" />
            <span className="text-sm font-semibold text-gray-500">Admin</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#08245A]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-gray-600">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </div>
      </main>
    </div>
  );
}

const inputCls = 'h-12 w-full rounded-xl border border-gray-300 bg-white px-4 text-[15px] text-gray-900 outline-none transition focus:border-[#1D4ED8] focus:ring-4 focus:ring-[#1D4ED8]/15 aria-invalid:border-red-500';
const btnCls = 'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#08245A] font-bold text-white transition hover:bg-[#0B3B8C] disabled:opacity-60';
function Err({ msg }) {
  return msg ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">{msg}</p> : null;
}
function Alert({ children, tone = 'error' }) {
  return <div role="alert" className={cn('mb-5 rounded-xl px-4 py-3 text-sm font-medium', tone === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800')}>{children}</div>;
}
const safeNext = (n) => (n && n.startsWith('/admin/') && !n.startsWith('//') ? n : '/admin/dashboard');

// ---------------------------------------------------------------- Login + MFA

const loginSchema = z.object({ email: z.string().trim().email('Enter your work email'), password: z.string().min(1, 'Enter your password') });

export function AdminLogin() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { admin, status } = useAdminStore();
  const [step, setStep] = useState({ name: 'password' });
  const [error, setError] = useState('');
  const [show, setShow] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(loginSchema) });

  useEffect(() => {
    if (status === 'loading') refreshAdminSession().catch(() => {});
  }, [status]);
  if (admin && step.name !== 'recovery') return <Navigate to={safeNext(params.get('next'))} replace />;

  const onPassword = async (v) => {
    setError('');
    try {
      const r = await adminAuthApi.login(v);
      // Password-only mode (ADMIN_MFA_REQUIRED off): the server returns the session straight away.
      if (!r.mfaRequired && r.accessToken) {
        useAdminStore.getState().setSession(r);
        navigate(safeNext(params.get('next')), { replace: true });
        return;
      }
      if (r.mfaSetupRequired) {
        const setup = await adminAuthApi.mfaSetup(r.challenge);
        setStep({ name: 'setup', challenge: r.challenge, ...setup });
      } else setStep({ name: 'verify', challenge: r.challenge });
    } catch (e) {
      setError(e.message);
    }
  };

  const onCode = async (code) => {
    setError('');
    try {
      const session = await adminAuthApi.mfaVerify(step.challenge, code);
      if (session.recoveryCodes) {
        setStep({ name: 'recovery', codes: session.recoveryCodes, session });
        return;
      }
      useAdminStore.getState().setSession(session);
      navigate(safeNext(params.get('next')), { replace: true });
    } catch (e) {
      setError(e.message);
    }
  };

  if (step.name === 'recovery') {
    return (
      <AdminAuthLayout title="Save your recovery codes" subtitle="Each code works once if you lose your phone. Store them in a password manager — they won't be shown again.">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 bg-white p-4 font-mono text-sm">
          {step.codes.map((c) => <span key={c} className="rounded-md bg-gray-50 px-2 py-1.5 text-center tracking-wider">{c}</span>)}
        </div>
        <button type="button" onClick={() => navigator.clipboard?.writeText(step.codes.join('\n'))} className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8]"><Copy className="size-4" /> Copy codes</button>
        <button type="button" className={cn(btnCls, 'mt-6')} onClick={() => { useAdminStore.getState().setSession(step.session); navigate(safeNext(params.get('next')), { replace: true }); }}>
          <CheckCircle2 className="size-5" /> I've saved them — continue
        </button>
      </AdminAuthLayout>
    );
  }

  if (step.name === 'setup' || step.name === 'verify') {
    return (
      <AdminAuthLayout
        title={step.name === 'setup' ? 'Set up two-factor authentication' : 'Two-factor authentication'}
        subtitle={step.name === 'setup' ? 'Scan this QR code with Google Authenticator, Microsoft Authenticator or Authy, then enter the 6-digit code.' : 'Enter the 6-digit code from your authenticator app, or a recovery code.'}
      >
        {error && <Alert>{error}</Alert>}
        {step.name === 'setup' && (
          <div className="mb-6 flex flex-col items-center gap-3 rounded-2xl border border-gray-200 bg-white p-5">
            <img src={step.qr} alt="Authenticator QR code" className="size-48" />
            <p className="text-center text-xs text-gray-500">Can't scan? Enter this key manually:</p>
            <code className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold tracking-wider break-all">{step.secret}</code>
          </div>
        )}
        <CodeForm onSubmit={onCode} allowRecovery={step.name === 'verify'} />
        <button type="button" onClick={() => { setStep({ name: 'password' }); setError(''); }} className="mt-5 w-full text-center text-sm font-medium text-gray-500 hover:text-gray-800">Use a different account</button>
      </AdminAuthLayout>
    );
  }

  return (
    <AdminAuthLayout title="Sign in to Admin" subtitle="Use your ZorinMart staff account.">
      {error && <Alert>{error}</Alert>}
      <form onSubmit={handleSubmit(onPassword)} noValidate className="space-y-5">
        <div>
          <label htmlFor="adm-email" className="mb-1.5 block text-sm font-semibold text-gray-800">Work email</label>
          <input id="adm-email" type="email" autoComplete="username" className={inputCls} aria-invalid={!!errors.email} {...register('email')} />
          <Err msg={errors.email?.message} />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="adm-pass" className="block text-sm font-semibold text-gray-800">Password</label>
            <Link to="/admin/forgot-password" className="text-sm font-semibold text-[#1D4ED8] hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <input id="adm-pass" type={show ? 'text' : 'password'} autoComplete="current-password" className={cn(inputCls, 'pr-12')} aria-invalid={!!errors.password} {...register('password')} />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1.5 text-gray-500 hover:bg-gray-100" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
          </div>
          <Err msg={errors.password?.message} />
        </div>
        <button type="submit" className={btnCls} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="size-5 animate-spin" /> : <LockKeyhole className="size-5" />} Continue</button>
      </form>
    </AdminAuthLayout>
  );
}

function CodeForm({ onSubmit, allowRecovery }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    await onSubmit(code.trim());
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <label htmlFor="adm-code" className="block text-sm font-semibold text-gray-800">{recovery ? 'Recovery code' : 'Authentication code'}</label>
      <div className="relative">
        <Smartphone className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-gray-400" aria-hidden />
        <input
          id="adm-code"
          autoFocus
          autoComplete="one-time-code"
          inputMode={recovery ? 'text' : 'numeric'}
          maxLength={recovery ? 9 : 6}
          placeholder={recovery ? 'XXXX-XXXX' : '123456'}
          value={code}
          onChange={(e) => setCode(recovery ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, ''))}
          className={cn(inputCls, 'pl-12 text-lg tracking-[0.4em]')}
        />
      </div>
      <button type="submit" className={btnCls} disabled={busy || (recovery ? code.length < 9 : code.length !== 6)}>{busy ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />} Verify</button>
      {allowRecovery && <button type="button" onClick={() => { setRecovery((r) => !r); setCode(''); }} className="w-full text-center text-sm font-semibold text-[#1D4ED8]">{recovery ? 'Use authenticator code' : 'Use a recovery code instead'}</button>}
    </form>
  );
}

// ---------------------------------------------------------------- Forgot / reset

export function AdminForgotPassword() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  return (
    <AdminAuthLayout title="Reset admin password" subtitle="We'll email a reset link valid for 30 minutes.">
      {sent ? (
        <Alert tone="success">If this is an admin account, a reset link has been sent to {email}.</Alert>
      ) : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await adminAuthApi.forgot(email).catch(() => {}); setBusy(false); setSent(true); }}>
          <label htmlFor="adm-f-email" className="block text-sm font-semibold text-gray-800">Work email</label>
          <input id="adm-f-email" type="email" required autoComplete="username" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className={btnCls} disabled={busy}>{busy && <Loader2 className="size-5 animate-spin" />} Send reset link</button>
        </form>
      )}
      <Link to="/admin/login" className="mt-6 block text-center text-sm font-semibold text-[#1D4ED8]">Back to sign in</Link>
    </AdminAuthLayout>
  );
}

const strongPassword = z.string().min(10, 'At least 10 characters').regex(/[A-Za-z]/, 'Add a letter').regex(/\d/, 'Add a number').regex(/[^A-Za-z0-9]/, 'Add a symbol');

export function AdminResetPassword() {
  const [params] = useSearchParams();
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(z.object({ password: strongPassword, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })),
  });
  return (
    <AdminAuthLayout title="Choose a new password" subtitle="Use at least 10 characters with a letter, a number and a symbol.">
      {error && <Alert>{error}</Alert>}
      {done ? (
        <>
          <Alert tone="success">Password updated. All sessions were signed out.</Alert>
          <Link to="/admin/login" className={btnCls}>Sign in</Link>
        </>
      ) : (
        <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => { try { await adminAuthApi.reset({ token: params.get('token') || '', password: v.password }); setDone(true); } catch (e) { setError(e.message); } })}>
          <div><label htmlFor="np" className="mb-1.5 block text-sm font-semibold">New password</label><input id="np" type="password" autoComplete="new-password" className={inputCls} {...register('password')} /><Err msg={errors.password?.message} /></div>
          <div><label htmlFor="cp" className="mb-1.5 block text-sm font-semibold">Confirm password</label><input id="cp" type="password" autoComplete="new-password" className={inputCls} {...register('confirm')} /><Err msg={errors.confirm?.message} /></div>
          <button type="submit" className={btnCls} disabled={isSubmitting}>{isSubmitting && <Loader2 className="size-5 animate-spin" />} Update password</button>
        </form>
      )}
    </AdminAuthLayout>
  );
}

/** Forced password change for invited staff (temporary password). */
export function AdminChangePasswordForm({ onDone }) {
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(z.object({ currentPassword: z.string().min(1, 'Required'), newPassword: strongPassword, confirm: z.string() }).refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })),
  });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async ({ confirm: _c, ...v }) => { try { await adminAuthApi.changePassword(v); onDone?.(); } catch (e) { setError(e.message); } })}>
      {error && <Alert>{error}</Alert>}
      <div><label htmlFor="cur" className="mb-1.5 block text-sm font-semibold">Current password</label><input id="cur" type="password" autoComplete="current-password" className={inputCls} {...register('currentPassword')} /><Err msg={errors.currentPassword?.message} /></div>
      <div><label htmlFor="nw" className="mb-1.5 block text-sm font-semibold">New password</label><input id="nw" type="password" autoComplete="new-password" className={inputCls} {...register('newPassword')} /><Err msg={errors.newPassword?.message} /></div>
      <div><label htmlFor="cf" className="mb-1.5 block text-sm font-semibold">Confirm new password</label><input id="cf" type="password" autoComplete="new-password" className={inputCls} {...register('confirm')} /><Err msg={errors.confirm?.message} /></div>
      <button type="submit" className={btnCls} disabled={isSubmitting}>{isSubmitting && <Loader2 className="size-5 animate-spin" />} Update password</button>
    </form>
  );
}
