'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { bootstrapAdminOnServer } from '@/repositories/ServerApiClient';

export default function SetupPage() {
  const router = useRouter();
  const { auth, isHydrated, refreshSessionAndState } = useMiseFlow();

  const [bootstrapToken, setBootstrapToken] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isHydrated) return;
    if (!auth.configured || auth.authenticated) {
      router.replace('/');
    }
  }, [isHydrated, auth.configured, auth.authenticated, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await bootstrapAdminOnServer({
        bootstrapToken,
        companyName,
        adminName,
        adminEmail,
        password,
      });
      await refreshSessionAndState();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao configurar administrador inicial.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isHydrated && auth.configured && !auth.needsBootstrap && !auth.authenticated) {
    return (
      <Card className="p-6 text-center space-y-4">
        <h1 className="text-lg font-bold text-slate-950">Sistema já inicializado</h1>
        <p className="text-sm text-slate-600">
          O administrador inicial já foi configurado. Entre com suas credenciais para continuar.
        </p>
        <Link href="/login">
          <Button className="w-full">Ir para Login</Button>
        </Link>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8 shadow-sm">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-950 text-amber-400">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-950">Configuração Inicial — MiseFlow</h1>
          <p className="text-xs text-slate-500">Criação segura do primeiro administrador</p>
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
          <label htmlFor="setup-token" className="mb-1 block text-sm font-semibold text-slate-800">
            Token de Bootstrap (MISEFLOW_BOOTSTRAP_TOKEN)
          </label>
          <input
            id="setup-token"
            type="password"
            required
            value={bootstrapToken}
            onChange={(e) => setBootstrapToken(e.target.value)}
            placeholder="Token configurado nas variáveis do servidor"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-company" className="mb-1 block text-sm font-semibold text-slate-800">
            Nome da Empresa / Buffet
          </label>
          <input
            id="setup-company"
            type="text"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Ex.: Elcio Cequinel Gastronomia"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-name" className="mb-1 block text-sm font-semibold text-slate-800">
            Nome do Administrador
          </label>
          <input
            id="setup-name"
            type="text"
            required
            value={adminName}
            onChange={(e) => setAdminName(e.target.value)}
            placeholder="Nome completo"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-email" className="mb-1 block text-sm font-semibold text-slate-800">
            E-mail do Administrador
          </label>
          <input
            id="setup-email"
            type="email"
            required
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="admin@suaempresa.com.br"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="setup-password" className="mb-1 block text-sm font-semibold text-slate-800">
            Senha Forte (mín. 8 caracteres)
          </label>
          <input
            id="setup-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={fieldInputClass}
          />
        </div>

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? 'Criando administrador...' : 'Inicializar MiseFlow'}
        </Button>
      </form>
    </Card>
  );
}
