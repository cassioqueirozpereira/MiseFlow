'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Button, Card, fieldInputClass } from '@/components/ui/primitives';
import { acceptInviteOnServer } from '@/repositories/ServerApiClient';

function AcceptInviteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSessionAndState } = useMiseFlow();

  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await acceptInviteOnServer({ token, name, password });
      await refreshSessionAndState();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aceitar o convite.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8 shadow-sm">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white">
          <UserPlus className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-950">Ativar Acesso por Convite</h1>
          <p className="text-xs text-slate-500">Defina seu nome e senha de acesso ao MiseFlow</p>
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
          <label htmlFor="invite-token" className="mb-1 block text-sm font-semibold text-slate-800">
            Código do Convite
          </label>
          <input
            id="invite-token"
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Cole o token recebido"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="invite-name" className="mb-1 block text-sm font-semibold text-slate-800">
            Seu Nome
          </label>
          <input
            id="invite-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome completo"
            className={fieldInputClass}
          />
        </div>

        <div>
          <label htmlFor="invite-password" className="mb-1 block text-sm font-semibold text-slate-800">
            Criar Senha (mín. 8 caracteres)
          </label>
          <input
            id="invite-password"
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
          {submitting ? 'Ativando conta...' : 'Concluir Cadastro e Entrar'}
        </Button>
      </form>
    </Card>
  );
}

export default function ConvitePage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Carregando...</div>}>
      <AcceptInviteContent />
    </Suspense>
  );
}
