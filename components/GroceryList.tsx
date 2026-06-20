'use client';

import { useState } from 'react';
import { ShoppingCart, Check } from 'lucide-react';
import type { GroceryList as GroceryListType } from '@/lib/cookingAgent';

const CATEGORY_EMOJIS: Record<string, string> = {
  produce: '🥦',
  dairy: '🧀',
  meat: '🥩',
  pantry: '🫙',
  spices: '🌶️',
  other: '📦',
};

export default function GroceryList({
  data,
}: {
  data: GroceryListType;
}) {
  const [checked, setChecked] = useState<Set<number>>(new Set());

  const toggle = (i: number) =>
    setChecked((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });

  return (
    <div className="animate-slide-up rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingCart size={13} className="text-emerald-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Grocery List
          </span>
        </div>
        {data.total_estimated_cost && (
          <span className="text-xs text-zinc-500">Est. {data.total_estimated_cost}</span>
        )}
      </div>

      <div className="space-y-2">
        {data.items.map((item, i) => (
          <button
            key={i}
            onClick={() => toggle(i)}
            className="w-full flex items-center gap-3 text-left group"
          >
            <div
              className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 transition-colors ${
                checked.has(i)
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'border-zinc-700 group-hover:border-emerald-500'
              }`}
            >
              {checked.has(i) && <Check size={9} className="text-white" />}
            </div>

            <span className="text-xs flex-shrink-0">
              {item.category ? (CATEGORY_EMOJIS[item.category] ?? '📦') : ''}
            </span>

            <span
              className={`text-sm flex-1 transition-colors ${
                checked.has(i) ? 'line-through text-zinc-600' : 'text-zinc-200'
              }`}
            >
              {item.item}
            </span>

            <span className="text-xs text-zinc-600 flex-shrink-0">{item.quantity}</span>
            {item.estimated_cost && (
              <span className="text-xs text-zinc-700 flex-shrink-0">{item.estimated_cost}</span>
            )}
          </button>
        ))}
      </div>

      <p className="text-xs text-zinc-700 pt-1">
        {checked.size}/{data.items.length} collected
      </p>
    </div>
  );
}
