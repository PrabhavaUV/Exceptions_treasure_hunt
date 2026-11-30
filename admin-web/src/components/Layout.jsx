import {
  Layers,
  LogOut,
  QrCode,
  Radio,
  ShieldCheck,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import ConnectivityBar from './ConnectivityBar';

const NAV_ITEMS = [
  { to: '/admin/rounds', label: 'Rounds & Clues', icon: Layers },
  { to: '/admin/qr-studio', label: 'QR Studio', icon: QrCode },
  { to: '/admin/teams', label: 'Teams', icon: Users },
  { to: '/admin/control', label: 'Control Room', icon: Radio },
  { to: '/admin/simulator', label: 'Player Simulator', icon: Terminal },
];

export default function Layout() {
  const { user, isSuperAdmin, logout } = useAuth();
  const { joinRoom } = useSocket();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    joinRoom('admin');
  }, [joinRoom]);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
            Navigation
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-2 px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Branch Operations
        </p>
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'border-l-4 border-dm-gold bg-dm-navy text-white shadow-sm'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-dm-navy'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Signed-in Admin Card */}
      <div className="border-t border-slate-200 bg-slate-50 p-4">
        <div className="mb-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-dm-navy" />
            <span className="truncate text-sm font-semibold text-slate-900">
              {user?.name || 'Admin'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-500">{user?.email}</p>
          <span
            className={`mt-2 inline-block rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
              isSuperAdmin
                ? 'border border-dm-gold/60 bg-amber-50 text-amber-800'
                : 'border border-slate-300 bg-slate-100 text-slate-600'
            }`}
          >
            {isSuperAdmin ? 'Super Admin' : 'Volunteer (Read-Only)'}
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-dm-paper">
      <ConnectivityBar onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />

      <div className="flex flex-1">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="sticky top-[57px] h-[calc(100vh-57px)]">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {sidebarOpen && (
          <div className="no-print fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setSidebarOpen(false)}
            />
            <aside className="relative z-50 w-64 max-w-[80vw] border-r border-slate-200 bg-white shadow-xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
