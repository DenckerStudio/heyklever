"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';

export type DashboardView =
  | 'notebook'
  | 'overview'
  | 'team'
  | 'assets'
  | 'billing'
  | 'analytics'
  | 'settings'
  | 'docs'
  | 'public-docs'
  | 'features'
  | 'chat'
  | 'train-ai'
  | 'knowledge'
  | 'client-desks'
  | 'welcome';

export type KnowledgeTab = 'sources' | 'library' | 'health' | 'prepare' | 'create';

const pathToView: Record<string, DashboardView> = {
  '/dashboard': 'notebook',
  '/dashboard/overview': 'overview',
  '/dashboard/team': 'team',
  '/dashboard/assets': 'overview',
  '/dashboard/billing': 'billing',
  '/dashboard/analytics': 'analytics',
  '/dashboard/settings': 'settings',
  '/dashboard/docs': 'docs',
  '/dashboard/public-docs': 'public-docs',
  '/dashboard/features': 'features',
  '/dashboard/chat': 'chat',
  '/dashboard/train-ai': 'knowledge',
  '/dashboard/knowledge': 'knowledge',
  '/dashboard/client-desks': 'client-desks',
  '/dashboard/welcome': 'welcome',
};

const viewToPath: Record<DashboardView, string> = {
  'notebook': '/dashboard',
  'overview': '/dashboard/overview',
  'team': '/dashboard/team',
  'assets': '/dashboard/overview',
  'billing': '/dashboard/billing',
  'analytics': '/dashboard/analytics',
  'settings': '/dashboard/settings',
  'docs': '/dashboard/docs',
  'public-docs': '/dashboard/public-docs',
  'features': '/dashboard/features',
  'chat': '/dashboard/chat',
  'train-ai': '/dashboard/knowledge/create',
  'knowledge': '/dashboard/knowledge',
  'client-desks': '/dashboard/client-desks',
  'welcome': '/dashboard/welcome',
};

export function viewFromPath(pathname: string): DashboardView {
  if (pathname.startsWith('/dashboard/client-desks')) {
    return 'client-desks';
  }
  if (pathname.startsWith('/dashboard/knowledge') || pathname.startsWith('/dashboard/train-ai')) {
    return 'knowledge';
  }
  if (pathname.startsWith('/dashboard/assets')) {
    return 'overview';
  }
  return pathToView[pathname] || 'notebook';
}

export function knowledgeTabFromPath(pathname: string): KnowledgeTab {
  if (pathname.includes('/create') || pathname.startsWith('/dashboard/train-ai')) return 'create';
  if (pathname.includes('/library')) return 'library';
  if (pathname.includes('/health')) return 'health';
  if (pathname.includes('/prepare')) return 'prepare';
  return 'sources';
}

export function knowledgeTabToPath(tab: KnowledgeTab): string {
  switch (tab) {
    case 'sources':
      return '/dashboard/knowledge';
    case 'library':
      return '/dashboard/knowledge/library';
    case 'health':
      return '/dashboard/knowledge/health';
    case 'prepare':
      return '/dashboard/knowledge/prepare';
    case 'create':
      return '/dashboard/knowledge/create';
    default: {
      const _exhaustive: never = tab;
      return _exhaustive;
    }
  }
}

interface DashboardViewContextValue {
  currentView: DashboardView;
  setView: (view: DashboardView) => void;
  navigateTo: (view: DashboardView) => void;
  isTransitioning: boolean;
}

const DashboardViewContext = createContext<DashboardViewContextValue | null>(null);

export function DashboardViewProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [currentView, setCurrentView] = useState<DashboardView>(() => {
    return viewFromPath(pathname);
  });
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (currentView && typeof window !== 'undefined') {
      try { localStorage.setItem('klever_last_view', currentView); } catch {}
    }
  }, [currentView]);

  useEffect(() => {
    const view = viewFromPath(pathname);
    if (view !== currentView) {
      setCurrentView(view);
    }
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const navigateTo = useCallback((view: DashboardView) => {
    if (view === currentView && view !== 'knowledge') return;

    setIsTransitioning(true);
    setCurrentView(view);

    const newPath = viewToPath[view];
    router.push(newPath);

    setTimeout(() => {
      setIsTransitioning(false);
    }, 50);
  }, [currentView, router]);

  const setView = useCallback((view: DashboardView) => {
    setCurrentView(view);
  }, []);

  const value = useMemo(() => ({
    currentView,
    setView,
    navigateTo,
    isTransitioning,
  }), [currentView, setView, navigateTo, isTransitioning]);

  return (
    <DashboardViewContext.Provider value={value}>
      {children}
    </DashboardViewContext.Provider>
  );
}

export function useDashboardView() {
  const context = useContext(DashboardViewContext);
  if (!context) {
    throw new Error('useDashboardView must be used within a DashboardViewProvider');
  }
  return context;
}

export function useDashboardNavigation() {
  const { navigateTo, currentView } = useDashboardView();

  const isActive = useCallback((view: DashboardView) => {
    return currentView === view;
  }, [currentView]);

  return { navigateTo, isActive, currentView };
}
