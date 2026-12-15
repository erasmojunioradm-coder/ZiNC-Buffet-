import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

export interface AppLayoutProps {
  children: ReactNode;
  hasCompanyConfigured?: boolean;
}

export function AppLayout({ children, hasCompanyConfigured }: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [badges, setBadges] = useState({
    upcomingEvents: 0,
    pendingContracts: 0,
    approvals: 0,
  });
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let active = true;
    apiFetch<{ upcomingEvents: number; pendingContracts: number; approvals: number }>(
      '/api/v1/events/summary-badges',
    )
      .then((res) => {
        if (active) setBadges(res);
      })
      .catch(() => {
        // Silencioso quando não autenticado ou offline
      });
    return () => {
      active = false;
    };
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        navigate('/');
      } else if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        navigate('/?aba=onde-fica');
      }
    };
    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [navigate]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F4F7FA] text-[#0B1E38] dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        hasCompanyConfigured={hasCompanyConfigured}
      />

      <div className="flex min-h-0 w-full flex-1 overflow-hidden">
        <Sidebar
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          badges={badges}
        />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-4">
          {children}
        </main>
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
