import { Crown, Eye, EyeOff, Megaphone, Ticket, Trophy } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DundieToast from '../components/DundieToast';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';

const EVENT_PILL = {
  waiting: 'border-slate-500 bg-slate-800 text-slate-200',
  live: 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200',
  paused: 'border-amber-400/60 bg-amber-500/20 text-amber-200',
  ended: 'border-rose-400/60 bg-rose-500/20 text-rose-200',
};

function getRankStyle(rank) {
  if (rank === 1) {
    return {
      card: 'border-dm-gold-bright/90 bg-gradient-to-r from-dm-navy via-dm-navy-light/90 to-dm-navy shadow-[0_0_30px_rgba(245,197,66,0.2)]',
      badge: 'bg-gradient-to-br from-dm-gold-bright to-dm-gold text-dm-navy-dark ring-2 ring-dm-gold-bright/50',
      score: 'text-dm-gold-bright',
    };
  }
  if (rank === 2) {
    return {
      card: 'border-slate-300/60 bg-dm-navy/95',
      badge: 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900',
      score: 'text-slate-100',
    };
  }
  if (rank === 3) {
    return {
      card: 'border-amber-600/70 bg-dm-navy/90',
      badge: 'bg-gradient-to-br from-amber-500 to-amber-700 text-white',
      score: 'text-amber-300',
    };
  }
  return {
    card: 'border-white/10 bg-dm-navy/75',
    badge: 'bg-slate-800 text-slate-200 border border-white/15',
    score: 'text-white',
  };
}

export default function LeaderboardPage() {
  const { socket, socketStatus, joinRoom } = useSocket();
  const [searchParams] = useSearchParams();

  const [includeTest, setIncludeTest] = useState(
    () => searchParams.get('includeTest') !== 'false'
  );
  const [eventName, setEventName] = useState('The Golden Ticket');
  const [eventTagline, setEventTagline] = useState(
    "This time it's not a scam, it's a surprise."
  );
  const [eventStatus, setEventStatus] = useState('waiting');
  const [activeAnnouncement, setActiveAnnouncement] = useState({
    message: '',
    active: false,
    sentAt: null,
  });
  const [rankings, setRankings] = useState([]);
  const [loading, setLoading] = useState(true);

  // Queue of Dundie Award milestone overlays (displayed 6 seconds each)
  const [milestoneQueue, setMilestoneQueue] = useState([]);

  // FLIP animation tracking for smooth rank reordering
  const rowRefs = useRef(new Map());
  const prevTopsRef = useRef(new Map());

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await api.get(`/api/leaderboard?includeTest=${includeTest}`);
      const data = res.data || {};
      setEventName(data.eventName || 'The Golden Ticket');
      setEventTagline(data.eventTagline || "This time it's not a scam, it's a surprise.");
      setEventStatus(data.eventStatus || 'waiting');
      setActiveAnnouncement(
        data.activeAnnouncement || { message: '', active: false, sentAt: null }
      );
      setRankings(data.rankings || []);
    } catch {
      // Retain last rendered standings on temporary network hiccup
    } finally {
      setLoading(false);
    }
  }, [includeTest]);

  useEffect(() => {
    joinRoom('leaderboard');
  }, [joinRoom]);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot]);

  useEffect(() => {
    function handleLeaderboardUpdate(payload) {
      if (!payload) return;
      if (includeTest && Array.isArray(payload.allRankings)) {
        setRankings(payload.allRankings);
      } else if (Array.isArray(payload.rankings)) {
        setRankings(payload.rankings);
      }
    }

    function handleGameStatus(payload) {
      if (payload?.eventStatus) setEventStatus(payload.eventStatus);
      if (payload?.eventName) setEventName(payload.eventName);
      if (payload?.eventTagline !== undefined) setEventTagline(payload.eventTagline);
    }

    function handleAnnouncement(payload) {
      if (!payload) return;
      setActiveAnnouncement({
        message: payload.message || '',
        active: Boolean(payload.active),
        sentAt: payload.sentAt || null,
      });
    }

    function handleRoundStatusChanged() {
      fetchSnapshot();
    }

    function handleMilestone(payload) {
      if (!payload) return;
      setMilestoneQueue((prev) => [...prev, payload]);
    }

    function handleReconnect() {
      fetchSnapshot();
    }

    socket.on('leaderboard:update', handleLeaderboardUpdate);
    socket.on('game:statusChanged', handleGameStatus);
    socket.on('game:announcement', handleAnnouncement);
    socket.on('round:statusChanged', handleRoundStatusChanged);
    socket.on('event:milestone', handleMilestone);
    socket.on('connect', handleReconnect);

    return () => {
      socket.off('leaderboard:update', handleLeaderboardUpdate);
      socket.off('game:statusChanged', handleGameStatus);
      socket.off('game:announcement', handleAnnouncement);
      socket.off('round:statusChanged', handleRoundStatusChanged);
      socket.off('event:milestone', handleMilestone);
      socket.off('connect', handleReconnect);
    };
  }, [socket, includeTest, fetchSnapshot]);

  // Auto-dismiss active Dundie Toast after 6 seconds
  const currentMilestone = milestoneQueue[0] || null;
  useEffect(() => {
    if (!currentMilestone) return;
    const timer = setTimeout(() => {
      setMilestoneQueue((prev) => prev.slice(1));
    }, 6000);
    return () => clearTimeout(timer);
  }, [currentMilestone]);

  // Smooth FLIP layout animation whenever rankings reorder
  useLayoutEffect(() => {
    const nextTops = new Map();

    for (const team of rankings) {
      const el = rowRefs.current.get(team.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      nextTops.set(team.id, rect.top);

      const prevTop = prevTopsRef.current.get(team.id);
      if (prevTop !== undefined) {
        const deltaY = prevTop - rect.top;
        if (Math.abs(deltaY) > 2) {
          el.style.transition = 'none';
          el.style.transform = `translateY(${deltaY}px)`;
          el.getBoundingClientRect(); // force reflow
          el.style.transition = 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)';
          el.style.transform = 'translateY(0)';
        }
      }
    }

    prevTopsRef.current = nextTops;
  }, [rankings]);

  const setRowRef = (teamId) => (el) => {
    if (el) {
      rowRefs.current.set(teamId, el);
    } else {
      rowRefs.current.delete(teamId);
    }
  };

  return (
    <div className="min-h-screen bg-dm-navy-dark text-white">
      <DundieToast
        milestone={currentMilestone}
        onDismiss={() => setMilestoneQueue((prev) => prev.slice(1))}
      />

      {/* Top Projector Header */}
      <header className="border-b border-dm-gold/35 bg-gradient-to-r from-dm-navy-dark via-dm-navy to-dm-navy-dark px-6 py-6 shadow-xl lg:px-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-dm-gold-bright bg-gradient-to-br from-dm-gold-bright to-dm-gold text-dm-navy-dark shadow-lg">
              <Ticket className="h-9 w-9" />
            </div>
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.28em] text-dm-gold">
                {eventName} — Live Standings
              </p>
              <h1 className="text-3xl font-black tracking-tight text-dm-gold-bright sm:text-5xl">
                THE GOLDEN TICKET
              </h1>
              <p className="mt-1 text-base italic text-slate-300 sm:text-lg">
                &ldquo;{eventTagline}&rdquo;
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Live Event Status Pill */}
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-sm font-extrabold uppercase tracking-widest ${
                EVENT_PILL[eventStatus] || EVENT_PILL.waiting
              }`}
            >
              {eventStatus === 'live' && (
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-emerald-400" />
              )}
              <span>{eventStatus}</span>
            </div>

            {/* Subtle Socket Live Indicator */}
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-200">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  socketStatus === 'connected'
                    ? 'bg-emerald-400'
                    : socketStatus === 'reconnecting'
                      ? 'animate-pulse bg-amber-400'
                      : 'bg-rose-400'
                }`}
              />
              <span>{socketStatus === 'connected' ? 'LIVE SYNC' : socketStatus.toUpperCase()}</span>
            </div>

            {/* Subtle Test-Team Filter Toggle */}
            <button
              type="button"
              onClick={() => setIncludeTest((prev) => !prev)}
              title="Toggle visibility of Simulator test teams"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/10"
            >
              {includeTest ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{includeTest ? 'Test Teams: Shown' : 'Test Teams: Hidden'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Active Announcement Banner */}
      {activeAnnouncement?.active && activeAnnouncement?.message && (
        <div className="border-b-2 border-dm-gold-bright bg-gradient-to-r from-dm-gold via-dm-gold-bright to-dm-gold px-6 py-3.5 text-dm-navy-dark shadow-lg">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 text-center">
            <Megaphone className="h-6 w-6 shrink-0 animate-bounce" />
            <p className="text-xl font-black tracking-tight sm:text-2xl">
              {activeAnnouncement.message}
            </p>
          </div>
        </div>
      )}

      {/* Standings Grid */}
      <main className="mx-auto max-w-7xl px-6 py-8 lg:px-12">
        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-dm-navy/60 p-16 text-center text-2xl font-semibold text-slate-300">
            Loading live standings...
          </div>
        ) : rankings.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-dm-gold/30 bg-dm-navy/50 p-16 text-center">
            <Trophy className="mx-auto h-16 w-16 text-dm-gold/60" />
            <h2 className="mt-4 text-3xl font-extrabold text-dm-gold-bright">
              Waiting for Teams to Enter Scranton
            </h2>
            <p className="mt-2 text-lg text-slate-300">
              Teams will appear here in real time as soon as they register or score Schrute Bucks.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {rankings.map((team) => {
              const rankStyle = getRankStyle(team.rank);
              const isFinished = team.currentRoundNumber > 3;
              const totalInRound = team.totalActiveChallengesInRound || 0;
              const completedInRound = team.completedChallengesInRound || 0;
              const progressPct = isFinished
                ? 100
                : totalInRound > 0
                  ? Math.min(100, Math.round((completedInRound / totalInRound) * 100))
                  : 0;

              return (
                <div
                  key={team.id}
                  ref={setRowRef(team.id)}
                  data-team-id={team.id}
                  className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 px-6 py-5 transition-colors ${rankStyle.card} ${
                    team.status === 'eliminated' ? 'opacity-65' : ''
                  }`}
                >
                  {/* Rank + Team Name */}
                  <div className="flex min-w-[260px] flex-1 items-center gap-5">
                    <div
                      className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl font-mono text-2xl font-black shadow-md sm:h-20 sm:w-20 sm:text-3xl ${rankStyle.badge}`}
                    >
                      {team.rank === 1 ? (
                        <div className="flex flex-col items-center leading-none">
                          <Crown className="mb-0.5 h-5 w-5" />
                          <span>#1</span>
                        </div>
                      ) : (
                        `#${team.rank}`
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="truncate text-2xl font-black tracking-tight text-white sm:text-4xl">
                          {team.teamName}
                        </h2>
                        {team.isTestTeam && (
                          <span className="rounded-lg border border-purple-400/50 bg-purple-500/20 px-2.5 py-0.5 font-mono text-xs font-bold uppercase text-purple-200">
                            TEST
                          </span>
                        )}
                        {team.status === 'eliminated' && (
                          <span className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-0.5 font-mono text-xs font-bold uppercase text-rose-200">
                            ELIMINATED
                          </span>
                        )}
                      </div>

                      {/* Round Badge & Challenge Progress Bar */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-4">
                        <span className="rounded-lg border border-dm-gold/40 bg-dm-navy-dark/80 px-3 py-1 font-mono text-sm font-bold text-dm-gold-bright">
                          {isFinished
                            ? 'ALL ROUNDS COMPLETE'
                            : `R${team.currentRoundNumber} • ${completedInRound}/${totalInRound || '?'} Solved`}
                        </span>

                        <div className="h-3.5 w-44 overflow-hidden rounded-full border border-white/10 bg-dm-navy-dark sm:w-64">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isFinished
                                ? 'bg-emerald-400'
                                : 'bg-gradient-to-r from-dm-gold to-dm-gold-bright'
                            }`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Schrute Bucks Total */}
                  <div className="text-right">
                    <p
                      className={`font-mono text-4xl font-black tabular-nums leading-none sm:text-5xl ${rankStyle.score}`}
                    >
                      {team.schruteBucks.toLocaleString()}
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold uppercase tracking-[0.2em] text-slate-300">
                      Schrute Bucks
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
