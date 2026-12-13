import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import { MiseFlowProvider } from '@/components/MiseFlowProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'MiseFlow — Gestão Operacional de Eventos Gastronômicos',
  description:
    'Plataforma integrada para gestão de eventos, cardápios, fichas operacionais e consolidado diário de cozinha.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-950 font-sans">
        <MiseFlowProvider>
          <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
            <AppShell>{children}</AppShell>
          </Suspense>
        </MiseFlowProvider>
      </body>
    </html>
  );
}
