import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, GripVertical, MapPin, Pencil, Trash2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

const TYPE_BADGES = {
  qr_only: {
    label: 'QR Only',
    cls: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  text_puzzle: {
    label: 'Text Puzzle',
    cls: 'border-purple-200 bg-purple-50 text-purple-800',
  },
  qr_then_text: {
    label: 'QR -> Text',
    cls: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

export default function SortableChallengeRow({
  challenge,
  isSuperAdmin,
  onEdit,
  onDelete,
  onToggleActive,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: challenge.id, disabled: !isSuperAdmin });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const badge = TYPE_BADGES[challenge.type] || TYPE_BADGES.qr_then_text;
  const usesQr = challenge.type === 'qr_only' || challenge.type === 'qr_then_text';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 shadow-sm transition ${
        isDragging ? 'z-20 border-dm-gold shadow-xl ring-2 ring-dm-gold/40' : 'border-slate-200'
      } ${!challenge.isActive ? 'opacity-65' : ''}`}
    >
      {/* Left: Drag handle, Order #, Title & Clue preview */}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          disabled={!isSuperAdmin}
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder challenge"
          className={`mt-1 rounded p-1 text-slate-400 ${
            isSuperAdmin
              ? 'cursor-grab hover:bg-slate-100 hover:text-dm-navy active:cursor-grabbing'
              : 'cursor-not-allowed opacity-40'
          }`}
        >
          <GripVertical className="h-5 w-5" />
        </button>

        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-dm-navy font-mono text-xs font-bold text-dm-gold-bright">
          #{challenge.order}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-bold text-slate-900">{challenge.title}</h3>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${badge.cls}`}
            >
              {badge.label}
            </span>
            <span className="rounded-full border border-dm-gold/50 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-800">
              {challenge.points} SB
            </span>
            {!challenge.isActive && (
              <span className="rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600">
                Disabled
              </span>
            )}
          </div>

          <p className="mt-1 line-clamp-2 text-xs text-slate-600">{challenge.clueText}</p>

          {challenge.locationNote && (
            <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <MapPin className="h-3 w-3 text-dm-navy" />
              <span>Hiding spot: {challenge.locationNote}</span>
            </p>
          )}
        </div>
      </div>

      {/* Right: QR Thumbnail, Active toggle, Edit & Delete */}
      <div className="flex items-center gap-3">
        {usesQr ? (
          <div
            title={`QR Token: ${challenge.qrToken}`}
            className="rounded-lg border border-slate-200 bg-white p-1.5 shadow-inner"
          >
            <QRCodeSVG value={challenge.qrToken} size={44} level="M" marginSize={1} />
          </div>
        ) : (
          <div className="flex h-[58px] w-[58px] items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 font-mono text-[10px] text-slate-400">
            NO QR
          </div>
        )}

        {/* Active Switch */}
        <button
          type="button"
          disabled={!isSuperAdmin}
          onClick={() => onToggleActive(challenge)}
          title={challenge.isActive ? 'Disable challenge' : 'Enable challenge'}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
            challenge.isActive
              ? 'border-emerald-600 bg-emerald-500'
              : 'border-slate-300 bg-slate-200'
          } ${!isSuperAdmin ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
              challenge.isActive ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>

        {/* Edit / Inspect */}
        <button
          type="button"
          onClick={() => onEdit(challenge)}
          title={isSuperAdmin ? 'Edit challenge' : 'Inspect challenge'}
          className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-dm-navy hover:bg-slate-50 hover:text-dm-navy"
        >
          {isSuperAdmin ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>

        {/* Delete */}
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => onDelete(challenge)}
            title="Delete challenge"
            className="rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
