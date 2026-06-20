'use client';

import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import type { Budget } from '@/lib/cookingAgent';

export default function BudgetBadge({ data }: { data: Budget }) {
  const { feasible, total_estimated, budget, percentage_used, savings_tip } = data;

  return (
    <div
      className={`animate-slide-up rounded-2xl border p-4 space-y-3 ${
        feasible
          ? 'border-green-500/25 bg-green-500/5'
          : 'border-red-500/25 bg-red-500/5'
      }`}
    >
      <div className="flex items-center gap-2">
        <Wallet size={13} className={feasible ? 'text-green-400' : 'text-red-400'} />
        <span
          className={`text-xs font-semibold uppercase tracking-wider ${
            feasible ? 'text-green-400' : 'text-red-400'
          }`}
        >
          Budget
        </span>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-2xl font-bold text-white">{total_estimated}</p>
          <p className="text-xs text-zinc-600 mt-0.5">of {budget}</p>
        </div>
        <div
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
            feasible
              ? 'bg-green-500/15 text-green-400'
              : 'bg-red-500/15 text-red-400'
          }`}
        >
          {feasible ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
          {feasible ? 'On track' : 'Over budget'}
        </div>
      </div>

      {percentage_used !== undefined && (
        <div className="space-y-1.5">
          <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                feasible ? 'bg-green-500' : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(percentage_used, 100)}%` }}
            />
          </div>
          <p className="text-xs text-zinc-600 text-right">{Math.round(percentage_used)}% used</p>
        </div>
      )}

      {savings_tip && (
        <p className="text-xs text-zinc-500 italic border-t border-white/5 pt-2">
          💡 {savings_tip}
        </p>
      )}
    </div>
  );
}
