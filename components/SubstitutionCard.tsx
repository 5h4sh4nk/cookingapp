'use client';

import { ArrowRight, Repeat2 } from 'lucide-react';
import type { Substitution } from '@/lib/cookingAgent';

export default function SubstitutionCard({ data }: { data: Substitution }) {
  return (
    <div className="animate-slide-up rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Repeat2 size={13} className="text-violet-400" />
        <span className="text-xs font-semibold uppercase tracking-wider text-violet-400">
          Substitution
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm text-zinc-500 line-through">{data.original}</span>
        <ArrowRight size={12} className="text-zinc-600 flex-shrink-0" />
        <span className="text-sm font-medium text-zinc-200">
          {data.alternatives[0]?.name}
        </span>
      </div>

      <p className="text-xs text-zinc-500">{data.reason}</p>

      {data.alternatives.length > 1 && (
        <div className="space-y-1 pt-1 border-t border-white/5">
          <p className="text-xs text-zinc-600">Other options:</p>
          {data.alternatives.slice(1).map((alt, i) => (
            <div key={i} className="flex items-baseline gap-2">
              <span className="w-1 h-1 rounded-full bg-violet-600 flex-shrink-0 mt-1.5" />
              <span className="text-xs text-zinc-300">{alt.name}</span>
              {alt.notes && (
                <span className="text-xs text-zinc-600">— {alt.notes}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
