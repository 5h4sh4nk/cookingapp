'use client';

import { useEffect, useRef } from 'react';

export type WaveState = 'idle' | 'user' | 'agent';

const BAR_W = 3;
const BAR_GAP = 2;
const FREQ_RANGE = 0.4;

// Amber/orange for agent (cooking theme), green for user
const COLOR: Record<WaveState, string> = {
  idle: 'rgba(255,255,255,0.07)',
  user: '#22c55e',
  agent: '#f97316',
};

function makeAnalyser(stream: MediaStream): { analyser: AnalyserNode; ctx: AudioContext } {
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.82;
  ctx.createMediaStreamSource(stream).connect(analyser);
  return { analyser, ctx };
}

function bellWeight(i: number, total: number) {
  const x = (i / (total - 1)) * 2 - 1;
  return 0.55 + 0.45 * Math.exp(-x * x * 2.5);
}

export default function VoiceWave({
  state,
  height = 40,
  micStream,
  agentStream,
}: {
  state: WaveState;
  height?: number;
  micStream?: MediaStream | null;
  agentStream?: MediaStream | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<WaveState>(state);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const agentAnalyserRef = useRef<AnalyserNode | null>(null);
  const agentCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    micAnalyserRef.current = null;
    micCtxRef.current?.close().catch(() => {});
    micCtxRef.current = null;
    if (!micStream) return;
    const { analyser, ctx } = makeAnalyser(micStream);
    micAnalyserRef.current = analyser;
    micCtxRef.current = ctx;
    return () => {
      micAnalyserRef.current = null;
      ctx.close().catch(() => {});
    };
  }, [micStream]);

  useEffect(() => {
    agentAnalyserRef.current = null;
    agentCtxRef.current?.close().catch(() => {});
    agentCtxRef.current = null;
    if (!agentStream) return;
    const { analyser, ctx } = makeAnalyser(agentStream);
    agentAnalyserRef.current = analyser;
    agentCtxRef.current = ctx;
    return () => {
      agentAnalyserRef.current = null;
      ctx.close().catch(() => {});
    };
  }, [agentStream]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    let t = 0;

    const resize = () => {
      canvas.width = canvas.offsetWidth * dpr;
      canvas.height = height * dpr;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    let animId: number;

    const draw = () => {
      const s = stateRef.current;
      t += 0.04;

      const W = canvas.width / dpr;
      const H = canvas.height / dpr;
      const maxH = H * 0.85;
      const minH = H * 0.06;
      const count = Math.max(1, Math.floor(W / (BAR_W + BAR_GAP)));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = COLOR[s];

      const micA = micAnalyserRef.current;
      const agentA = agentAnalyserRef.current;
      const activeAnalyser = s === 'user' ? micA : s === 'agent' ? agentA : null;

      let freqData: Uint8Array<ArrayBuffer> | null = null;
      let usableBins = 0;
      if (activeAnalyser) {
        freqData = new Uint8Array(activeAnalyser.frequencyBinCount) as Uint8Array<ArrayBuffer>;
        activeAnalyser.getByteFrequencyData(freqData);
        usableBins = Math.floor(freqData.length * FREQ_RANGE);
      }

      for (let i = 0; i < count; i++) {
        const bell = bellWeight(i, count);
        let val: number;

        if (freqData && usableBins > 0) {
          const binIdx = Math.round((i / count) * (usableBins - 1));
          val = (freqData[binIdx] / 255) * bell;
        } else if (s === 'idle') {
          val = (Math.sin(t * 0.9 + (i / count) * Math.PI * 3) * 0.5 + 0.5) * 0.08 * bell;
        } else {
          const norm = i / count;
          const a = Math.sin(t * 2.8 + norm * Math.PI * 2.5) * 0.5 + 0.5;
          const b = Math.sin(t * 1.7 + norm * Math.PI * 4.2 + 1.1) * 0.4 + 0.4;
          val = (a * 0.6 + b * 0.4) * 0.7 * bell;
        }

        const bh = minH + val * (maxH - minH);
        const x = i * (BAR_W + BAR_GAP);
        const y = (H - bh) / 2;

        ctx.beginPath();
        ctx.roundRect(x, y, BAR_W, bh, 1.5);
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, [height]);

  return <canvas ref={canvasRef} style={{ width: '100%', height, display: 'block' }} />;
}
