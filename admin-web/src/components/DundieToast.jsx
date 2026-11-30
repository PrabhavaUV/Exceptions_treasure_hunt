import { Award, Sparkles, X } from 'lucide-react';

export default function DundieToast({ milestone, onDismiss }) {
  if (!milestone) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-6 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border-4 border-dm-gold-bright bg-gradient-to-br from-dm-navy-dark via-dm-navy to-slate-900 p-8 text-center text-white shadow-[0_0_80px_rgba(245,197,66,0.45)] sm:p-10">
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss milestone overlay"
            className="absolute right-4 top-4 rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full border-4 border-dm-gold-bright bg-gradient-to-br from-dm-gold-bright to-dm-gold text-dm-navy-dark shadow-2xl">
          <Award className="h-12 w-12" />
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-dm-gold/60 bg-dm-gold/15 px-4 py-1 font-mono text-xs font-extrabold uppercase tracking-[0.25em] text-dm-gold-bright">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Dundie Award Milestone</span>
          <Sparkles className="h-3.5 w-3.5" />
        </div>

        <h2 className="mt-4 text-3xl font-black tracking-tight text-dm-gold-bright sm:text-5xl">
          {milestone.title}
        </h2>

        {milestone.teamName && (
          <p className="mt-4 inline-block rounded-xl border border-dm-gold/40 bg-white/10 px-6 py-2 text-2xl font-extrabold text-white sm:text-3xl">
            {milestone.teamName}
          </p>
        )}

        {milestone.subtitle && (
          <p className="mt-4 text-lg font-medium text-slate-200 sm:text-xl">
            {milestone.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
