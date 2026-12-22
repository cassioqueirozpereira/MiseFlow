'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, MailPlus, ShieldAlert, Trash2, UserCheck, UserX } from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { Badge, Button, Card, fieldInputClass } from '@/components/ui/primitives';
import {
  createInvitationOnServer,
  fetchUsersDirectoryOnServer,
  revokeInvitationOnServer,
  revokeSessionOnServer,
  updateTenantUserOnServer,
  type ActiveSessionDto,
  type ManagedInvitationDto,
  type ManagedUserDto,
  type ServerUserRole,
} from '@/repositories/ServerApiClient';

const ROLE_LABELS: Record<ServerUserRole, string> = {
  admin: 'Administrador',
  chef: 'Chef',
  operational: 'Operacional',
};

export default function UsuariosPage() {
  const { auth, persistenceMode, canAccessModule } = useMiseFlow();
  const [users, setUsers] = useState<ManagedUserDto[]>([]);
  const [invitations, setInvitations] = useState<ManagedInvitationDto[]>([]);
  const [sessions, setSessions] = useState<ActiveSessionDto[]>([]);
  const [loading, setLoading] = useState(
    () => persistenceMode === 'postgres-api' && canAccessModule('users')
  );
  const [error, setError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<ServerUserRole>('chef');
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadDirectory = useCallback(async () => {
    if (persistenceMode !== 'postgres-api' || !canAccessModule('users')) {
      return;
    }
    setError(null);
    try {
      const data = await fetchUsersDirectoryOnServer();
      setUsers(data.users);
      setInvitations(data.invitations);
      setSessions(data.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar equipe.');
    } finally {
      setLoading(false);
    }
  }, [persistenceMode, canAccessModule]);

  useEffect(() => {
    if (persistenceMode !== 'postgres-api' || !canAccessModule('users')) {
      return;
    }
    let active = true;
    fetchUsersDirectoryOnServer()
      .then((data) => {
        if (!active) return;
        setUsers(data.users);
        setInvitations(data.invitations);
        setSessions(data.sessions);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Erro ao carregar equipe.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [persistenceMode, canAccessModule]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGeneratedToken(null);
    try {
      const res = await createInvitationOnServer({ email: inviteEmail, role: inviteRole });
      setGeneratedToken(res.inviteToken);
      setInviteEmail('');
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar convite.');
    }
  };

  const handleCopyInviteLink = async () => {
    if (!generatedToken || typeof window === 'undefined') return;
    const url = `${window.location.origin}/convite?token=${encodeURIComponent(generatedToken)}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleToggleUserActive = async (target: ManagedUserDto) => {
    setError(null);
    try {
      await updateTenantUserOnServer(target.id, { active: !target.active });
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    }
  };

  const handleRoleChange = async (target: ManagedUserDto, role: ServerUserRole) => {
    setError(null);
    try {
      await updateTenantUserOnServer(target.id, { role });
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar perfil.');
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    setError(null);
    try {
      await revokeInvitationOnServer(invitationId);
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao revogar convite.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setError(null);
    try {
      await revokeSessionOnServer({ sessionId });
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao encerrar sessão.');
    }
  };

  if (persistenceMode !== 'postgres-api') {
    return (
      <Card className="p-6 space-y-2">
        <h1 className="text-lg font-bold text-slate-950">Equipe e Controle de Acessos</h1>
        <p className="text-sm text-slate-600">
          O gerenciamento de usuários e convites entra em operação quando o servidor estiver conectado ao PostgreSQL.
        </p>
      </Card>
    );
  }

  if (!canAccessModule('users')) {
    return (
      <Card className="p-6 flex items-center gap-3 border-amber-200 bg-amber-50">
        <ShieldAlert className="h-6 w-6 text-amber-700" />
        <div>
          <h1 className="text-base font-bold text-amber-950">Acesso restrito a administradores</h1>
          <p className="text-sm text-amber-800">
            Seu perfil atual ({auth.user ? ROLE_LABELS[auth.user.role] : '—'}) não permite gerenciar usuários.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-950">Equipe, Convites e Sessões</h1>
        <p className="text-sm text-slate-600">
          Cadastro restrito por convite administrativo · Empresa: <strong>{auth.user?.tenantName}</strong>
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      ) : null}

      <Card className="p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <MailPlus className="h-5 w-5 text-amber-600" />
          Convidar Novo Membro
        </h2>
        <form onSubmit={handleCreateInvite} className="grid gap-3 sm:grid-cols-3">
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="colaborador@empresa.com.br"
            className={fieldInputClass}
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as ServerUserRole)}
            className={fieldInputClass}
          >
            <option value="chef">Chef (Eventos, Cardápios e Fichas)</option>
            <option value="operational">Operacional (Conferência de Fichas)</option>
            <option value="admin">Administrador (Acesso Total)</option>
          </select>
          <Button type="submit">Gerar Convite Seguro</Button>
        </form>

        {generatedToken ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2">
            <p className="text-sm font-semibold text-emerald-950">
              Convite gerado (token exibido uma única vez):
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full break-all rounded bg-white px-2.5 py-1 text-xs font-mono text-emerald-900 border border-emerald-200">
                /convite?token={generatedToken}
              </code>
              <Button type="button" variant="secondary" onClick={handleCopyInviteLink}>
                <Copy className="h-4 w-4" />
                {copied ? 'Link copiado!' : 'Copiar Link do Convite'}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Usuários da Empresa ({users.length})</h2>
        {loading ? (
          <p className="text-sm text-slate-500">Carregando equipe...</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {users.map((u) => (
              <div key={u.id} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{u.name}</span>
                    <Badge tone={u.active ? 'emerald' : 'red'}>
                      {u.active ? 'Ativo' : 'Desativado'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Perfil de ${u.name}`}
                    value={u.role}
                    onChange={(e) => handleRoleChange(u, e.target.value as ServerUserRole)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    <option value="admin">Administrador</option>
                    <option value="chef">Chef</option>
                    <option value="operational">Operacional</option>
                  </select>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => handleToggleUserActive(u)}
                  >
                    {u.active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                    {u.active ? 'Desativar' : 'Reativar'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Convites Emitidos ({invitations.length})</h2>
        {invitations.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum convite registrado.</p>
        ) : (
          <div className="divide-y divide-slate-200">
            {invitations.map((inv) => (
              <div key={inv.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <span className="font-medium text-slate-900">{inv.email}</span>{' '}
                  <span className="text-xs text-slate-500">· {ROLE_LABELS[inv.role]}</span>
                  <p className="text-xs text-slate-500">
                    {inv.acceptedAt
                      ? `Aceito em ${new Date(inv.acceptedAt).toLocaleString('pt-BR')}`
                      : `Expira em ${new Date(inv.expiresAt).toLocaleString('pt-BR')}`}
                  </p>
                </div>
                {!inv.acceptedAt ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => handleRevokeInvite(inv.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                    Revogar
                  </Button>
                ) : (
                  <Badge tone="emerald">Utilizado</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-amber-600" />
          Sessões Ativas ({sessions.length})
        </h2>
        <div className="divide-y divide-slate-200">
          {sessions.map((s) => {
            const owner = users.find((u) => u.id === s.userId);
            return (
              <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {owner?.name ?? s.userId} ({owner?.email ?? ''})
                    {s.id === auth.user?.sessionId ? ' · Sessão atual' : ''}
                  </p>
                  <p className="text-slate-500">
                    Última atividade: {new Date(s.lastSeenAt).toLocaleString('pt-BR')} · Expira:{' '}
                    {new Date(s.expiresAt).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleRevokeSession(s.id)}
                >
                  Encerrar Sessão
                </Button>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
