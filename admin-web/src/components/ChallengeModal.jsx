import { AlertCircle, Check, Copy, Plus, RefreshCw, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import api from '../lib/api';

function normalizePreview(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function ChallengeModal({
  isOpen,
  roundId,
  roundTitle,
  challenge,
  isSuperAdmin,
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(challenge);

  const [title, setTitle] = useState('');
  const [type, setType] = useState('qr_then_text');
  const [clueText, setClueText] = useState('');
  const [puzzleText, setPuzzleText] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [acceptedAnswers, setAcceptedAnswers] = useState([]);
  const [answerDraft, setAnswerDraft] = useState('');
  const [points, setPoints] = useState(100);
  const [hintText, setHintText] = useState('');
  const [hintCost, setHintCost] = useState(25);
  const [locationNote, setLocationNote] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [qrToken, setQrToken] = useState('');
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (challenge) {
      setTitle(challenge.title || '');
      setType(challenge.type || 'qr_then_text');
      setClueText(challenge.clueText || '');
      setPuzzleText(challenge.puzzleText || '');
      setMediaUrl(challenge.mediaUrl || '');
      setAcceptedAnswers(challenge.acceptedAnswers || []);
      setPoints(challenge.points ?? 100);
      setHintText(challenge.hintText || '');
      setHintCost(challenge.hintCost ?? 25);
      setLocationNote(challenge.locationNote || '');
      setIsActive(challenge.isActive !== false);
      setQrToken(challenge.qrToken || '');
    } else {
      setTitle('');
      setType('qr_then_text');
      setClueText('');
      setPuzzleText('');
      setMediaUrl('');
      setAcceptedAnswers([]);
      setPoints(100);
      setHintText('');
      setHintCost(25);
      setLocationNote('');
      setIsActive(true);
      setQrToken('');
    }
    setAnswerDraft('');
    setConfirmRegen(false);
    setCopiedToken(false);
    setError('');
  }, [isOpen, challenge]);

  if (!isOpen) return null;

  const needsAnswers = type === 'text_puzzle' || type === 'qr_then_text';
  const usesQr = type === 'qr_only' || type === 'qr_then_text';

  function handleAddAnswer() {
    const normalized = normalizePreview(answerDraft);
    if (!normalized) return;
    if (!acceptedAnswers.includes(normalized)) {
      setAcceptedAnswers((prev) => [...prev, normalized]);
    }
    setAnswerDraft('');
  }

  function handleRemoveAnswer(target) {
    setAcceptedAnswers((prev) => prev.filter((item) => item !== target));
  }

  async function handleCopyToken() {
    if (!qrToken) return;
    try {
      await navigator.clipboard.writeText(qrToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1500);
    } catch {
      // Clipboard unsupported
    }
  }

  async function handleRegenerateQr() {
    if (!challenge) return;
    setRegenerating(true);
    setError('');
    try {
      const res = await api.post(`/api/admin/challenges/${challenge.id}/regenerate-qr`);
      setQrToken(res.data.challenge.qrToken);
      setConfirmRegen(false);
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to regenerate QR token');
    } finally {
      setRegenerating(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setError('');

    // Auto-include any pending text in answerDraft if the admin forgot to press Add
    let finalAnswers = [...acceptedAnswers];
    if (needsAnswers && answerDraft.trim()) {
      const normalized = normalizePreview(answerDraft);
      if (normalized && !finalAnswers.includes(normalized)) {
        finalAnswers.push(normalized);
      }
    }

    if (needsAnswers && finalAnswers.length === 0) {
      setError('Add at least one accepted answer for this puzzle type.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        type,
        clueText: clueText.trim(),
        puzzleText: type === 'qr_then_text' ? puzzleText.trim() : '',
        mediaUrl: mediaUrl.trim(),
        acceptedAnswers: needsAnswers ? finalAnswers : [],
        points: Number(points) || 0,
        hintText: hintText.trim(),
        hintCost: Number(hintCost) || 0,
        locationNote: locationNote.trim(),
        isActive,
      };

      if (isEditing) {
        await api.patch(`/api/admin/challenges/${challenge.id}`, payload);
      } else {
        await api.post(`/api/admin/rounds/${roundId}/challenges`, payload);
      }

      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save challenge');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-dm-gold/50 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-dm-navy px-6 py-4 text-white">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-dm-gold-bright">
              {roundTitle || 'Round Challenge'}
            </p>
            <h2 className="text-lg font-bold">
              {!isSuperAdmin
                ? `Inspect Challenge #${challenge?.order}`
                : isEditing
                  ? `Edit Challenge #${challenge.order}`
                  : 'Create New Challenge'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Challenge Title *
              </label>
              <input
                type="text"
                required
                disabled={!isSuperAdmin}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., The Stapler in Jell-O"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Challenge Type *
              </label>
              <select
                disabled={!isSuperAdmin}
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20 disabled:bg-slate-50"
              >
                <option value="qr_then_text">QR -&gt; Text Puzzle (Scan QR, then solve riddle)</option>
                <option value="qr_only">QR Only (Scan physical QR to advance)</option>
                <option value="text_puzzle">Text Puzzle Only (No QR scan needed)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Clue Text (Shown immediately to player) *
            </label>
            <textarea
              rows={3}
              required
              disabled={!isSuperAdmin}
              value={clueText}
              onChange={(e) => setClueText(e.target.value)}
              placeholder="Write the clue guiding players to the QR spot or riddle..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20 disabled:bg-slate-50"
            />
          </div>

          {type === 'qr_then_text' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Locked Puzzle Text (Revealed ONLY after scanning the QR)
              </label>
              <textarea
                rows={3}
                disabled={!isSuperAdmin}
                value={puzzleText}
                onChange={(e) => setPuzzleText(e.target.value)}
                placeholder="Write the puzzle/question unlocked after the team scans the QR code..."
                className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20 disabled:bg-slate-50"
              />
            </div>
          )}

          {needsAnswers && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Accepted Answers (Normalized lowercase; casing &amp; punctuation ignored) *
              </label>
              {isSuperAdmin && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={answerDraft}
                    onChange={(e) => setAnswerDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAnswer();
                      }
                    }}
                    placeholder="Type an accepted answer and press Enter..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none focus:ring-2 focus:ring-dm-navy/20"
                  />
                  <button
                    type="button"
                    onClick={handleAddAnswer}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              )}

              <div className="mt-2 flex flex-wrap gap-2">
                {acceptedAnswers.length === 0 ? (
                  <span className="text-xs italic text-slate-400">No accepted answers added yet.</span>
                ) : (
                  acceptedAnswers.map((ans) => (
                    <span
                      key={ans}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dm-navy/20 bg-slate-100 px-2.5 py-1 font-mono text-xs text-slate-800"
                    >
                      <span>{ans}</span>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAnswer(ans)}
                          className="rounded-full p-0.5 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Points (Schrute Bucks)
              </label>
              <input
                type="number"
                min={0}
                disabled={!isSuperAdmin}
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hint Cost (Schrute Bucks)
              </label>
              <input
                type="number"
                min={0}
                disabled={!isSuperAdmin}
                value={hintCost}
                onChange={(e) => setHintCost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  disabled={!isSuperAdmin}
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-dm-navy focus:ring-dm-navy"
                />
                <span>Challenge is Active</span>
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hint Text (Optional — unlocked via Ask Michael)
              </label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={hintText}
                onChange={(e) => setHintText(e.target.value)}
                placeholder="Optional subtle nudge..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Optional Media URL (Image/Audio)
              </label>
              <input
                type="url"
                disabled={!isSuperAdmin}
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Admin-Only Hiding Location Note (Printed on QR Studio cards; never sent to players)
            </label>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={locationNote}
              onChange={(e) => setLocationNote(e.target.value)}
              placeholder="e.g., Taped under Reception desk drawer #2"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-dm-navy focus:outline-none disabled:bg-slate-50"
            />
          </div>

          {/* Live QR Section when editing */}
          {isEditing && usesQr && qrToken && (
            <div className="rounded-xl border border-dm-gold/40 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center gap-5">
                <div className="rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
                  <QRCodeSVG value={qrToken} size={132} level="M" marginSize={4} />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <p className="font-mono text-xs font-bold uppercase tracking-wider text-dm-navy">
                    Live QR Token (32-char opaque hex)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="break-all rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-800">
                      {qrToken}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyToken}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {copiedToken ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isSuperAdmin && (
                    <div className="pt-1">
                      {!confirmRegen ? (
                        <button
                          type="button"
                          onClick={() => setConfirmRegen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Regenerate QR Token</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                          <span className="font-medium">
                            Invalidate previously printed posters for this challenge?
                          </span>
                          <button
                            type="button"
                            disabled={regenerating}
                            onClick={handleRegenerateQr}
                            className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700"
                          >
                            {regenerating ? 'Rotating...' : 'Confirm Rotate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRegen(false)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-100"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isSuperAdmin ? 'Cancel' : 'Close'}
            </button>
            {isSuperAdmin && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-dm-navy px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-dm-navy-light disabled:opacity-60"
              >
                {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Challenge'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
