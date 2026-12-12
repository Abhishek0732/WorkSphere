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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-slate-50">
      <Navbar onOpenMobileMenu={() => setMobileNavOpen(true)} />
      <div className="flex flex-1 min-w-0 lg:min-h-0 lg:overflow-hidden">
        <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-6 lg:min-h-0 lg:overflow-y-auto app-scroll flex flex-col">
          <div className="w-full max-w-7xl mx-auto lg:flex-1 lg:min-h-0 flex flex-col">
            <Outlet />
          </div>
        </main>
      </div>
      <AiAssistantWidget />
    </div>
  );
};
