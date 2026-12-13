'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, LockKeyhole, Mail } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { loginOnServer } from '@/repositories/ServerApiClient';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { auth, isHydrated, refreshSessionAndState } = useMiseFlow();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nextUrl = searchParams.get('next') || '/';

  useEffect(() => {
    if (!isHydrated) return;
    if (!auth.configured || auth.authenticated) {
      router.replace(nextUrl.startsWith('/') ? nextUrl : '/');
    } else if (auth.needsBootstrap) {
      router.replace('/setup');
    }
  }, [isHydrated, auth.configured, auth.authenticated, auth.needsBootstrap, nextUrl, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginOnServer({ email, password });
      await refreshSessionAndState();
      router.replace(nextUrl.startsWith('/') ? nextUrl : '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível realizar o login.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8 shadow-sm">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white">
          <ClipboardList className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-950">MiseFlow — Acesso Restrito</h1>
          <p className="text-xs text-slate-500">Entre com suas credenciais corporativas</p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-semibold text-slate-800">
            E-mail
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="chef@suaempresa.com.br"
              className={`${fieldInputClass} pl-10`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-slate-800">
            Senha
          </label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={`${fieldInputClass} pl-10`}
            />
          </div>
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Autenticando...' : 'Entrar no MiseFlow'}
        </Button>
      </form>

      <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-500 space-y-2">
        <p>O cadastro público é desabilitado. Novos membros entram exclusivamente via convite administrativo.</p>
        {auth.needsBootstrap ? (
          <p>
            Primeiro acesso do sistema?{' '}
            <Link href="/setup" className="font-semibold text-amber-700 underline">
              Configurar primeiro administrador
            </Link>
          </p>
        ) : null}
      </div>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Carregando...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
