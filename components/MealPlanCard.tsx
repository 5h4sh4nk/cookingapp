'use client';

import { Clock, Flame } from 'lucide-react';
import type { MealItem } from '@/lib/cookingAgent';

const MEAL_CONFIG = {
  breakfast: {
    emoji: '🌅',
    label: 'Breakfast',
    border: 'border-amber-500/25',
    bg: 'bg-amber-500/8',
    text: 'text-amber-400',
  },
  lunch: {
    emoji: '☀️',
    label: 'Lunch',
    border: 'border-orange-500/25',
    bg: 'bg-orange-500/8',
    text: 'text-orange-400',
  },
  dinner: {
    emoji: '🌙',
    label: 'Dinner',
    border: 'border-red-400/25',
    bg: 'bg-red-500/8',
    text: 'text-red-400',
  },
} as const;

export default function MealPlanCard({
  meal,
  type,
  delay = 0,
}: {
  meal: MealItem;
  type: 'breakfast' | 'lunch' | 'dinner';
  delay?: number;
}) {
  const cfg = MEAL_CONFIG[type];

  return (
    <div
      className={`rounded-2xl border ${cfg.border} ${cfg.bg} p-4 space-y-3 animate-slide-up`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-center gap-2">
        <span className="text-lg">{cfg.emoji}</span>
        <span className={`text-xs font-semibold uppercase tracking-wider ${cfg.text}`}>
          {cfg.label}
        </span>
      </div>

      <h3 className="text-white font-semibold text-sm leading-snug">{meal.name}</h3>

      <div className="flex flex-wrap gap-3 text-xs text-zinc-500">
        <span className="flex items-center gap-1">
          <Clock size={10} />
          {meal.prep_time}
        </span>
        {meal.calories && (
          <span className="flex items-center gap-1">
            <Flame size={10} />
            {meal.calories} cal
          </span>
        )}
      </div>

      <ul className="space-y-1">
        {meal.ingredients.map((ing, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-zinc-400">
            <span className="mt-1.5 w-1 h-1 rounded-full bg-zinc-600 flex-shrink-0" />
            {ing}
          </li>
        ))}
      </ul>

      {meal.notes && (
        <p className="text-xs text-zinc-600 italic border-t border-white/5 pt-2">
          {meal.notes}
        </p>
      )}
    </div>
  );
}
