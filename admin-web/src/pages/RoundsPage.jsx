import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Lock,
  Plus,
  Save,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import ChallengeModal from '../components/ChallengeModal';
import SortableChallengeRow from '../components/SortableChallengeRow';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';

const STATUS_BADGE = {
  locked: 'border-slate-300 bg-slate-100 text-slate-700',
  active: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  completed: 'border-dm-gold/60 bg-amber-50 text-amber-800',
};

export default function RoundsPage() {
  const { isSuperAdmin } = useAuth();
  const { socket } = useSocket();

  const [rounds, setRounds] = useState([]);
  const [selectedRoundNumber, setSelectedRoundNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Editable round fields synced when active round changes
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [qualDraft, setQualDraft] = useState('');
  const [rulesJsonDraft, setRulesJsonDraft] = useState('{}');
  const [rulesExpanded, setRulesExpanded] = useState(false);
  const [savingRound, setSavingRound] = useState(false);

  // Challenge Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }, []);

  const fetchRounds = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/rounds');
      setRounds(res.data.rounds || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load rounds');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRounds();
  }, [fetchRounds]);

  useEffect(() => {
    const handleRefresh = () => fetchRounds();
    socket.on('rounds:updated', handleRefresh);
    socket.on('round:statusChanged', handleRefresh);
    socket.on('leaderboard:update', handleRefresh);
    return () => {
      socket.off('rounds:updated', handleRefresh);
      socket.off('round:statusChanged', handleRefresh);
      socket.off('leaderboard:update', handleRefresh);
    };
  }, [socket, fetchRounds]);

  const activeRound =
    rounds.find((r) => r.roundNumber === selectedRoundNumber) || rounds[0] || null;

  useEffect(() => {
    if (!activeRound) return;
    setTitleDraft(activeRound.title || '');
    setDescDraft(activeRound.description || '');
    setQualDraft(
      activeRound.qualificationLimit === null || activeRound.qualificationLimit === undefined
        ? ''
        : String(activeRound.qualificationLimit)
    );
    setRulesJsonDraft(JSON.stringify(activeRound.rulesConfig || {}, null, 2));
  }, [activeRound]);

  async function handleStatusChange(nextStatus) {
    if (!activeRound || !isSuperAdmin) return;
    setError('');
    try {
      await api.patch(`/api/admin/rounds/${activeRound.id}`, { status: nextStatus });
      await fetchRounds();
      showToast(`Round ${activeRound.roundNumber} marked ${nextStatus.toUpperCase()}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update round status');
    }
  }

  async function handleSaveRoundMetadata(e) {
    e.preventDefault();
    if (!activeRound || !isSuperAdmin) return;
    setError('');

    let parsedRules;
    try {
      parsedRules = JSON.parse(rulesJsonDraft || '{}');
      if (typeof parsedRules !== 'object' || parsedRules === null || Array.isArray(parsedRules)) {
        throw new Error('Rules config must be a JSON object');
      }
    } catch (jsonErr) {
      setError(`Invalid Rules Config JSON: ${jsonErr.message}`);
      setRulesExpanded(true);
      return;
    }

    setSavingRound(true);
    try {
      await api.patch(`/api/admin/rounds/${activeRound.id}`, {
        title: titleDraft.trim(),
        description: descDraft.trim(),
        qualificationLimit: qualDraft.trim() === '' ? null : Number(qualDraft),
        rulesConfig: parsedRules,
      });
      await fetchRounds();
      showToast(`Saved Round ${activeRound.roundNumber} settings`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save round settings');
    } finally {
      setSavingRound(false);
    }
  }

  async function handleDragEnd(event) {
    if (!activeRound || !isSuperAdmin) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const currentList = activeRound.challenges || [];
    const oldIndex = currentList.findIndex((c) => c.id === active.id);
    const newIndex = currentList.findIndex((c) => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(currentList, oldIndex, newIndex).map((item, index) => ({
      ...item,
      order: index + 1,
    }));

    // Optimistic UI update
    setRounds((prev) =>
      prev.map((r) => (r.id === activeRound.id ? { ...r, challenges: reordered } : r))
    );

    try {
      await api.patch(`/api/admin/rounds/${activeRound.id}/reorder`, {
        orderedIds: reordered.map((c) => c.id),
      });
      showToast('Challenge order saved');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to persist challenge order');
      fetchRounds();
    }
  }

  async function handleToggleActive(challenge) {
    if (!isSuperAdmin) return;
    setError('');
    try {
      await api.patch(`/api/admin/challenges/${challenge.id}`, {
        isActive: !challenge.isActive,
      });
      await fetchRounds();
      showToast(
        `${challenge.title} ${!challenge.isActive ? 'enabled' : 'disabled'}`
      );
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to toggle challenge');
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete || !isSuperAdmin) return;
    setError('');
    try {
      await api.delete(`/api/admin/challenges/${pendingDelete.id}`);
      setPendingDelete(null);
      await fetchRounds();
      showToast('Challenge deleted and sequence updated');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete challenge');
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading Golden Ticket rounds...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-dm-navy">Rounds &amp; Clues</h1>
          <p className="text-sm text-slate-600">
            Configure the 3 sequential rounds, author clues/answers, and drag challenges into order.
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
          <span>Volunteer Mode: You have read-only access to inspect rounds and clues.</span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 3-Round Horizontal Tab Bar */}
      <div className="grid gap-3 sm:grid-cols-3">
        {rounds.map((r) => {
          const isSelected = activeRound?.id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRoundNumber(r.roundNumber)}
              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                isSelected
                  ? 'border-dm-gold bg-dm-navy text-white shadow-md ring-2 ring-dm-gold/40'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-dm-navy/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-mono text-xs font-bold uppercase tracking-wider ${
                    isSelected ? 'text-dm-gold-bright' : 'text-dm-navy'
                  }`}
                >
                  Round {r.roundNumber}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    STATUS_BADGE[r.status] || STATUS_BADGE.locked
                  }`}
                >
                  {r.status}
                </span>
              </div>
              <p className="mt-1.5 truncate text-sm font-bold">{r.title}</p>
              <div
                className={`mt-2 flex items-center gap-3 font-mono text-[11px] ${
                  isSelected ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                <span>{r.challenges?.length || 0} challenges</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3" />
                  {r.teamCount || 0} teams
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Round Header & Settings */}
      {activeRound && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-dm-gold">
                Round {activeRound.roundNumber} Configuration
              </span>
              <h2 className="text-lg font-extrabold text-dm-navy">{activeRound.title}</h2>
            </div>

            {/* Segmented Round Gate Switch */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
              {['locked', 'active', 'completed'].map((st) => {
                const selected = activeRound.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => handleStatusChange(st)}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-bold uppercase transition ${
                      selected
                        ? st === 'active'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : st === 'completed'
                            ? 'bg-dm-gold text-dm-navy-dark shadow-sm'
                            : 'bg-dm-navy text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    } ${!isSuperAdmin ? 'cursor-not-allowed opacity-70' : ''}`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSaveRoundMetadata} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Round Title
                </label>
                <input
                  type="text"
                  required
                  disabled={!isSuperAdmin}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Qualification Cutoff (Blank = All)
                </label>
                <input
                  type="number"
                  min={1}
                  disabled={!isSuperAdmin}
                  value={qualDraft}
                  onChange={(e) => setQualDraft(e.target.value)}
                  placeholder="All teams"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Theme Briefing (Shown to players in Break Room / Round intro)
              </label>
              <textarea
                rows={2}
                disabled={!isSuperAdmin}
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>

            {/* Expandable Extensible Rules Config JSON Editor */}
            <div className="rounded-xl border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => setRulesExpanded((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-dm-navy"
              >
                <span className="inline-flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-dm-gold" />
                  <span>Round Rules Config (Extensible Phase 2 JSON)</span>
                </span>
                {rulesExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500" />
                )}
              </button>

              {rulesExpanded && (
                <div className="border-t border-slate-200 p-4">
                  <p className="mb-2 text-[11px] text-slate-500">
                    Attach arbitrary round-specific config without migrations, e.g.{' '}
                    <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px]">
                      {'{ "timeLimitMinutes": 45, "maxHintsPerChallenge": 1 }'}
                    </code>
                  </p>
                  <textarea
                    rows={5}
                    disabled={!isSuperAdmin}
                    value={rulesJsonDraft}
                    onChange={(e) => setRulesJsonDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 font-mono text-xs text-slate-800 focus:border-dm-navy focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              )}
            </div>

            {isSuperAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingRound}
                  className="inline-flex items-center gap-2 rounded-lg bg-dm-navy px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-dm-navy-light disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingRound ? 'Saving...' : 'Save Round Settings'}</span>
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* Ordered Challenges Section */}
      {activeRound && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-dm-navy">
                Strict Challenge Sequence ({activeRound.challenges?.length || 0})
              </h3>
              <p className="text-xs text-slate-500">
                Teams must clear each active challenge in this exact top-to-bottom order.
              </p>
            </div>

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditingChallenge(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-dm-gold/60 bg-dm-gold px-4 py-2 text-xs font-bold text-dm-navy-dark shadow-sm transition hover:bg-dm-gold-bright"
              >
                <Plus className="h-4 w-4" />
                <span>Add Challenge</span>
              </button>
            )}
          </div>

          {(activeRound.challenges || []).length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No challenges in Round {activeRound.roundNumber} yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isSuperAdmin
                  ? 'Click "Add Challenge" to author your first QR or puzzle clue.'
                  : 'Ask a Super Admin to add challenges to this round.'}
              </p>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={activeRound.challenges.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {activeRound.challenges.map((ch) => (
                    <SortableChallengeRow
                      key={ch.id}
                      challenge={ch}
                      isSuperAdmin={isSuperAdmin}
                      onEdit={(item) => {
                        setEditingChallenge(item);
                        setModalOpen(true);
                      }}
                      onDelete={(item) => setPendingDelete(item)}
                      onToggleActive={handleToggleActive}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </section>
      )}

      {/* Create / Edit Challenge Modal */}
      <ChallengeModal
        isOpen={modalOpen}
        roundId={activeRound?.id}
        roundTitle={activeRound?.title}
        challenge={editingChallenge}
        isSuperAdmin={isSuperAdmin}
        onClose={() => {
          setModalOpen(false);
          setEditingChallenge(null);
        }}
        onSaved={() => {
          fetchRounds();
          showToast(editingChallenge ? 'Challenge updated' : 'Challenge added');
        }}
      />

      {/* Delete Confirmation Dialog */}
      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-slate-900">Delete Challenge?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Delete <strong>#{pendingDelete.order} — {pendingDelete.title}</strong>? Remaining
              challenges in this round will automatically re-sequence.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Delete Challenge
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
