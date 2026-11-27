'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  ClipboardList,
  Grid3X3,
  Settings,
  Upload,
} from 'lucide-react';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Mapa de Aula', icon: Grid3X3 },
  { href: '/importar/', label: 'Importar Sheets', icon: Upload },
  { href: '/configuracoes/', label: 'Configurações', icon: Settings },
  { href: '/faltas/', label: 'Faltas e Reposições', icon: ClipboardList, badge: 'Fase 2' },
  { href: '/dashboard/', label: 'Dashboard e Alertas', icon: BarChart3, badge: 'Fase 3' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/' || pathname === '';
    return pathname.startsWith(href.replace(/\/$/, ''));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-microlins-blue text-xs font-bold tracking-tight text-white">
                ML
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold text-slate-900">Gestão Sala de Aula</div>
                <div className="text-[11px] font-medium text-slate-500">Microlins Potirendaba</div>
              </div>
            </Link>

            <nav className="flex items-center gap-1 overflow-x-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-microlins-blue text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                    {item.badge && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-4">{children}</main>
    </div>
  );
}
