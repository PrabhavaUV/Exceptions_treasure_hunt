import {
  Activity,
  Database,
  ExternalLink,
  Menu,
  Radio,
  RefreshCw,
  Ticket,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useSocket } from '../context/SocketContext';

const EVENT_STATUS_STYLES = {
  waiting: 'bg-slate-700 text-slate-100 border-slate-600',
  live: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  paused: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  ended: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
};

export default function ConnectivityBar({ onToggleSidebar }) {
  const { socketStatus, connectedSockets, health, refreshHealth } = useSocket();
  const [refreshing, setRefreshing] = useState(false);

  async function handleRefresh() {
    setRefreshing(true);
    await refreshHealth();
    setTimeout(() => setRefreshing(false), 300);
  }

  const eventStatus = (health.eventStatus || 'waiting').toLowerCase();
  const statusStyle = EVENT_STATUS_STYLES[eventStatus] || EVENT_STATUS_STYLES.waiting;

  const socketBadge =
    socketStatus === 'connected'
      ? {
          dot: 'bg-emerald-400',
          pill: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40',
          label: 'Socket: Connected',
        }
      : socketStatus === 'reconnecting'
        ? {
            dot: 'bg-amber-400 animate-pulse',
            pill: 'bg-amber-500/15 text-amber-200 border-amber-400/40',
            label: 'Socket: Reconnecting',
          }
        : {
            dot: 'bg-rose-400',
            pill: 'bg-rose-500/15 text-rose-200 border-rose-400/40',
            label: 'Socket: Disconnected',
          };

  return (
    <header className="no-print sticky top-0 z-30 border-b border-dm-gold/30 bg-dm-navy-dark text-white shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3">
          {onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Toggle navigation menu"
              className="rounded-md border border-white/15 p-1.5 text-slate-200 hover:bg-white/10 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-dm-gold/60 bg-gradient-to-br from-dm-gold-bright to-dm-gold text-dm-navy-dark shadow-sm">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-wide text-dm-gold-bright sm:text-base">
                {health.eventName || 'The Golden Ticket'}
              </span>
              <span className="hidden rounded border border-dm-gold/40 bg-dm-gold/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-dm-gold-bright sm:inline-block">
                CONFIDENTIAL
              </span>
            </div>
            <p className="text-[11px] text-slate-300">Dunder Mifflin Regional Management</p>
          </div>
        </div>

        {/* Live Telemetry Pills & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* API Server */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              health.apiOnline
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>API: {health.apiOnline ? 'Online' : 'Offline'}</span>
          </span>

          {/* MongoDB */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              health.dbStatus === 'connected'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>MongoDB: {health.dbStatus === 'connected' ? 'Connected' : 'Disconnected'}</span>
          </span>

          {/* Socket.IO + Clients */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${socketBadge.pill}`}
          >
            <span className={`h-2 w-2 rounded-full ${socketBadge.dot}`} />
            <Radio className="h-3.5 w-3.5" />
            <span>{socketBadge.label}</span>
            <span className="ml-1 inline-flex items-center gap-1 rounded bg-black/25 px-1.5 py-0.5 font-mono text-[11px] text-white">
              <Users className="h-3 w-3" />
              {connectedSockets}
            </span>
          </span>

          {/* Global Event Status */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider ${statusStyle}`}
          >
            {eventStatus === 'live' && (
              <span className="h-2 w-2 animate-ping rounded-full bg-emerald-400" />
            )}
            Event: {eventStatus}
          </span>

          {/* Manual Health Refresh */}
          <button
            type="button"
            onClick={handleRefresh}
            title="Refresh health telemetry"
            className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-200 transition hover:bg-white/15"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* Projector Leaderboard Launcher */}
          <a
            href="/leaderboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-dm-gold/60 bg-dm-gold px-3 py-1.5 text-xs font-bold text-dm-navy-dark shadow-sm transition hover:bg-dm-gold-bright"
          >
            <span>Open Leaderboard</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </header>
  );
}
