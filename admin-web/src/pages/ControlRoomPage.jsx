import {
  AlertCircle,
  Award,
  CheckCircle2,
  Lock,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Power,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';

const EVENT_STATUS_OPTIONS = [
  {
    value: 'waiting',
    label: 'Waiting',
    desc: 'Lobby mode — players wait before kickoff.',
    icon: Power,
    activeCls: 'border-slate-700 bg-slate-800 text-white',
  },
  {
    value: 'live',
    label: 'Live',
    desc: 'Submissions & active rounds are open.',
    icon: PlayCircle,
    activeCls: 'border-emerald-600 bg-emerald-600 text-white',
  },
  {
    value: 'paused',
    label: 'Paused',
    desc: 'Freeze submissions temporarily mid-event.',
    icon: PauseCircle,
    activeCls: 'border-amber-500 bg-amber-500 text-dm-navy-dark',
  },
  {
    value: 'ended',
    label: 'Ended',
    desc: 'Lock all play and freeze final standings.',
    icon: ShieldAlert,
    activeCls: 'border-rose-600 bg-rose-600 text-white',
  },
];

const DUNDIE_PRESETS = [
  {
    title: 'Fine Work Award',
    subtitle: 'Outstanding hustle on the Scranton floor!',
  },
  {
    title: 'Bushiest Beaver Award',
    subtitle: 'Relentless clue-hunting precision!',
  },
  {
    title: 'Whitest Sneakers Award',
    subtitle: 'Fastest sprint between QR stations!',
  },
];

export default function ControlRoomPage() {
  const { isSuperAdmin } = useAuth();
  const { socket, refreshHealth } = useSocket();

  const [gameState, setGameState] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Confirmation modal for risky gameStatus changes (live / ended)
  const [pendingEventStatus, setPendingEventStatus] = useState(null);

  // Announcement form
  const [announcementMsg, setAnnouncementMsg] = useState('');

  // Dundie milestone form
  const [dundieTitle, setDundieTitle] = useState('');
  const [dundieSubtitle, setDundieSubtitle] = useState('');
  const [dundieTeam, setDundieTeam] = useState('');
  const [recentMilestones, setRecentMilestones] = useState([]);

  // Qualification feedback
  const [qualConfirmRound, setQualConfirmRound] = useState(null);
  const [qualLimitInput, setQualLimitInput] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [gsRes, roundsRes] = await Promise.all([
        api.get('/api/admin/game-state'),
        api.get('/api/admin/rounds'),
      ]);
      setGameState(gsRes.data.gameState);
      setRounds(roundsRes.data.rounds || []);
      if (gsRes.data.gameState?.activeAnnouncement?.message) {
        setAnnouncementMsg(gsRes.data.gameState.activeAnnouncement.message);
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load Control Room data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const refreshAll = () => fetchData();
    const handleMilestone = (payload) => {
      setRecentMilestones((prev) => [payload, ...prev].slice(0, 6));
    };

    socket.on('game:statusChanged', refreshAll);
    socket.on('game:announcement', refreshAll);
    socket.on('round:statusChanged', refreshAll);
    socket.on('rounds:updated', refreshAll);
    socket.on('leaderboard:update', refreshAll);
    socket.on('event:milestone', handleMilestone);

    return () => {
      socket.off('game:statusChanged', refreshAll);
      socket.off('game:announcement', refreshAll);
      socket.off('round:statusChanged', refreshAll);
      socket.off('rounds:updated', refreshAll);
      socket.off('leaderboard:update', refreshAll);
      socket.off('event:milestone', handleMilestone);
    };
  }, [socket, fetchData]);

  async function applyEventStatus(nextStatus) {
    if (!isSuperAdmin) return;
    setError('');
    try {
      const res = await api.patch('/api/admin/game-state', { eventStatus: nextStatus });
      setGameState(res.data.gameState);
      setPendingEventStatus(null);
      await refreshHealth();
      showToast(`Global event status set to ${nextStatus.toUpperCase()}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update event status');
    }
  }

  function handleSelectEventStatus(nextStatus) {
    if (!isSuperAdmin || gameState?.eventStatus === nextStatus) return;
    if (nextStatus === 'live' || nextStatus === 'ended') {
      setPendingEventStatus(nextStatus);
    } else {
      applyEventStatus(nextStatus);
    }
  }

  async function handleRoundStatus(round, nextStatus) {
    if (!isSuperAdmin) return;
    setError('');
    try {
      await api.patch(`/api/admin/rounds/${round.id}`, { status: nextStatus });
      await fetchData();
      showToast(`Round ${round.roundNumber} set to ${nextStatus.toUpperCase()}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update round gate');
    }
  }

  async function handleApplyQualification(e) {
    e.preventDefault();
    if (!qualConfirmRound || !isSuperAdmin) return;
    setError('');
    try {
      const res = await api.post(`/api/admin/rounds/${qualConfirmRound.id}/apply-qualification`, {
        qualificationLimit: Number(qualLimitInput),
      });
      setQualConfirmRound(null);
      await fetchData();
      showToast(
        `Qualification applied: ${res.data.qualifiedCount} qualified, ${res.data.eliminatedCount} eliminated`
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to apply qualification');
    }
  }

  async function handleSendAnnouncement(e) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setError('');
    try {
      const res = await api.post('/api/admin/announcements', {
        message: announcementMsg.trim(),
        active: true,
      });
      setGameState(res.data.gameState);
      showToast('Announcement broadcasted live');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send announcement');
    }
  }

  async function handleClearAnnouncement() {
    if (!isSuperAdmin) return;
    setError('');
    try {
      const res = await api.post('/api/admin/announcements', {
        message: '',
        active: false,
      });
      setGameState(res.data.gameState);
      setAnnouncementMsg('');
      showToast('Active announcement cleared');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to clear announcement');
    }
  }

  async function handleTriggerDundie(e) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setError('');
    try {
      await api.post('/api/admin/milestones/trigger', {
        title: dundieTitle.trim(),
        subtitle: dundieSubtitle.trim(),
        teamName: dundieTeam.trim(),
      });
      setDundieTitle('');
      setDundieSubtitle('');
      setDundieTeam('');
      showToast('Dundie Award toast sent to Leaderboard!');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to trigger Dundie toast');
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Control Room...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-dm-navy">Control Room</h1>
          <p className="text-sm text-slate-600">
            Live event master switches, round gate controls, announcements, and Dundie milestones.
          </p>
        </div>

        {toast && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 shadow-sm">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toast}</span>
          </div>
        )}
      </div>

      {!isSuperAdmin && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-700">
          <Lock className="h-4 w-4 shrink-0 text-slate-500" />
          <span>Volunteer Mode: Game switches and broadcasts require Super Admin privileges.</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Global Event Gate */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-dm-navy">Global Game State</h2>
            <p className="text-xs text-slate-500">
              Player submissions are only accepted when global status is <strong>LIVE</strong>.
            </p>
          </div>
          <span className="rounded-full border border-dm-navy/20 bg-slate-100 px-3 py-1 font-mono text-xs font-bold uppercase text-dm-navy">
            Current: {gameState?.eventStatus || 'waiting'}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {EVENT_STATUS_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = gameState?.eventStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => handleSelectEventStatus(opt.value)}
                className={`flex flex-col items-start rounded-xl border p-4 text-left transition ${
                  selected
                    ? `${opt.activeCls} shadow-md`
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-dm-navy/40 hover:bg-white'
                } ${!isSuperAdmin ? 'cursor-not-allowed opacity-70' : ''}`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <Icon className="h-5 w-5" />
                  <span>{opt.label}</span>
                </div>
                <p
                  className={`mt-1.5 text-xs ${
                    selected ? 'opacity-90' : 'text-slate-500'
                  }`}
                >
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Round Gates & Top-N Qualification */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-lg font-extrabold text-dm-navy">3-Round Gate Controls</h2>
          <p className="text-xs text-slate-500">
            Unlock each round when teams should advance out of the Break Room lobby.
          </p>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {rounds.map((r) => (
            <div
              key={r.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase text-dm-gold">
                    Round {r.roundNumber}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {r.challenges?.length || 0} clues • {r.teamCount || 0} teams
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-dm-navy">{r.title}</h3>

                <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  {['locked', 'active', 'completed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={!isSuperAdmin}
                      onClick={() => handleRoundStatus(r, st)}
                      className={`rounded-md py-1.5 font-mono text-[11px] font-bold uppercase transition ${
                        r.status === st
                          ? st === 'active'
                            ? 'bg-emerald-600 text-white'
                            : st === 'completed'
                              ? 'bg-dm-gold text-dm-navy-dark'
                              : 'bg-dm-navy text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      } ${!isSuperAdmin ? 'cursor-not-allowed opacity-70' : ''}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {isSuperAdmin && (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Cutoff:</span>
                    <span className="font-mono font-bold text-dm-navy">
                      {r.qualificationLimit ? `Top ${r.qualificationLimit}` : 'All Teams'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQualConfirmRound(r);
                      setQualLimitInput(r.qualificationLimit ? String(r.qualificationLimit) : '10');
                    }}
                    className="mt-2 w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    Apply Top-N Qualification
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Announcements & Dundie Milestones */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Announcement Banner */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Megaphone className="h-5 w-5 text-dm-navy" />
            <h2 className="text-base font-extrabold text-dm-navy">Broadcast Announcement</h2>
          </div>

          {gameState?.activeAnnouncement?.active && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-dm-gold bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <div>
                <span className="font-bold uppercase">Live Banner: </span>
                <span>{gameState.activeAnnouncement.message}</span>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleClearAnnouncement}
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-300 bg-white px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          )}

          <form onSubmit={handleSendAnnouncement} className="mt-4 space-y-3">
            <textarea
              rows={3}
              disabled={!isSuperAdmin}
              value={announcementMsg}
              onChange={(e) => setAnnouncementMsg(e.target.value)}
              placeholder="e.g., Attention Scranton branch: Round 2 opens in 3 minutes!"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
            />
            {isSuperAdmin && (
              <div className="flex justify-end gap-2">
                {gameState?.activeAnnouncement?.active && (
                  <button
                    type="button"
                    onClick={handleClearAnnouncement}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Clear Banner
                  </button>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white hover:bg-dm-navy-light"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Broadcast Banner</span>
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Manual Dundie Milestone Toast */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Award className="h-5 w-5 text-dm-gold" />
            <h2 className="text-base font-extrabold text-dm-navy">
              Send Dundie Milestone Toast
            </h2>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {DUNDIE_PRESETS.map((preset) => (
              <button
                key={preset.title}
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => {
                  setDundieTitle(preset.title);
                  setDundieSubtitle(preset.subtitle);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-dm-gold/50 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" />
                <span>{preset.title}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleTriggerDundie} className="mt-4 space-y-3">
            <input
              type="text"
              required
              disabled={!isSuperAdmin}
              value={dundieTitle}
              onChange={(e) => setDundieTitle(e.target.value)}
              placeholder="Award Title (e.g., Bushiest Beaver Award)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={dundieSubtitle}
                onChange={(e) => setDundieSubtitle(e.target.value)}
                placeholder="Subtitle (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={dundieTeam}
                onChange={(e) => setDundieTeam(e.target.value)}
                placeholder="Team Name (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>

            {isSuperAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dm-gold/60 bg-dm-gold px-4 py-2 text-xs font-bold text-dm-navy-dark shadow-sm hover:bg-dm-gold-bright"
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>Send Dundie Toast</span>
                </button>
              </div>
            )}
          </form>

          {recentMilestones.length > 0 && (
            <div className="mt-4 border-t border-slate-200 pt-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Recent Broadcasted Dundies
              </p>
              <ul className="mt-2 space-y-1.5">
                {recentMilestones.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-1.5 text-xs text-slate-800"
                  >
                    <strong>{m.title}</strong>
                    {m.teamName ? ` • ${m.teamName}` : ''}
                    {m.subtitle ? ` — ${m.subtitle}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Confirmation Dialog for Live / Ended Event Status */}
      {pendingEventStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-dm-gold/50 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-dm-navy">
              Switch Event to {pendingEventStatus.toUpperCase()}?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {pendingEventStatus === 'live'
                ? 'Teams in active rounds will immediately be able to scan QRs and submit answers.'
                : 'This will immediately lock all player submissions and mark the event as ended.'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingEventStatus(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => applyEventStatus(pendingEventStatus)}
                className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
                  pendingEventStatus === 'live'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                Confirm {pendingEventStatus.toUpperCase()}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-N Qualification Modal */}
      {qualConfirmRound && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-dm-navy">
              Apply Top-N Qualification (Round {qualConfirmRound.roundNumber})
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              Active teams ranked outside the top N on the current leaderboard will be marked{' '}
              <code className="font-mono font-bold">eliminated</code>.
            </p>
            <form onSubmit={handleApplyQualification} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Keep Top N Active Teams
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={qualLimitInput}
                  onChange={(e) => setQualLimitInput(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQualConfirmRound(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Apply Qualification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
