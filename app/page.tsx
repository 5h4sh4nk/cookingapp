'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChefHat,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import MealPlanCard from '@/components/MealPlanCard';
import GroceryList from '@/components/GroceryList';
import BudgetBadge from '@/components/BudgetBadge';
import SubstitutionCard from '@/components/SubstitutionCard';
import { useOpenAIRealtime } from '@/hooks/useVoiceSession';
import {
  makeCookingTools,
  COOKING_INSTRUCTIONS,
} from '@/lib/cookingAgent';
import type {
  MealPlan,
  GroceryList as GroceryListType,
  Substitution,
  Budget,
} from '@/lib/cookingAgent';

// VoiceWave uses canvas APIs — load only on client
const VoiceWave = dynamic(() => import('@/components/VoiceWave'), { ssr: false });

type Message = {
  id: number;
  role: 'user' | 'assistant';
  text: string;
};

export default function Home() {
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null);
  const [groceryList, setGroceryList] = useState<GroceryListType | null>(null);
  const [substitutions, setSubstitutions] = useState<Substitution[]>([]);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [textInput, setTextInput] = useState('');
  const msgIdRef = useRef(0);
  const transcriptRef = useRef<HTMLDivElement>(null);

  const tools = useMemo(() => makeCookingTools(), []);

  const {
    status,
    isConnected,
    isUserSpeaking,
    isAgentSpeaking,
    connect,
    disconnect,
    toggleMic,
    toggleSpeaker,
    sendText,
    micOn,
    speakerOn,
    micStream,
    agentStream,
  } = useOpenAIRealtime({
    name: 'Chef Aria',
    instructions: COOKING_INSTRUCTIONS,
    voice: 'alloy',
    model: 'gpt-realtime-2',
    tools,
    autoConnect: false,
    defaultVoiceEnabled: false,
  });

  // Listen to cooking tool events
  useEffect(() => {
    const onMealPlan = (e: Event) =>
      setMealPlan((e as CustomEvent<MealPlan>).detail);
    const onGroceryList = (e: Event) =>
      setGroceryList((e as CustomEvent<GroceryListType>).detail);
    const onSubstitution = (e: Event) =>
      setSubstitutions((prev) => [...prev, (e as CustomEvent<Substitution>).detail]);
    const onBudget = (e: Event) =>
      setBudget((e as CustomEvent<Budget>).detail);

    window.addEventListener('cooking:meal-plan', onMealPlan);
    window.addEventListener('cooking:grocery-list', onGroceryList);
    window.addEventListener('cooking:substitution', onSubstitution);
    window.addEventListener('cooking:budget', onBudget);
    return () => {
      window.removeEventListener('cooking:meal-plan', onMealPlan);
      window.removeEventListener('cooking:grocery-list', onGroceryList);
      window.removeEventListener('cooking:substitution', onSubstitution);
      window.removeEventListener('cooking:budget', onBudget);
    };
  }, []);

  // Listen to voice transcript events
  useEffect(() => {
    const onUser = (e: Event) => {
      const text = (e as CustomEvent<string>).detail?.trim();
      if (!text) return;
      setMessages((prev) => [
        ...prev,
        { id: ++msgIdRef.current, role: 'user', text },
      ]);
    };

    const onStart = () => setStreamingText('');

    const onDelta = (e: Event) => {
      const delta = (e as CustomEvent<string>).detail;
      if (delta) setStreamingText((prev) => prev + delta);
    };

    const onDone = (e: Event) => {
      const text = (e as CustomEvent<string>).detail?.trim();
      setStreamingText('');
      if (text) {
        setMessages((prev) => [
          ...prev,
          { id: ++msgIdRef.current, role: 'assistant', text },
        ]);
      }
    };

    window.addEventListener('oai:user', onUser);
    window.addEventListener('oai:assistant:start', onStart);
    window.addEventListener('oai:assistant:delta', onDelta);
    window.addEventListener('oai:assistant:done', onDone);
    return () => {
      window.removeEventListener('oai:user', onUser);
      window.removeEventListener('oai:assistant:start', onStart);
      window.removeEventListener('oai:assistant:delta', onDelta);
      window.removeEventListener('oai:assistant:done', onDone);
    };
  }, []);

  // Auto-scroll transcript
  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTop = transcriptRef.current.scrollHeight;
    }
  }, [messages, streamingText]);

  const handleStart = useCallback(() => {
    connect({
      voiceEnabled: true,
      speakerEnabled: true,
      startupMessage: 'hi',
    }).catch(console.error);
  }, [connect]);

  const handleReset = useCallback(() => {
    disconnect();
    setMealPlan(null);
    setGroceryList(null);
    setSubstitutions([]);
    setBudget(null);
    setMessages([]);
    setStreamingText('');
    setTextInput('');
  }, [disconnect]);

  const waveState = isUserSpeaking ? 'user' : isAgentSpeaking ? 'agent' : 'idle';
  const isLoading = ['requesting-mic', 'fetching-key', 'connecting'].includes(status);
  const hasResults = mealPlan || groceryList || substitutions.length > 0 || budget;
  const canSendText = textInput.trim().length > 0 && !isLoading;

  const handleTextSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const text = textInput.trim();
      if (!text || isLoading) return;
      setTextInput('');
      sendText(text).catch(console.error);
    },
    [isLoading, sendText, textInput]
  );

  return (
    <div className="min-h-screen bg-[#080809] text-white flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b border-white/[0.06] bg-[#080809]/80 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center">
            <ChefHat size={15} className="text-amber-400" />
          </div>
          <div>
            <span className="font-semibold text-sm text-white">Chef Aria</span>
            <span className="text-xs text-zinc-600 ml-1.5">AI Meal Planner</span>
          </div>
        </div>
        {isConnected && (
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors py-1 px-2 rounded-lg hover:bg-white/5"
          >
            <RotateCcw size={11} />
            New Plan
          </button>
        )}
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8 flex flex-col gap-8">
        {/* Voice Interface */}
        <section className="flex flex-col items-center gap-5">
          {/* Waveform */}
          <div className="w-full h-16">
            <VoiceWave
              state={waveState}
              height={64}
              micStream={micStream}
              agentStream={agentStream}
            />
          </div>

          {/* Status text */}
          <div className="text-center min-h-10 flex flex-col items-center justify-center gap-1">
            {!isConnected ? (
              <>
                <p className="text-zinc-400 text-sm">
                  {status === 'idle' && 'Plan your meals for the day with voice or text'}
                  {status === 'requesting-mic' && 'Requesting microphone access...'}
                  {status === 'fetching-key' && 'Connecting to Chef Aria...'}
                  {status === 'connecting' && 'Starting session...'}
                  {status === 'error' && '⚠️ Connection failed — check your API key and try again'}
                </p>
              </>
            ) : (
              <p className="text-sm text-zinc-400">
                {isUserSpeaking
                  ? '🎤 Listening...'
                  : isAgentSpeaking
                  ? '👨‍🍳 Chef Aria is speaking...'
                  : micOn
                  ? '● Ready — speak to Chef Aria'
                  : '🔇 Mic is off'}
              </p>
            )}
          </div>

          {/* Controls */}
          {!isConnected ? (
            <button
              onClick={handleStart}
              disabled={isLoading}
              className="flex items-center gap-2 px-7 py-3 bg-amber-500 hover:bg-amber-400 active:scale-95 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:cursor-not-allowed text-black font-semibold rounded-full transition-all text-sm shadow-lg shadow-amber-500/20"
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Mic size={16} />
              )}
              {isLoading ? 'Connecting...' : 'Start Planning'}
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button
                onClick={toggleMic}
                title={micOn ? 'Mute mic' : 'Unmute mic'}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  micOn
                    ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-lg shadow-amber-500/25'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400'
                }`}
              >
                {micOn ? <Mic size={18} /> : <MicOff size={18} />}
              </button>
              <button
                onClick={toggleSpeaker}
                title={speakerOn ? 'Mute speaker' : 'Unmute speaker'}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  speakerOn
                    ? 'bg-zinc-700 hover:bg-zinc-600 text-zinc-200'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-600'
                }`}
              >
                {speakerOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
            </div>
          )}
        </section>

        <form
          onSubmit={handleTextSubmit}
          className="flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] p-1.5 focus-within:border-amber-400/40 focus-within:bg-white/[0.06] transition-colors"
        >
          <input
            value={textInput}
            onChange={(event) => setTextInput(event.target.value)}
            disabled={isLoading}
            placeholder={
              isConnected
                ? 'Message Chef Aria'
                : 'Type to start without the microphone'
            }
            className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canSendText}
            title="Send message"
            className="w-9 h-9 rounded-full bg-amber-500 text-black flex items-center justify-center transition-all hover:bg-amber-400 active:scale-95 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed"
          >
            {isLoading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </form>

        {/* Transcript */}
        {(messages.length > 0 || streamingText) && (
          <section
            ref={transcriptRef}
            className="max-h-56 overflow-y-auto space-y-3 pr-1"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-2 ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-6 h-6 rounded-full bg-amber-500/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <ChefHat size={11} className="text-amber-400" />
                  </div>
                )}
                <div
                  className={`max-w-xs px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-zinc-800 text-zinc-200 rounded-tr-sm'
                      : 'bg-amber-500/10 text-amber-50 rounded-tl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {streamingText && (
              <div className="flex gap-2 justify-start">
                <div className="w-6 h-6 rounded-full bg-amber-500/15 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <ChefHat size={11} className="text-amber-400" />
                </div>
                <div className="max-w-xs px-3.5 py-2.5 rounded-2xl rounded-tl-sm text-sm leading-relaxed bg-amber-500/10 text-amber-50">
                  {streamingText}
                  <span className="inline-block w-0.5 h-3.5 bg-amber-400/70 ml-0.5 align-middle animate-pulse" />
                </div>
              </div>
            )}
          </section>
        )}

        {/* Results — cards pop in as tools fire */}
        {hasResults && (
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-zinc-800" />
              <span className="text-xs text-zinc-600 uppercase tracking-widest whitespace-nowrap">
                Your Cooking Plan
              </span>
              <div className="flex-1 h-px bg-zinc-800" />
            </div>

            {/* Meal cards */}
            {mealPlan && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <MealPlanCard meal={mealPlan.breakfast} type="breakfast" delay={0} />
                <MealPlanCard meal={mealPlan.lunch} type="lunch" delay={80} />
                <MealPlanCard meal={mealPlan.dinner} type="dinner" delay={160} />
              </div>
            )}

            {/* Substitution cards */}
            {substitutions.map((sub, i) => (
              <SubstitutionCard key={i} data={sub} />
            ))}

            {/* Grocery + budget side by side */}
            {(groceryList || budget) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {groceryList && <GroceryList data={groceryList} />}
                {budget && <BudgetBadge data={budget} />}
              </div>
            )}
          </section>
        )}

        {/* Landing state */}
        {!isConnected && !hasResults && status === 'idle' && (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="text-5xl select-none">🍳</div>
            <div className="space-y-1.5">
              <p className="text-zinc-400 text-sm max-w-xs mx-auto">
                Tell Chef Aria about your day, preferences, and budget — she'll build your
                full meal plan with a grocery list.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {['Vegetarian', 'Budget-friendly', 'Quick meals', 'Family of 4'].map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2.5 py-1 rounded-full bg-white/5 text-zinc-500 border border-white/[0.06]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
