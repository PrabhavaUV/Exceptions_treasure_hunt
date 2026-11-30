import {
  AlertCircle,
  CheckCircle2,
  Coffee,
  HelpCircle,
  KeyRound,
  Play,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api, { createPlayerApi } from '../lib/api';

const SIM_TOKEN_KEY = 'gt_sim_team_token';

function formatTime() {
  return new Date().toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function SimulatorPage() {
  const { isSuperAdmin } = useAuth();
  const { socket, joinRoom } = useSocket();

  const [teamToken, setTeamToken] = useState(() => sessionStorage.getItem(SIM_TOKEN_KEY) || '');
  const [gameState, setGameState] = useState(null);
  const [adminRounds, setAdminRounds] = useState([]);

  // Manual team login inputs
  const [loginCode, setLoginCode] = useState('');
  const [loginPass, setLoginPass] = useState('');

  // Simulator action inputs
  const [qrInput, setQrInput] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Live HTTP + Socket.IO event log
  const [logs, setLogs] = useState([]);

  const appendLog = useCallback((source, title, status, detail) => {
    setLogs((prev) =>
      [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          time: formatTime(),
          source,
          title,
          status,
          detail,
        },
        ...prev,
      ].slice(0, 60)
    );
  }, []);

  const playerApi = useMemo(() => createPlayerApi(teamToken), [teamToken]);

  const fetchAdminRounds = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/rounds');
      setAdminRounds(res.data.rounds || []);
    } catch {
      // Ignore if unavailable
    }
  }, []);

  const fetchPlayerState = useCallback(
    async (overrideToken) => {
      const activeToken = overrideToken ?? teamToken;
      if (!activeToken) {
        setGameState(null);
        return;
      }

      const client = createPlayerApi(activeToken);
      try {
        const res = await client.get('/api/game/state');
        setGameState(res.data);
        setError('');
        appendLog('HTTP', 'GET /api/game/state', res.status, {
          gateStatus: res.data.gateStatus,
          round: res.data.team?.currentRoundNumber,
          order: res.data.team?.currentChallengeOrder,
          schruteBucks: res.data.team?.schruteBucks,
        });
      } catch (err) {
        const status = err.response?.status || 'ERR';
        const payload = err.response?.data || { error: err.message };
        appendLog('HTTP', 'GET /api/game/state', status, payload);
        if (status === 401 || status === 404) {
          sessionStorage.removeItem(SIM_TOKEN_KEY);
          setTeamToken('');
          setGameState(null);
        } else {
          setError(payload.error || 'Failed to fetch player game state');
        }
      }
    },
    [teamToken, appendLog]
  );

  useEffect(() => {
    joinRoom('players');
    fetchAdminRounds();
  }, [joinRoom, fetchAdminRounds]);

  useEffect(() => {
    if (teamToken) {
      fetchPlayerState(teamToken);
    }
  }, [teamToken, fetchPlayerState]);

  // Listen to real-time Socket.IO events
  useEffect(() => {
    const eventsToWatch = [
      'system:connected',
      'leaderboard:update',
      'round:statusChanged',
      'rounds:updated',
      'game:statusChanged',
      'game:announcement',
      'event:milestone',
    ];

    const handlers = eventsToWatch.map((eventName) => {
      const fn = (payload) => {
        appendLog('SOCKET', eventName, 'EVENT', payload);
        if (eventName === 'round:statusChanged' || eventName === 'game:statusChanged') {
          if (teamToken) fetchPlayerState(teamToken);
          fetchAdminRounds();
        }
        if (eventName === 'rounds:updated') {
          fetchAdminRounds();
        }
      };
      socket.on(eventName, fn);
      return { eventName, fn };
    });

    return () => {
      for (const { eventName, fn } of handlers) {
        socket.off(eventName, fn);
      }
    };
  }, [socket, teamToken, appendLog, fetchPlayerState, fetchAdminRounds]);

  // Organizer helper: gather QR options for quick testing
  const qrCheatOptions = useMemo(() => {
    const currentRoundNum = gameState?.team?.currentRoundNumber;
    const currentChallengeId = gameState?.activeChallenge?.id;

    let activeQr = null;
    let outOfOrderQr = null;

    for (const r of adminRounds) {
      for (const ch of r.challenges || []) {
        if (ch.type !== 'qr_only' && ch.type !== 'qr_then_text') continue;
        if (ch.id === currentChallengeId) {
          activeQr = {
            label: `Correct Active QR (R${r.roundNumber} #${ch.order}: ${ch.title})`,
            token: ch.qrToken,
          };
        } else if (!outOfOrderQr && r.roundNumber >= (currentRoundNum || 1)) {
          outOfOrderQr = {
            label: `Out-of-Order Future QR (R${r.roundNumber} #${ch.order}: ${ch.title})`,
            token: ch.qrToken,
          };
        }
      }
    }

    if (!outOfOrderQr) {
      for (const r of adminRounds) {
        for (const ch of r.challenges || []) {
          if (
            (ch.type === 'qr_only' || ch.type === 'qr_then_text') &&
            ch.id !== currentChallengeId
          ) {
            outOfOrderQr = {
              label: `Other Challenge QR (R${r.roundNumber} #${ch.order}: ${ch.title})`,
              token: ch.qrToken,
            };
            break;
          }
        }
        if (outOfOrderQr) break;
      }
    }

    return { activeQr, outOfOrderQr };
  }, [adminRounds, gameState]);

  // Zero-leak runtime audit on GET /api/game/state activeChallenge
  const zeroLeakAudit = useMemo(() => {
    const ac = gameState?.activeChallenge;
    if (!ac) return null;
    const leakedKeys = ['qrToken', 'acceptedAnswers', 'locationNote'].filter((k) => k in ac);
    if (ac.type === 'qr_then_text' && !ac.qrUnlocked && 'puzzleText' in ac) {
      leakedKeys.push('puzzleText (pre-QR)');
    }
    if (!ac.hintUnlocked && 'hintText' in ac) {
      leakedKeys.push('hintText (locked)');
    }
    return { passed: leakedKeys.length === 0, leakedKeys };
  }, [gameState]);

  async function handleSpawnTestTeam() {
    if (!isSuperAdmin) return;
    setBusy(true);
    setError('');
    try {
      const suffix = Math.floor(1000 + Math.random() * 9000);
      const teamName = `Sim Branch #${suffix}`;
      const teamCode = `SIM${suffix}`;
      const password = 'sim_password_123';

      const createRes = await api.post('/api/admin/teams', {
        teamName,
        teamCode,
        password,
        isTestTeam: true,
      });
      appendLog('HTTP', 'POST /api/admin/teams', createRes.status, {
        teamName,
        teamCode,
        isTestTeam: true,
      });

      const loginRes = await api.post('/api/auth/team/login', { teamCode, password });
      appendLog('HTTP', 'POST /api/auth/team/login', loginRes.status, loginRes.data.team);

      const nextToken = loginRes.data.token;
      sessionStorage.setItem(SIM_TOKEN_KEY, nextToken);
      setTeamToken(nextToken);
    } catch (err) {
      const status = err.response?.status || 'ERR';
      const data = err.response?.data || { error: err.message };
      appendLog('HTTP', 'Spawn Test Team', status, data);
      setError(data.error || 'Failed to spawn test team');
    } finally {
      setBusy(false);
    }
  }

  async function handleManualTeamLogin(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/api/auth/team/login', {
        teamCode: loginCode.trim().toUpperCase(),
        password: loginPass,
      });
      appendLog('HTTP', 'POST /api/auth/team/login', res.status, res.data.team);
      const nextToken = res.data.token;
      sessionStorage.setItem(SIM_TOKEN_KEY, nextToken);
      setTeamToken(nextToken);
      setLoginPass('');
    } catch (err) {
      const status = err.response?.status || 'ERR';
      const data = err.response?.data || { error: err.message };
      appendLog('HTTP', 'POST /api/auth/team/login', status, data);
      setError(data.error || 'Team login failed');
    } finally {
      setBusy(false);
    }
  }

  function handleDisconnectTeam() {
    sessionStorage.removeItem(SIM_TOKEN_KEY);
    setTeamToken('');
    setGameState(null);
    setQrInput('');
    setAnswerInput('');
  }

  async function handleVerifyQr(tokenOverride) {
    const tokenToSend = (tokenOverride ?? qrInput).trim();
    if (!tokenToSend || !teamToken) return;
    setBusy(true);
    setError('');
    try {
      const res = await playerApi.post('/api/game/verify-qr', { qrToken: tokenToSend });
      appendLog('HTTP', 'POST /api/game/verify-qr', res.status, res.data);
      if (res.data?.nextState) {
        setGameState(res.data.nextState);
      } else {
        await fetchPlayerState();
      }
    } catch (err) {
      const status = err.response?.status || 'ERR';
      const data = err.response?.data || { error: err.message };
      appendLog('HTTP', 'POST /api/game/verify-qr', status, data);
      setError(`[${status}] ${data.error || 'QR verification failed'}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDoubleTapTest() {
    const tokenToSend = (qrInput || qrCheatOptions.activeQr?.token || '').trim();
    if (!tokenToSend || !teamToken) {
      setError('Enter or quick-select a QR token to run the duplicate tap test.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        playerApi.post('/api/game/verify-qr', { qrToken: tokenToSend }),
        playerApi.post('/api/game/verify-qr', { qrToken: tokenToSend }),
      ]);
      results.forEach((result, idx) => {
        if (result.status === 'fulfilled') {
          appendLog(
            'HTTP',
            `POST /api/game/verify-qr (Tap #${idx + 1})`,
            result.value.status,
            result.value.data
          );
        } else {
          const st = result.reason?.response?.status || 'ERR';
          const dt = result.reason?.response?.data || { error: result.reason?.message };
          appendLog('HTTP', `POST /api/game/verify-qr (Tap #${idx + 1})`, st, dt);
        }
      });
      await fetchPlayerState();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitAnswer(e) {
    e?.preventDefault();
    if (!answerInput.trim() || !teamToken) return;
    setBusy(true);
    setError('');
    try {
      const res = await playerApi.post('/api/game/submit-answer', {
        answer: answerInput,
      });
      appendLog('HTTP', 'POST /api/game/submit-answer', res.status, res.data);
      setAnswerInput('');
      if (res.data?.nextState) {
        setGameState(res.data.nextState);
      } else {
        await fetchPlayerState();
      }
    } catch (err) {
      const status = err.response?.status || 'ERR';
      const data = err.response?.data || { error: err.message };
      appendLog('HTTP', 'POST /api/game/submit-answer', status, data);
      setError(`[${status}] ${data.error || 'Answer submission failed'}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestHint() {
    if (!teamToken) return;
    setBusy(true);
    setError('');
    try {
      const res = await playerApi.post('/api/game/hint');
      appendLog('HTTP', 'POST /api/game/hint', res.status, res.data);
      if (res.data?.nextState) {
        setGameState(res.data.nextState);
      } else {
        await fetchPlayerState();
      }
    } catch (err) {
      const status = err.response?.status || 'ERR';
      const data = err.response?.data || { error: err.message };
      appendLog('HTTP', 'POST /api/game/hint', status, data);
      setError(`[${status}] ${data.error || 'Hint request failed'}`);
    } finally {
      setBusy(false);
    }
  }

  const activeChallenge = gameState?.activeChallenge;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dm-navy">Player Simulator</h1>
          <p className="text-sm text-slate-600">
            Verify Phase 1 progression, anti-cheat rules, zero-leak payloads, and Socket.IO sync
            before building the mobile app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSpawnTestTeam}
              className="inline-flex items-center gap-2 rounded-lg border border-dm-gold/60 bg-dm-gold px-4 py-2 text-xs font-bold text-dm-navy-dark shadow-sm hover:bg-dm-gold-bright disabled:opacity-60"
            >
              <Zap className="h-4 w-4" />
              <span>Spawn &amp; Login Test Team</span>
            </button>
          )}
          {teamToken && (
            <button
              type="button"
              onClick={handleDisconnectTeam}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Log Out Team
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Team Login Card when no team session is active */}
      {!teamToken ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="max-w-md space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-dm-navy" />
              <h2 className="text-base font-extrabold text-dm-navy">
                Connect as a Player Team
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              {isSuperAdmin
                ? 'Click "Spawn & Login Test Team" above for instant testing, or sign in with an existing team code below.'
                : 'Sign in with an existing team code and password to simulate the player flow.'}
            </p>
            <form onSubmit={handleManualTeamLogin} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={loginCode}
                  onChange={(e) => setLoginCode(e.target.value.toUpperCase())}
                  placeholder="Team Code (e.g., SIM1024)"
                  className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs uppercase focus:border-dm-navy focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Team Password"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-dm-navy focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white hover:bg-dm-navy-light"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Login as Team</span>
              </button>
            </form>
          </div>
        </section>
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left Column: Simulated Player Device + Interactive Actions */}
          <div className="space-y-5 xl:col-span-7">
            {/* Active Team Summary Banner */}
            {gameState?.team && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dm-gold/50 bg-dm-navy p-4 text-white shadow-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-dm-gold-bright">
                      {gameState.team.teamCode}
                    </span>
                    {gameState.team.isTestTeam && (
                      <span className="rounded bg-purple-500/30 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-purple-200">
                        TEST TEAM
                      </span>
                    )}
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                      {gameState.team.status}
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold">{gameState.team.teamName}</h2>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-mono text-xl font-black text-dm-gold-bright">
                      {gameState.team.schruteBucks} SB
                    </p>
                    <p className="font-mono text-[11px] text-slate-300">
                      {gameState.team.currentRoundNumber > 3
                        ? 'All Rounds Done'
                        : `R${gameState.team.currentRoundNumber} • C${gameState.team.currentChallengeOrder}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchPlayerState()}
                    title="Refresh GET /api/game/state"
                    className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Player App Screen Preview */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-dm-navy">
                  Player View • Gate: {gameState?.gateStatus || 'loading'}
                </span>
                {zeroLeakAudit && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                      zeroLeakAudit.passed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-rose-200 bg-rose-50 text-rose-700'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {zeroLeakAudit.passed
                      ? 'Zero-Leak Verified'
                      : `Leak: ${zeroLeakAudit.leakedKeys.join(', ')}`}
                  </span>
                )}
              </div>

              {gameState?.gateStatus === 'completed_all' ? (
                <div className="rounded-xl border border-dm-gold bg-amber-50 p-6 text-center">
                  <Trophy className="mx-auto h-10 w-10 text-dm-gold" />
                  <h3 className="mt-2 text-lg font-extrabold text-dm-navy">
                    All 3 Rounds Completed!
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Final Score: <strong>{gameState.team.schruteBucks} Schrute Bucks</strong>
                  </p>
                </div>
              ) : gameState?.gateStatus === 'waiting_for_round' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
                  <Coffee className="mx-auto h-10 w-10 text-dm-navy" />
                  <h3 className="mt-2 text-base font-extrabold text-dm-navy">
                    Break Room / Pretzel Day Lobby
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    Event Status: <strong className="uppercase">{gameState.eventStatus}</strong> •{' '}
                    {gameState.currentRound
                      ? `${gameState.currentRound.title} is currently ${gameState.currentRound.status.toUpperCase()}.`
                      : 'Waiting for round gate.'}
                  </p>
                </div>
              ) : activeChallenge ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-dm-navy">
                      {activeChallenge.title}
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                        {activeChallenge.type}
                      </span>
                      <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">
                        +{activeChallenge.points} SB
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Clue
                    </p>
                    <p className="mt-1 text-sm text-slate-800">{activeChallenge.clueText}</p>
                  </div>

                  {activeChallenge.puzzleText !== undefined && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Unlocked Puzzle
                      </p>
                      <p className="mt-1 text-sm font-semibold text-emerald-950">
                        {activeChallenge.puzzleText}
                      </p>
                    </div>
                  )}

                  {activeChallenge.hintUnlocked && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                      <strong>Michael&apos;s Help Desk Hint:</strong> {activeChallenge.hintText}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No active challenges configured in Round {gameState?.team?.currentRoundNumber}.
                </div>
              )}

              {/* Interactive Controls */}
              <div className="mt-5 space-y-4 border-t border-slate-200 pt-5">
                {/* 1. QR Verify Controls */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      1. Verify QR Scan (<code className="font-mono">POST /api/game/verify-qr</code>)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {qrCheatOptions.activeQr && (
                        <button
                          type="button"
                          onClick={() => setQrInput(qrCheatOptions.activeQr.token)}
                          className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          Fill Correct Active QR
                        </button>
                      )}
                      {qrCheatOptions.outOfOrderQr && (
                        <button
                          type="button"
                          onClick={() => setQrInput(qrCheatOptions.outOfOrderQr.token)}
                          className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          Fill Out-of-Order QR
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQrInput('deadbeef000000000000000000000000')}
                        className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Fill Wrong QR
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={qrInput}
                      onChange={(e) => setQrInput(e.target.value)}
                      placeholder="Paste 32-char hex qrToken..."
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-dm-navy focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy || !qrInput.trim()}
                      onClick={() => handleVerifyQr()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-dm-navy px-3.5 py-2 text-xs font-bold text-white hover:bg-dm-navy-light disabled:opacity-50"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Verify QR</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDoubleTapTest}
                      title="Fire two concurrent verify-qr calls to test duplicate guard"
                      className="inline-flex items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Double-Tap Test</span>
                    </button>
                  </div>
                </div>

                {/* 2. Submit Answer Controls */}
                <form onSubmit={handleSubmitAnswer} className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    2. Submit Text Answer (
                    <code className="font-mono">POST /api/game/submit-answer</code>)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={answerInput}
                      onChange={(e) => setAnswerInput(e.target.value)}
                      placeholder="Type answer (casing & punctuation variation allowed)..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-dm-navy focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !answerInput.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Submit Answer</span>
                    </button>
                  </div>
                </form>

                {/* 3. Hint Control */}
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={busy || !activeChallenge?.hasHint}
                    onClick={handleRequestHint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <HelpCircle className="h-4 w-4" />
                    <span>
                      Call Help Desk / Ask Michael (
                      {activeChallenge ? `-${activeChallenge.hintCost} SB` : 'N/A'})
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Exact Sanitized Payload Inspector */}
            <section className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-slate-100 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-dm-gold-bright">
                  Exact Sanitized GET /api/game/state Payload
                </span>
                <span className="font-mono text-[11px] text-slate-400">Zero-Leak Proof</span>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                {JSON.stringify(gameState, null, 2)}
              </pre>
            </section>
          </div>

          {/* Right Column: Live HTTP & Socket.IO Event Log */}
          <div className="xl:col-span-5">
            <section className="flex h-full max-h-[780px] flex-col rounded-2xl border border-slate-200 bg-slate-950 text-slate-100 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-dm-gold-bright" />
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">
                    Live HTTP &amp; Socket.IO Event Log
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setLogs([])}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 font-mono text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                {logs.length === 0 ? (
                  <p className="py-10 text-center font-mono text-xs text-slate-500">
                    Perform actions or change round/event gates in another tab to stream logs...
                  </p>
                ) : (
                  logs.map((entry) => {
                    const isError = typeof entry.status === 'number' && entry.status >= 400;
                    const isSocket = entry.source === 'SOCKET';
                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 font-mono text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                isSocket
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : isError
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {entry.source} {entry.status}
                            </span>
                            <span className="font-semibold text-white">{entry.title}</span>
                          </div>
                          <span className="text-[10px] text-slate-400">{entry.time}</span>
                        </div>
                        <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-all text-[10px] text-slate-300">
                          {JSON.stringify(entry.detail, null, 2)}
                        </pre>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
