import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';

const STATUS_STYLE = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  eliminated: 'border-amber-200 bg-amber-50 text-amber-800',
  disqualified: 'border-rose-200 bg-rose-50 text-rose-800',
};

const STUCK_THRESHOLD_MS = 10 * 60 * 1000;

function isTeamStuck(team, eventStatus, nowMs) {
  if (eventStatus !== 'live') return false;
  if (team.status !== 'active' || team.currentRoundNumber > 3) return false;
  const lastTouch = team.lastActiveAt || team.lastSolvedAt || team.createdAt;
  if (!lastTouch) return false;
  return nowMs - new Date(lastTouch).getTime() > STUCK_THRESHOLD_MS;
}

function formatAgo(isoDate, nowMs) {
  if (!isoDate) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m ago`;
}

function parseBulkCsv(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed = [];
  const errors = [];

  lines.forEach((line, idx) => {
    // Allow skipping header row if someone pastes "TeamName, TeamCode, Password"
    if (idx === 0 && /^teamname\s*,/i.test(line)) {
      return;
    }
    const parts = line.split(',').map((p) => p.trim());
    if (parts.length < 3 || !parts[0] || !parts[1] || !parts[2]) {
      errors.push(`Line ${idx + 1}: expected "TeamName, TeamCode, Password"`);
    } else {
      parsed.push({
        teamName: parts[0],
        teamCode: parts[1].toUpperCase(),
        password: parts[2],
      });
    }
  });

  return { parsed, errors };
}

export default function TeamsPage() {
  const { isSuperAdmin } = useAuth();
  const { socket, health } = useSocket();

  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [confirmCleanup, setConfirmCleanup] = useState(false);

  // Single create form
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamCode, setNewTeamCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newIsTest, setNewIsTest] = useState(false);

  // Bulk import form
  const [bulkText, setBulkText] = useState('');

  // Override form
  const [absBucks, setAbsBucks] = useState(0);
  const [overrideRound, setOverrideRound] = useState(1);
  const [overrideOrder, setOverrideOrder] = useState(1);
  const [overrideStatus, setOverrideStatus] = useState('active');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }, []);

  const fetchTeams = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/teams');
      setTeams(res.data.teams || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load teams');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTeams();
  }, [fetchTeams]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleRefresh = () => fetchTeams();
    socket.on('leaderboard:update', handleRefresh);
    return () => {
      socket.off('leaderboard:update', handleRefresh);
    };
  }, [socket, fetchTeams]);

  const testTeamsCount = useMemo(
    () => teams.filter((t) => t.isTestTeam).length,
    [teams]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.teamName.toLowerCase().includes(q) ||
        t.teamCode.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
    );
  }, [teams, search]);

  const bulkPreview = useMemo(() => parseBulkCsv(bulkText), [bulkText]);

  function openOverrideModal(team) {
    setEditingTeam(team);
    setAbsBucks(team.schruteBucks);
    setOverrideRound(team.currentRoundNumber);
    setOverrideOrder(team.currentChallengeOrder);
    setOverrideStatus(team.status);
    setConfirmDeleteId(null);
    setError('');
  }

  async function handleCreateTeam(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/api/admin/teams', {
        teamName: newTeamName.trim(),
        teamCode: newTeamCode.trim().toUpperCase(),
        password: newPassword,
        isTestTeam: newIsTest,
      });
      setShowCreateModal(false);
      setNewTeamName('');
      setNewTeamCode('');
      setNewPassword('');
      setNewIsTest(false);
      await fetchTeams();
      showToast('Team created');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create team');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBulkImport(e) {
    e.preventDefault();
    setError('');
    if (bulkPreview.errors.length > 0 || bulkPreview.parsed.length === 0) {
      setError('Fix CSV formatting errors before importing.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/api/admin/teams/bulk', {
        teams: bulkPreview.parsed,
      });
      setShowBulkModal(false);
      setBulkText('');
      await fetchTeams();
      showToast(`Imported ${res.data.createdCount} teams`);
    } catch (err) {
      setError(err.response?.data?.error || 'Bulk import failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickDelta(delta) {
    if (!editingTeam) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.patch(`/api/admin/teams/${editingTeam.id}`, {
        schruteBucksDelta: delta,
      });
      setEditingTeam(res.data.team);
      setAbsBucks(res.data.team.schruteBucks);
      await fetchTeams();
      showToast(`Adjusted Schrute Bucks by ${delta > 0 ? `+${delta}` : delta}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to adjust Schrute Bucks');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveOverride(e) {
    e.preventDefault();
    if (!editingTeam) return;
    setSubmitting(true);
    setError('');
    try {
      await api.patch(`/api/admin/teams/${editingTeam.id}`, {
        schruteBucks: Number(absBucks),
        currentRoundNumber: Number(overrideRound),
        currentChallengeOrder: Number(overrideOrder),
        status: overrideStatus,
      });
      setEditingTeam(null);
      await fetchTeams();
      showToast(`Updated ${editingTeam.teamName}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update team');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteTeam(teamId) {
    setSubmitting(true);
    setError('');
    try {
      await api.delete(`/api/admin/teams/${teamId}`);
      setEditingTeam(null);
      await fetchTeams();
      showToast('Team deleted');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete team');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCleanupTestTeams() {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.delete('/api/admin/teams/test-cleanup');
      setConfirmCleanup(false);
      await fetchTeams();
      showToast(
        `Cleaned up ${res.data.deletedTeamsCount} test team(s) and ${res.data.deletedSubmissionsCount} submission(s)`
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to clean up test teams');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dm-navy">Teams</h1>
          <p className="text-sm text-slate-600">
            Register teams, monitor live progress, spot idle teams, and perform manual overrides.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              <span>{toast}</span>
            </div>
          )}

          {isSuperAdmin && (
            <>
              <button
                type="button"
                disabled={testTeamsCount === 0}
                onClick={() => setConfirmCleanup(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clean Up Test Teams ({testTeamsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setShowBulkModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Bulk CSV Import</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dm-gold/60 bg-dm-gold px-3.5 py-2 text-xs font-bold text-dm-navy-dark shadow-sm hover:bg-dm-gold-bright"
              >
                <UserPlus className="h-4 w-4" />
                <span>Add Team</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by team name, code, or status..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-xs focus:border-dm-navy focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-4 font-mono text-xs text-slate-600">
          <span>Total: {teams.length}</span>
          <span>Active: {teams.filter((t) => t.status === 'active').length}</span>
          <span>Test: {testTeamsCount}</span>
        </div>
      </div>

      {/* Live Progress Matrix */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading teams...</div>
        ) : filteredTeams.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No teams found. Add a team or spawn one in Player Simulator.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">Schrute Bucks</th>
                  <th className="px-4 py-3">Hints</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Activity</th>
                  {isSuperAdmin && <th className="px-4 py-3 text-right">Override</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredTeams.map((team) => {
                  const stuck = isTeamStuck(team, health.eventStatus, nowMs);
                  return (
                    <tr key={team.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-dm-navy">
                        #{team.rank ?? '-'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{team.teamName}</span>
                          {team.isTestTeam && (
                            <span className="rounded border border-purple-200 bg-purple-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-purple-700">
                              TEST
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {team.teamCode}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-dm-navy">
                        {team.currentRoundNumber > 3
                          ? 'Finished'
                          : `R${team.currentRoundNumber} • C${team.currentChallengeOrder}`}
                      </td>
                      <td className="px-4 py-3 font-mono text-sm font-extrabold text-amber-700">
                        {team.schruteBucks}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {team.hintsUsed}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            STATUS_STYLE[team.status] || STATUS_STYLE.active
                          }`}
                        >
                          {team.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        <div className="flex items-center gap-2">
                          <span>{formatAgo(team.lastActiveAt || team.lastSolvedAt, nowMs)}</span>
                          {stuck && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                              <AlertTriangle className="h-3 w-3" />
                              STUCK
                            </span>
                          )}
                        </div>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openOverrideModal(team)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-dm-navy hover:bg-slate-100 hover:text-dm-navy"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            <span>Manage</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Single Team Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-dm-gold/40 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-dm-navy px-5 py-4 text-white">
              <h2 className="text-base font-bold">Register Single Team</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Team Name *
                </label>
                <input
                  type="text"
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="e.g., Kevin & The Zits"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Team Login Code *
                </label>
                <input
                  type="text"
                  required
                  value={newTeamCode}
                  onChange={(e) => setNewTeamCode(e.target.value.toUpperCase())}
                  placeholder="e.g., ZITS01"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-dm-navy focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Team Password *
                </label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter team passcode"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                />
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={newIsTest}
                  onChange={(e) => setNewIsTest(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-dm-navy"
                />
                <span>Mark as Simulator / Test Team</span>
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1 rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white hover:bg-dm-navy-light disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{submitting ? 'Creating...' : 'Create Team'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-dm-gold/40 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-dm-navy px-5 py-4 text-white">
              <h2 className="text-base font-bold">Bulk Import Teams (CSV)</h2>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBulkImport} className="space-y-4 p-5">
              <p className="text-xs text-slate-600">
                Paste one team per line in{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">
                  TeamName, TeamCode, Password
                </code>{' '}
                format.
              </p>

              <textarea
                rows={7}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={
                  'Vance Refrigeration, VANCE01, secret1\nScott Tots, TOTS02, secret2\nAthlead, ATH03, secret3'
                }
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-dm-navy focus:outline-none"
              />

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="font-semibold text-slate-700">
                  Ready to import: {bulkPreview.parsed.length} team(s)
                </span>
                {bulkPreview.errors.length > 0 && (
                  <ul className="mt-1 list-disc pl-4 text-rose-600">
                    {bulkPreview.errors.slice(0, 3).map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    bulkPreview.parsed.length === 0 ||
                    bulkPreview.errors.length > 0
                  }
                  className="rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white hover:bg-dm-navy-light disabled:opacity-50"
                >
                  {submitting
                    ? 'Importing...'
                    : `Import ${bulkPreview.parsed.length} Team(s)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Team Override Modal */}
      {editingTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-dm-gold/50 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-dm-navy px-5 py-4 text-white">
              <div>
                <p className="font-mono text-[11px] uppercase text-dm-gold-bright">
                  {editingTeam.teamCode}
                </p>
                <h2 className="text-base font-bold">Manage {editingTeam.teamName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingTeam(null)}
                className="rounded p-1 text-slate-300 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOverride} className="space-y-5 p-5">
              {/* Quick Schrute Bucks Delta */}
              <div className="rounded-xl border border-dm-gold/40 bg-amber-50/50 p-4">
                <p className="text-xs font-bold text-dm-navy">
                  Quick Schrute Bucks Adjustment (Current: {editingTeam.schruteBucks} SB)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {[-50, -25, 25, 50, 100].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDelta(delta)}
                      className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition ${
                        delta > 0
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta} SB
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Absolute Schrute Bucks
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={absBucks}
                    onChange={(e) => setAbsBucks(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Team Status
                  </label>
                  <select
                    value={overrideStatus}
                    onChange={(e) => setOverrideStatus(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="eliminated">Eliminated</option>
                    <option value="disqualified">Disqualified</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Jump to Round
                  </label>
                  <select
                    value={overrideRound}
                    onChange={(e) => setOverrideRound(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                  >
                    <option value={1}>Round 1</option>
                    <option value={2}>Round 2</option>
                    <option value={3}>Round 3</option>
                    <option value={4}>Finished All Rounds (4)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Challenge Order #
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={overrideOrder}
                    onChange={(e) => setOverrideOrder(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                {confirmDeleteId === editingTeam.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDeleteTeam(editingTeam.id)}
                      className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editingTeam.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Team</span>
                  </button>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTeam(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white hover:bg-dm-navy-light disabled:opacity-60"
                  >
                    {submitting ? 'Saving...' : 'Apply Overrides'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Test Cleanup Confirmation */}
      {confirmCleanup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">Clean Up Test Teams?</h3>
            <p className="mt-2 text-sm text-slate-600">
              This will permanently delete all <strong>{testTeamsCount}</strong> team(s) marked{' '}
              <code className="font-mono">isTestTeam: true</code> along with their submission
              history, and refresh the live leaderboard immediately.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCleanup(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCleanupTestTeams}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                {submitting ? 'Cleaning...' : 'Purge Test Teams'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
