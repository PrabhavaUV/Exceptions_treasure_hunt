import { AlertCircle, Printer, QrCode } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCard from '../components/QRCard';
import { useSocket } from '../context/SocketContext';
import api from '../lib/api';

export default function QRStudioPage() {
  const { socket } = useSocket();
  const [rounds, setRounds] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all'); // 'all' | '1' | '2' | '3'
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRounds = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/rounds');
      setRounds(res.data.rounds || []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load QR challenges');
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
    return () => {
      socket.off('rounds:updated', handleRefresh);
    };
  }, [socket, fetchRounds]);

  const qrItems = useMemo(() => {
    const items = [];
    for (const round of rounds) {
      if (selectedFilter !== 'all' && String(round.roundNumber) !== selectedFilter) {
        continue;
      }
      for (const ch of round.challenges || []) {
        if (ch.type !== 'qr_only' && ch.type !== 'qr_then_text') continue;
        if (!includeInactive && !ch.isActive) continue;
        items.push({ roundNumber: round.roundNumber, roundTitle: round.title, challenge: ch });
      }
    }
    return items;
  }, [rounds, selectedFilter, includeInactive]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading QR Studio...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls (Hidden on Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-dm-navy">QR Studio</h1>
          <p className="text-sm text-slate-600">
            Printable Golden Ticket QR sheets. Each QR encodes only the raw 32-character hex token.
          </p>
        </div>

        <button
          type="button"
          disabled={qrItems.length === 0}
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-dm-navy px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-dm-navy-light disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Printer className="h-4 w-4 text-dm-gold-bright" />
          <span>Print QR Sheet ({qrItems.length})</span>
        </button>
      </div>

      {/* Filter Bar (Hidden on Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { value: 'all', label: 'All Rounds' },
            { value: '1', label: 'Round 1' },
            { value: '2', label: 'Round 2' },
            { value: '3', label: 'Round 3' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSelectedFilter(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedFilter === opt.value
                  ? 'bg-dm-navy text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-dm-navy focus:ring-dm-navy"
          />
          <span>Show disabled challenges</span>
        </label>
      </div>

      {error && (
        <div className="no-print flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {qrItems.length === 0 ? (
        <div className="no-print rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
          <QrCode className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700">
            No QR-enabled challenges match your filter.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Create a <code className="font-mono">qr_only</code> or{' '}
            <code className="font-mono">qr_then_text</code> challenge in Rounds &amp; Clues to
            generate printable posters.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-4">
          {qrItems.map(({ roundNumber, challenge }) => (
            <QRCard key={challenge.id} roundNumber={roundNumber} challenge={challenge} />
          ))}
        </div>
      )}
    </div>
  );
}
