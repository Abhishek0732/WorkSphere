import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { AiAssistantWidget } from '../features/ai/AiAssistantWidget';

export const Layout: React.FC = () => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar onOpenMobileMenu={() => setMobileNavOpen(true)} />
      <div className="flex flex-1 min-w-0">
        <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl w-full">
          <Outlet />
        </main>
      </div>
      <AiAssistantWidget />
    </div>
  );
};
