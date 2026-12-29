'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export type SalaTheme = 'dark' | 'light';

const STORAGE_KEY = 'sala_theme';

function readInitialTheme(): SalaTheme {
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  }
  return 'dark';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<SalaTheme>('dark');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTheme(readInitialTheme());
    setMounted(true);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: SalaTheme = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    if (next === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    setTheme(next);
  }, [theme]);

  const isDark = mounted ? theme === 'dark' : true;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
      aria-label={isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200"
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-400" />
          <span className="hidden sm:inline">Claro</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-slate-600" />
          <span className="hidden sm:inline">Escuro</span>
        </>
      )}
    </button>
  );
}
