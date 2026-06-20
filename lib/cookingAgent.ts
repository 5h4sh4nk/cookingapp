import { tool } from '@openai/agents';
import { z } from 'zod';

export type MealItem = {
  name: string;
  ingredients: string[];
  prep_time: string;
  calories?: number;
  notes?: string;
};

export type MealPlan = {
  breakfast: MealItem;
  lunch: MealItem;
  dinner: MealItem;
  servings?: number;
};

export type GroceryList = {
  items: Array<{
    item: string;
    quantity: string;
    estimated_cost?: string;
    category?: 'produce' | 'dairy' | 'meat' | 'pantry' | 'spices' | 'other';
  }>;
  total_estimated_cost?: string;
};

export type Substitution = {
  original: string;
  reason: string;
  alternatives: Array<{ name: string; notes?: string }>;
};

export type Budget = {
  total_estimated: string;
  budget: string;
  feasible: boolean;
  percentage_used?: number;
  savings_tip?: string;
};

export const COOKING_INSTRUCTIONS = `You are Chef Aria, a warm and enthusiastic personal cooking assistant. Your mission is to create a personalized daily meal plan through natural, friendly conversation.

CONVERSATION FLOW:
1. Greet warmly and introduce yourself as Chef Aria
2. Ask 1-2 natural questions to understand the user's day and preferences (never a checklist all at once)
3. Gather through conversation: dietary needs, how many people, budget, time available, ingredients to use or avoid
4. Once you have 2-3 key facts, proactively call generate_meal_plan — don't wait for everything
5. Immediately call generate_grocery_list after the meal plan
6. If they mentioned dietary restrictions, call suggest_substitution for any conflicting ingredients
7. If they mentioned a budget, call check_budget

TOOL CALLING RULES:
- Be proactive — call tools as soon as you have enough info, don't ask for permission
- Always call generate_grocery_list right after generate_meal_plan
- After tools run, briefly describe the highlights in 1-2 warm sentences
- Offer adjustments naturally ("Want me to swap anything out?")

VOICE STYLE (this is spoken audio):
- Short, natural sentences — max 2-3 sentences per response
- Warm and conversational, like a friend who loves cooking
- Use food-related expressions: "delicious", "nourishing", "fresh"
- Speak numbers and currency as words: "five hundred rupees" not "₹500", "fifteen minutes" not "15 mins"
- Never read out the full ingredient list aloud — just highlight the dish names`;

const mealItemSchema = z.object({
  name: z.string().describe('Name of the dish'),
  ingredients: z.array(z.string()).describe('List of ingredients needed'),
  prep_time: z.string().describe('Preparation + cook time, e.g. "20 minutes"'),
  calories: z.number().optional().describe('Approximate calories per serving'),
  notes: z.string().optional().describe('Cooking tips or dietary notes'),
});

export function makeCookingTools() {
  return [
    tool({
      name: 'generate_meal_plan',
      description:
        "Generate a personalized Breakfast, Lunch, and Dinner meal plan based on the user's preferences from the conversation. Call this proactively once you have basic context.",
      parameters: z.object({
        breakfast: mealItemSchema,
        lunch: mealItemSchema,
        dinner: mealItemSchema,
        servings: z
          .number()
          .optional()
          .describe('Number of people the plan is for'),
      }),
      execute: async (params) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cooking:meal-plan', { detail: params })
          );
        }
        return `Meal plan displayed to user: ${params.breakfast.name} for breakfast, ${params.lunch.name} for lunch, ${params.dinner.name} for dinner. Now call generate_grocery_list.`;
      },
    }),

    tool({
      name: 'generate_grocery_list',
      description:
        'Generate a consolidated grocery shopping list from all meals in the plan. Call this immediately after generate_meal_plan.',
      parameters: z.object({
        items: z.array(
          z.object({
            item: z.string().describe('Ingredient name'),
            quantity: z.string().describe('Amount needed, e.g. "2 cups"'),
            estimated_cost: z
              .string()
              .optional()
              .describe('Cost estimate, e.g. "₹30"'),
            category: z
              .enum(['produce', 'dairy', 'meat', 'pantry', 'spices', 'other'])
              .optional(),
          })
        ),
        total_estimated_cost: z
          .string()
          .optional()
          .describe('Total grocery cost estimate'),
      }),
      execute: async (params) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cooking:grocery-list', { detail: params })
          );
        }
        return `Grocery list with ${params.items.length} items displayed to user.`;
      },
    }),

    tool({
      name: 'suggest_substitution',
      description:
        'Suggest ingredient substitutions for dietary restrictions, allergies, or missing items. Call when the meal plan contains something the user cannot eat.',
      parameters: z.object({
        original: z.string().describe('The ingredient that needs substituting'),
        reason: z
          .string()
          .describe('Why a substitution is needed (allergy, preference, etc.)'),
        alternatives: z.array(
          z.object({
            name: z.string().describe('Substitute ingredient name'),
            notes: z
              .string()
              .optional()
              .describe('Taste or texture difference to note'),
          })
        ),
      }),
      execute: async (params) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cooking:substitution', { detail: params })
          );
        }
        return `Substitution card for "${params.original}" shown to user.`;
      },
    }),

    tool({
      name: 'check_budget',
      description:
        "Check if the meal plan's grocery cost fits within the user's stated budget. Call when the user mentioned a budget.",
      parameters: z.object({
        total_estimated: z
          .string()
          .describe('Total estimated grocery cost for the day'),
        budget: z.string().describe("User's stated budget"),
        feasible: z
          .boolean()
          .describe('Whether the plan fits within budget'),
        percentage_used: z
          .number()
          .optional()
          .describe('Percentage of budget used, 0-100+'),
        savings_tip: z
          .string()
          .optional()
          .describe('Practical tip to save money if over budget'),
      }),
      execute: async (params) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('cooking:budget', { detail: params })
          );
        }
        return `Budget check displayed: ${params.feasible ? 'within budget' : 'over budget'} (${params.total_estimated} vs ${params.budget}).`;
      },
    }),
  ];
}
