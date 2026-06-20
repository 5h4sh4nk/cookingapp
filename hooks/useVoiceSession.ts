'use client';

import type { RealtimeItem } from '@openai/agents/realtime';
import { OpenAIRealtimeWebRTC, RealtimeAgent, RealtimeSession } from '@openai/agents/realtime';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

type UseRealtimeOpts = {
  name?: string;
  instructions?: string;
  voice?: string;
  model?: string;
  tools?: any[];
  autoConnect?: boolean;
  sessionEndpoint?: string;
  getSessionRequestInit?: () => Promise<RequestInit>;
  formatAssistantMessage?: (message: string) => string;
  defaultVoiceEnabled?: boolean;
};

export type RealtimeConnectOptions = {
  history?: RealtimeItem[];
  instructions?: string;
  startupMessage?: string | null;
  voiceEnabled?: boolean;
  speakerEnabled?: boolean;
};

export function useOpenAIRealtime({
  name = 'Agent',
  instructions = 'You are a helpful voice agent.',
  voice = 'alloy',
  model = 'gpt-realtime-2',
  tools = [],
  autoConnect = true,
  sessionEndpoint = '/api/session',
  getSessionRequestInit,
  formatAssistantMessage,
  defaultVoiceEnabled = true,
}: UseRealtimeOpts = {}) {
  const [status, setStatus] = useState<
    'idle' | 'requesting-mic' | 'fetching-key' | 'connecting' | 'connected' | 'error'
  >('idle');
  const [isConnected, setIsConnected] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(defaultVoiceEnabled);
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(defaultVoiceEnabled);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isAgentSpeaking, setIsAgentSpeaking] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [agentStream, setAgentStream] = useState<MediaStream | null>(null);

  const sessionRef = useRef<RealtimeSession | null>(null);
  const transportRef = useRef<OpenAIRealtimeWebRTC | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const audioSenderRef = useRef<RTCRtpSender | null>(null);
  const silentAudioContextRef = useRef<AudioContext | null>(null);
  const silentOscillatorRef = useRef<OscillatorNode | null>(null);
  const silentAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const isConnectingRef = useRef(false);
  const pendingConnectPromiseRef = useRef<Promise<void> | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [_initTime] = useState(() => Date.now());
  const lastActivityRef = useRef<number>(_initTime);
  const externalSendHandlerRef = useRef<((event: Event) => void) | null>(null);
  const voiceModeEnabledRef = useRef(defaultVoiceEnabled);
  const speakerEnabledRef = useRef(defaultVoiceEnabled);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const agentDrainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const INACTIVITY_TIMEOUT_MS = 45 * 60 * 1000;

  const readSessionResponse = useCallback(async (response: Response) => {
    const raw = await response.text();
    let payload: { ephemeral_key?: unknown; model?: unknown; error?: unknown } = {};

    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        throw new Error(`Bad /session response ${response.status}: ${raw.slice(0, 140)}`);
      }
    }

    if (!response.ok) {
      const error = typeof payload.error === 'string' ? payload.error : response.statusText;
      throw new Error(`Bad /session response ${response.status}: ${error}`);
    }

    if (typeof payload.ephemeral_key !== 'string' || !payload.ephemeral_key.startsWith('ek_')) {
      throw new Error('Bad /session response: missing valid ephemeral key');
    }

    return {
      ephemeralKey: payload.ephemeral_key,
      sessionModel: typeof payload.model === 'string' ? payload.model : model,
    };
  }, [model]);

  const agent = useMemo(
    () =>
      new RealtimeAgent({
        name,
        instructions,
        tools,
        voice,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, instructions, voice]
  );

  const log = useCallback(
    (...args: unknown[]) => {
      console.log(`[realtime:${name}]`, ...args);
    },
    [name]
  );

  const ensureAudioPlayback = useCallback(
    (audioEl: HTMLAudioElement | null = audioElRef.current) => {
      if (!audioEl) return;
      const playback = audioEl.play();
      if (playback) {
        playback.catch((error) => {
          log('Audio playback could not start:', error);
        });
      }
    },
    [log]
  );

  const setVoiceModeState = useCallback((enabled: boolean) => {
    voiceModeEnabledRef.current = enabled;
    setVoiceModeEnabled(enabled);
  }, []);

  const getSilentAudioTrack = useCallback(() => {
    const existing = silentAudioTrackRef.current;
    if (existing && existing.readyState === 'live') return existing;

    const AudioContextCtor =
      window.AudioContext ||
      (window as typeof window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextCtor) throw new Error('AudioContext not supported');

    const audioContext = new AudioContextCtor();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const destination = audioContext.createMediaStreamDestination();
    gain.gain.value = 0;
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start();

    silentAudioContextRef.current = audioContext;
    silentOscillatorRef.current = oscillator;
    silentAudioTrackRef.current = destination.stream.getAudioTracks()[0];
    return silentAudioTrackRef.current;
  }, []);

  const createTransport = useCallback(
    async (voiceEnabled: boolean, speakerEnabled: boolean) => {
      const audioEl = document.createElement('audio');
      audioEl.autoplay = true;
      audioEl.setAttribute('playsinline', 'true');
      audioEl.style.display = 'none';
      audioEl.muted = !speakerEnabled;
      audioEl.addEventListener('loadedmetadata', () => ensureAudioPlayback(audioEl));
      audioEl.addEventListener('canplay', () => ensureAudioPlayback(audioEl));
      document.body.appendChild(audioEl);
      audioElRef.current = audioEl;

      let stream: MediaStream;
      if (voiceEnabled) {
        setStatus('requesting-mic');
        log('Requesting microphone…');
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const track = stream.getAudioTracks()[0];
        micTrackRef.current = track;
        setMicOn(track.enabled);
        setMicStream(stream);
      } else {
        stream = new MediaStream([getSilentAudioTrack()]);
        micTrackRef.current = null;
        setMicOn(false);
      }
      speakerEnabledRef.current = speakerEnabled;
      setSpeakerOn(speakerEnabled);
      setVoiceModeState(voiceEnabled);

      const transport = new OpenAIRealtimeWebRTC({
        mediaStream: stream,
        audioElement: audioEl,
        changePeerConnection: (peerConnection) => {
          const sdkOnTrack = peerConnection.ontrack;
          peerConnection.ontrack = (event) => {
            sdkOnTrack?.call(peerConnection, event);
            const [remoteStream] = event.streams;
            if (remoteStream) {
              remoteStreamRef.current = remoteStream;
              setAgentStream(remoteStream);
              if (speakerEnabledRef.current) {
                audioEl.srcObject = remoteStream;
                audioEl.muted = false;
                ensureAudioPlayback(audioEl);
              } else {
                audioEl.srcObject = null;
              }
            }
          };
          audioSenderRef.current =
            peerConnection
              .getSenders()
              .find((sender) => sender.track?.kind === 'audio') ?? null;
          return peerConnection;
        },
      });

      transportRef.current = transport;
      return transport;
    },
    [ensureAudioPlayback, getSilentAudioTrack, log, setVoiceModeState]
  );

  const emitUser = (text: string) =>
    window.dispatchEvent(new CustomEvent('oai:user', { detail: text }));

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const disconnect = useCallback(() => {
    isConnectingRef.current = false;
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    if (externalSendHandlerRef.current) {
      window.removeEventListener('oai:send', externalSendHandlerRef.current);
      externalSendHandlerRef.current = null;
    }
    if (typeof window !== 'undefined' && (window as any).__oaiSession === sessionRef.current) {
      delete (window as any).__oaiSession;
    }
    sessionRef.current?.close?.();
    transportRef.current?.close?.();
    micTrackRef.current?.stop?.();
    silentAudioTrackRef.current?.stop?.();
    try {
      silentOscillatorRef.current?.stop();
    } catch {
      // already stopped
    }
    void silentAudioContextRef.current?.close?.();
    if (audioElRef.current) {
      audioElRef.current.remove();
      audioElRef.current = null;
    }
    sessionRef.current = null;
    transportRef.current = null;
    micTrackRef.current = null;
    audioSenderRef.current = null;
    silentAudioTrackRef.current = null;
    silentOscillatorRef.current = null;
    silentAudioContextRef.current = null;
    remoteStreamRef.current = null;
    if (agentDrainTimerRef.current) {
      clearTimeout(agentDrainTimerRef.current);
      agentDrainTimerRef.current = null;
    }
    setIsConnected(false);
    setMicOn(false);
    setMicStream(null);
    setAgentStream(null);
    setIsAgentSpeaking(false);
    setIsUserSpeaking(false);
    setVoiceModeState(false);
    speakerEnabledRef.current = false;
    setSpeakerOn(false);
    setStatus('idle');
    log('Disconnected.');
  }, [log, setVoiceModeState]);

  const connect = useCallback(
    async (options: RealtimeConnectOptions = {}) => {
      if (sessionRef.current) return;
      if (pendingConnectPromiseRef.current) {
        await pendingConnectPromiseRef.current;
        return;
      }
      if (isConnectingRef.current) return;
      isConnectingRef.current = true;

      let _resolve!: () => void;
      let _reject!: (err: unknown) => void;
      pendingConnectPromiseRef.current = new Promise<void>((res, rej) => {
        _resolve = res;
        _reject = rej;
      });

      try {
        const requestedVoiceEnabled = options.voiceEnabled ?? voiceModeEnabledRef.current;
        const requestedSpeakerEnabled = options.speakerEnabled ?? speakerEnabledRef.current;
        const transport =
          transportRef.current ??
          (await createTransport(requestedVoiceEnabled, requestedSpeakerEnabled));

        setStatus('fetching-key');
        log('Fetching ephemeral key…');
        const sessionInit = getSessionRequestInit
          ? await getSessionRequestInit()
          : undefined;
        const r = await fetch(sessionEndpoint, sessionInit);
        const { ephemeralKey, sessionModel } = await readSessionResponse(r);

        const activeAgent = options.instructions
          ? new RealtimeAgent({ name, instructions: options.instructions, tools, voice })
          : agent;

        const session = new RealtimeSession(activeAgent, {
          transport,
          model: sessionModel,
          config: {
            outputModalities: ['audio'],
            audio: { output: { voice } },
          },
        });

        session.on('error', (e) => {
          log('Session error:', e);
          setStatus('error');
        });

        setStatus('connecting');
        log('Connecting via WebRTC…');
        await session.connect({ apiKey: ephemeralKey });

        if (typeof window !== 'undefined') {
          (window as any).__oaiSession = session;
        }

        // Swallow sendEvent errors when data channel drops mid-session
        const sessionTransport = session.transport as any;
        if (typeof sessionTransport.sendEvent === 'function') {
          const origSendEvent = sessionTransport.sendEvent.bind(sessionTransport);
          sessionTransport.sendEvent = (event: any) => {
            try {
              origSendEvent(event);
            } catch (err) {
              log('sendEvent failed (channel closed):', err);
            }
          };
        }

        if (options.history?.length) {
          session.updateHistory(options.history);
        }

        if (externalSendHandlerRef.current) {
          window.removeEventListener('oai:send', externalSendHandlerRef.current);
        }
        const onExternalSend = (e: Event) => {
          const text = (e as CustomEvent<string>).detail?.trim();
          if (!text) return;
          lastActivityRef.current = Date.now();
          try {
            session.sendMessage(text);
          } catch (err) {
            log('sendMessage failed:', err);
          }
        };
        externalSendHandlerRef.current = onExternalSend;
        window.addEventListener('oai:send', onExternalSend);

        const voiceState = { responseStarted: false };

        session.transport.on('*', (evt: any) => {
          switch (evt?.type) {
            case 'conversation.item.input_audio_transcription.completed':
              lastActivityRef.current = Date.now();
              emitUser(evt.transcript ?? evt.text ?? '');
              setIsUserSpeaking(false);
              break;

            case 'response.created':
              voiceState.responseStarted = false;
              if (agentDrainTimerRef.current) {
                clearTimeout(agentDrainTimerRef.current);
                agentDrainTimerRef.current = null;
              }
              setIsAgentSpeaking(true);
              setIsUserSpeaking(false);
              window.dispatchEvent(new CustomEvent('oai:assistant:start'));
              break;

            case 'response.audio.transcript.delta':
            case 'response.output_audio_transcript.delta':
            case 'response.text.delta':
            case 'response.output_text.delta':
              if (evt.delta) {
                voiceState.responseStarted = true;
                window.dispatchEvent(
                  new CustomEvent('oai:assistant:delta', { detail: evt.delta as string })
                );
              }
              break;

            case 'response.done':
            case 'response.completed': {
              lastActivityRef.current = Date.now();
              const out = (evt?.response?.output ?? []) as any[];
              const parts: string[] = [];
              for (const item of out) {
                for (const c of (item?.content ?? []) as any[]) {
                  if (c?.type === 'output_text' && c?.text) parts.push(c.text as string);
                  if (c?.type === 'output_audio' && c?.transcript) parts.push(c.transcript as string);
                }
              }
              const finalText = parts.join(' ').trim();
              window.dispatchEvent(
                new CustomEvent('oai:assistant:done', {
                  detail: formatAssistantMessage?.(finalText) ?? finalText,
                })
              );
              agentDrainTimerRef.current = setTimeout(() => {
                setIsAgentSpeaking(false);
                agentDrainTimerRef.current = null;
              }, 3000);
              break;
            }

            case 'input_audio_buffer.speech_started':
              if (agentDrainTimerRef.current) {
                clearTimeout(agentDrainTimerRef.current);
                agentDrainTimerRef.current = null;
              }
              setIsAgentSpeaking(false);
              setIsUserSpeaking(true);
              break;

            case 'input_audio_buffer.speech_stopped':
              setIsUserSpeaking(false);
              break;

            case 'response.audio.delta':
            case 'response.output_audio.delta':
              if (agentDrainTimerRef.current) {
                clearTimeout(agentDrainTimerRef.current);
                agentDrainTimerRef.current = null;
              }
              setIsAgentSpeaking(true);
              setIsUserSpeaking(false);
              break;

            case 'response.cancelled':
              if (agentDrainTimerRef.current) {
                clearTimeout(agentDrainTimerRef.current);
                agentDrainTimerRef.current = null;
              }
              setIsAgentSpeaking(false);
              break;
          }
        });

        try {
          await (session as any).update?.({
            turn_detection: { type: 'server_vad', threshold: 0.3 },
          });
        } catch {
          (session as any).setTurnDetection?.({ type: 'server_vad', threshold: 0.3 });
        }

        (session as any).enableInputTranscription?.({});

        sessionRef.current = session;
        isConnectingRef.current = false;
        setIsConnected(true);
        setStatus('connected');
        log(`Connected. Mic: ${requestedVoiceEnabled}, Speaker: ${requestedSpeakerEnabled}`);

        keepAliveRef.current = setInterval(() => {
          if (Date.now() - lastActivityRef.current > INACTIVITY_TIMEOUT_MS) {
            log('45 min inactivity — disconnecting.');
            disconnect();
            return;
          }
          try {
            (session.transport as any).sendEvent?.({ type: 'input_audio_buffer.clear' });
          } catch {
            // ignore
          }
        }, 20_000);

        const startupMessage =
          options.startupMessage === undefined ? 'hi' : options.startupMessage;
        if (startupMessage) {
          session.sendMessage(startupMessage);
        }

        _resolve();
      } catch (err) {
        isConnectingRef.current = false;
        log('Failed to connect:', err);
        setStatus('error');
        _reject(err);
        throw err;
      } finally {
        pendingConnectPromiseRef.current = null;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      agent,
      createTransport,
      disconnect,
      formatAssistantMessage,
      getSessionRequestInit,
      instructions,
      log,
      model,
      name,
      readSessionResponse,
      sessionEndpoint,
      voice,
    ]
  );

  const getAudioSender = useCallback(() => {
    if (audioSenderRef.current) return audioSenderRef.current;
    const connectionState = transportRef.current?.connectionState;
    if (connectionState?.status === 'connected' || connectionState?.status === 'connecting') {
      audioSenderRef.current =
        connectionState.peerConnection
          .getSenders()
          .find((sender) => sender.track?.kind === 'audio') ?? null;
    }
    return audioSenderRef.current;
  }, []);

  const setSpeakerEnabled = useCallback(
    (enabled: boolean) => {
      speakerEnabledRef.current = enabled;
      const audioEl = audioElRef.current;
      if (audioEl) {
        if (enabled) {
          const stream = remoteStreamRef.current;
          if (stream) audioEl.srcObject = stream;
          audioEl.muted = false;
          ensureAudioPlayback(audioEl);
        } else {
          audioEl.srcObject = null;
          audioEl.muted = true;
        }
      }
      setSpeakerOn(enabled);
    },
    [ensureAudioPlayback]
  );

  const setVoiceEnabled = useCallback(
    async (enabled: boolean) => {
      if (enabled === voiceModeEnabledRef.current) return;
      if (enabled) {
        log('Enabling voice mode.');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const track = stream.getAudioTracks()[0];
        const sender = getAudioSender();
        if (sender) await sender.replaceTrack(track);
        const previousMicTrack = micTrackRef.current;
        if (previousMicTrack && previousMicTrack !== track) previousMicTrack.stop();
        micTrackRef.current = track;
        setMicOn(track.enabled);
        setMicStream(stream);
        setVoiceModeState(true);
        return;
      }
      log('Disabling voice mode.');
      const silentTrack = getSilentAudioTrack();
      const sender = getAudioSender();
      if (sender) await sender.replaceTrack(silentTrack);
      micTrackRef.current?.stop?.();
      micTrackRef.current = null;
      setMicStream(null);
      try {
        (sessionRef.current?.transport as any)?.sendEvent?.({ type: 'input_audio_buffer.clear' });
      } catch {
        // ignore
      }
      setMicOn(false);
      setVoiceModeState(false);
    },
    [getAudioSender, getSilentAudioTrack, log, setVoiceModeState]
  );

  const setMicEnabled = useCallback(
    (enabled: boolean) => {
      void setVoiceEnabled(enabled);
    },
    [setVoiceEnabled]
  );

  const toggleMic = useCallback(() => {
    void setVoiceEnabled(!voiceModeEnabledRef.current);
  }, [setVoiceEnabled]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerEnabled(!speakerEnabledRef.current);
  }, [setSpeakerEnabled]);

  const sendText = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (!sessionRef.current) {
        await connect({
          voiceEnabled: false,
          speakerEnabled: speakerEnabledRef.current,
          startupMessage: null,
        });
      }

      const session = sessionRef.current;
      if (!session) throw new Error('Realtime session is not connected');

      lastActivityRef.current = Date.now();
      emitUser(trimmed);
      session.sendMessage(trimmed);
    },
    [connect]
  );

  useEffect(() => {
    if (autoConnect) connect().catch(() => {});
    return () => disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    status,
    isConnected,
    micOn,
    speakerOn,
    voiceModeEnabled,
    isUserSpeaking,
    isAgentSpeaking,
    connect,
    disconnect,
    toggleMic,
    setMicEnabled,
    setVoiceEnabled,
    toggleSpeaker,
    setSpeakerEnabled,
    sendText,
    micStream,
    agentStream,
    session: sessionRef,
    transport: transportRef,
  };
}
