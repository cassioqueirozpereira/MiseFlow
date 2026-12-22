'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  Flame,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useMiseFlow } from '@/components/MiseFlowProvider';
import { cn } from '@/lib/utils';

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

export const MAIN_NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/eventos', label: 'Eventos', icon: CalendarDays },
  { href: '/eventos/novo', label: 'Novo evento', icon: PlusCircle },
  { href: '/cardapios', label: 'Cardápios', icon: UtensilsCrossed },
  { href: '/producao', label: 'Produção', icon: ChefHat },
  { href: '/carnes', label: 'Carnes', icon: Flame },
  { href: '/insumos', label: 'Insumos', icon: Package },
  { href: '/loucas', label: 'Louças e utensílios', icon: Utensils },
  { href: '/montagem', label: 'Montagem', icon: Users },
  { href: '/conferencia-final', label: 'Conferência final', icon: ClipboardCheck },
  { href: '/consolidado', label: 'Consolidado do dia', icon: Layers },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
];

const AUTH_PUBLIC_ROUTES = new Set(['/login', '/setup', '/convite']);

const ROLE_DISPLAY_NAMES = {
  admin: 'Administrador',
  chef: 'Chef',
  operational: 'Operacional',
} as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isHydrated, isSaving, lastSavedAt, persistenceMode, auth, logout, canAccessModule } =
    useMiseFlow();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const isAuthRoute = AUTH_PUBLIC_ROUTES.has(pathname);

  useEffect(() => {
    if (!isHydrated || persistenceMode !== 'postgres-api') return;
    if (!auth.authenticated && !isAuthRoute) {
      router.replace(auth.needsBootstrap ? '/setup' : '/login');
    }
  }, [isHydrated, persistenceMode, auth.authenticated, auth.needsBootstrap, isAuthRoute, router]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  const isActiveRoute = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/eventos') return pathname === '/eventos' || (pathname.startsWith('/eventos/') && pathname !== '/eventos/novo');
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const navItems = MAIN_NAV_ITEMS.filter((item) => {
    if (persistenceMode !== 'postgres-api') return true;
    if (item.href === '/eventos/novo') return canAccessModule('events_write');
    if (item.href === '/configuracoes') return canAccessModule('settings');
    return true;
  });

  if (persistenceMode === 'postgres-api' && canAccessModule('users')) {
    navItems.push({ href: '/usuarios', label: 'Equipe e acessos', icon: ShieldCheck });
  }

  const renderNavLinks = (closeDrawerOnClick = false) => (
    <ul className="space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = isActiveRoute(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              onClick={closeDrawerOnClick ? () => setDrawerOpen(false) : undefined}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors',
                active
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-200 hover:bg-slate-800 hover:text-white'
              )}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  const savedTimeLabel = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-950">
        <main id="main-content" className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-10">
          {children}
        </main>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const isRedirectingToAuth =
    isHydrated && persistenceMode === 'postgres-api' && !auth.authenticated && !isAuthRoute;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col lg:flex-row print:block bg-slate-50 text-slate-950">
      <a
        href="#main-content"
        className="visually-hidden focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-amber-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white"
      >
        Pular para o conteúdo principal
      </a>

      {/* Sidebar fixa em desktop */}
      <aside className="no-print hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col bg-slate-950 text-white border-r border-slate-800">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-800">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600 text-white">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">MiseFlow</p>
            <p className="text-xs text-slate-400">Gestão Inteligente de Eventos</p>
          </div>
        </div>

        <nav aria-label="Principal" className="flex-1 overflow-y-auto px-3 py-4">
          {renderNavLinks()}
        </nav>

        <div className="border-t border-slate-800 px-4 py-3 text-xs text-slate-400 space-y-2">
          {persistenceMode === 'postgres-api' && auth.user ? (
            <div className="rounded-lg bg-slate-900/90 p-2.5 border border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">{auth.user.name}</p>
                  <p className="truncate text-[11px] text-amber-400">
                    {ROLE_DISPLAY_NAMES[auth.user.role]} · {auth.user.tenantName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Encerrar sessão"
                  aria-label="Sair"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          <div>
            <p className="font-medium text-slate-300">
              {!isHydrated
                ? 'Carregando dados...'
                : isSaving
                  ? 'Salvando alterações...'
                  : persistenceMode === 'postgres-api'
                    ? `Sincronizado no servidor${savedTimeLabel ? ` às ${savedTimeLabel}` : ''}`
                    : `Salvo neste navegador${savedTimeLabel ? ` às ${savedTimeLabel}` : ''}`}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Motor quantitativo: Fase 6 (Pendente)
            </p>
          </div>
        </div>
      </aside>

      {/* Cabeçalho mobile / tablet */}
      <header className="no-print sticky top-0 z-30 flex w-full max-w-full items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-4 sm:py-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Abrir menu de navegação"
            aria-expanded={drawerOpen}
            aria-controls="mobile-nav-drawer"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-950">MiseFlow</p>
            <p className="hidden truncate text-xs text-slate-500 sm:block">Gestão Operacional</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {persistenceMode === 'postgres-api' && auth.user ? (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer sm:px-3"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sair</span>
            </button>
          ) : null}
          {canAccessModule('events_write') ? (
            <Link
              href="/eventos/novo"
              className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 sm:px-3.5 sm:text-sm"
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Novo evento</span>
            </Link>
          ) : null}
        </div>
      </header>

      {/* Drawer nativo <dialog> para mobile (modern-web-guidance: navigation-drawer + dialog) */}
      <dialog
        id="mobile-nav-drawer"
        ref={drawerRef}
        aria-label="Menu de navegação"
        onCancel={(e) => {
          e.preventDefault();
          setDrawerOpen(false);
        }}
        onClick={(e) => {
          const dialog = drawerRef.current;
          if (!dialog) return;
          if (e.target === dialog) setDrawerOpen(false);
        }}
        className="no-print m-0 h-dvh max-h-none w-[min(20rem,85dvw)] max-w-none border-0 bg-slate-950 p-0 text-white"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-base font-bold">MiseFlow</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fechar menu"
              autoFocus
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="Menu móvel" className="flex-1 overflow-y-auto px-3 py-4">
            {renderNavLinks(true)}
          </nav>
        </div>
      </dialog>

      {/* Área principal */}
      <main id="main-content" className="flex-1 min-w-0 w-full">
        <div className="mx-auto w-full min-w-0 max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
          {!isHydrated || isRedirectingToAuth ? (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-slate-600"
            >
              <Loader2 className="h-7 w-7 animate-spin text-amber-600" aria-hidden="true" />
              <p className="text-sm font-medium">
                {isRedirectingToAuth
                  ? 'Verificando sessão...'
                  : 'Carregando dados do servidor...'}
              </p>
            </div>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  );
}
