import { MapPin, Ticket } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

export default function QRCard({ roundNumber, challenge }) {
  return (
    <article className="print-card flex flex-col items-center overflow-hidden rounded-2xl border-2 border-dm-gold bg-white text-center shadow-sm">
      {/* Top Gold-Bordered Event Label */}
      <div className="flex w-full items-center justify-center gap-2 border-b-2 border-dm-gold bg-dm-navy-dark px-4 py-3 text-white">
        <Ticket className="h-4 w-4 text-dm-gold-bright" />
        <span className="font-mono text-sm font-extrabold tracking-[0.18em] text-dm-gold-bright">
          THE GOLDEN TICKET
        </span>
      </div>

      {/* QR Code with generous quiet zone */}
      <div className="flex flex-col items-center justify-center px-6 pb-3 pt-5">
        <div className="rounded-xl border border-slate-200 bg-white p-2">
          <QRCodeSVG value={challenge.qrToken} size={180} level="M" marginSize={4} />
        </div>
      </div>

      {/* Metadata strictly outside quiet zone */}
      <div className="w-full space-y-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
        <div className="flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-dm-navy">
          <span>
            Round {roundNumber} • Challenge #{challenge.order}
          </span>
          <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
            {challenge.type === 'qr_only' ? 'QR ONLY' : 'QR -> TEXT'}
          </span>
        </div>

        <h3 className="text-base font-extrabold text-slate-900">{challenge.title}</h3>

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p className="inline-flex items-center justify-center gap-1 font-semibold">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>Hiding Spot:</span>
          </p>
          <p className="mt-0.5 font-medium">
            {challenge.locationNote ? challenge.locationNote : 'No hiding spot note specified'}
          </p>
        </div>

        <p className="font-mono text-[10px] text-slate-400">
          Token ID: {challenge.qrToken.slice(0, 8)}...{challenge.qrToken.slice(-6)}
        </p>
      </div>
    </article>
  );
}
