'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, BrainCircuit } from 'lucide-react';
import { KioskIdentityPanel } from '@/components/client/kiosk/KioskIdentityPanel';
import {
  KioskRunbookStepper,
  type KioskRunbookView,
} from '@/components/client/kiosk/KioskRunbookStepper';
import { KioskSolutionsPanel, type KioskSolution } from '@/components/client/kiosk/KioskSolutionsPanel';
import { useKioskVisit } from '@/components/client/kiosk/useKioskVisit';
import { Visualizer } from '@/components/client/kiosk/Visualizer';
import { kioskCopy } from '@/lib/kiosk/copy';
import { parseNumberedSteps, type KioskIntent } from '@/lib/kiosk/intents';
import { speakKioskText, stopKioskSpeech } from '@/lib/kiosk/speech';

interface WhisperSegment {
  text?: string;
  completed?: boolean;
}

interface WhisperMessage {
  text?: string;
  isFinal?: boolean;
  is_final?: boolean;
  message?: string;
  status?: string;
  segments?: WhisperSegment[];
}

interface IntentResult {
  shouldSearch?: boolean;
  searchQuery?: string;
  intent?: KioskIntent;
  urgency?: 'low' | 'normal' | 'high';
  suggestedRunbookIds?: string[];
}

interface AttemptedStep {
  title: string;
  result: string;
}

function extractWhisperText(data: WhisperMessage): string {
  const fromSegments = (data.segments ?? [])
    .map((segment) => segment.text?.trim() ?? '')
    .filter(Boolean)
    .join(' ')
    .trim();
  return fromSegments || data.text?.trim() || '';
}

function whisperTranscriptIsFinal(data: WhisperMessage): boolean {
  if (data.isFinal === true || data.is_final === true) {
    return true;
  }
  const segments = data.segments ?? [];
  if (segments.length === 0) {
    return false;
  }
  return segments[segments.length - 1]?.completed === true;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

type ClientLanguage = 'no' | 'en' | 'sv' | 'da';
type FileAccessMode = 'all_public' | 'selected_files';

export interface WhisperKioskClientProps {
  teamId: string;
  teamName: string;
  clientCode: string;
  displayName: string;
  language?: ClientLanguage;
  fileAccessMode?: FileAccessMode;
  allowedFileIds?: string[];
  locationId?: string;
  building?: string;
}

const ENERGY_THRESHOLD = 0.01;
const SILENCE_DURATION = 1500;
const INTENT_DELAY = 700;
const MIN_INTENT_CHARS = 8;
const WHISPER_READY_TIMEOUT_MS = 90_000;
const DEFAULT_WHISPER_URL = 'wss://whisper.heyklever.app';

function whisperLanguage(language: ClientLanguage): 'no' | 'en' {
  return language === 'en' ? 'en' : 'no';
}

function TypewriterText({ text }: { text: string }) {
  const [displayedText, setDisplayedText] = useState('');

  useEffect(() => {
    setDisplayedText('');
    if (!text) return;

    let index = 0;
    const intervalId = setInterval(() => {
      index += 1;
      setDisplayedText(text.slice(0, index));
      if (index >= text.length) clearInterval(intervalId);
    }, 15);

    return () => clearInterval(intervalId);
  }, [text]);

  return <p>{displayedText}</p>;
}

export function WhisperKioskClient({
  teamId,
  teamName,
  clientCode,
  displayName,
  language = 'no',
  fileAccessMode = 'all_public',
  allowedFileIds,
  locationId,
  building,
}: WhisperKioskClientProps) {
  const copy = kioskCopy(language);
  const [isRecording, setIsRecording] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const transcriptRef = useRef<string>('');
  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [n8nResponse, setN8nResponse] = useState<string | null>(null);
  const [isProcessingRAG, setIsProcessingRAG] = useState(false);
  const [isUnderstanding, setIsUnderstanding] = useState(false);
  const [liveHits, setLiveHits] = useState<KioskSolution[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [liveSearched, setLiveSearched] = useState(false);
  const [popularHits, setPopularHits] = useState<KioskSolution[]>([]);
  const [popularLoading, setPopularLoading] = useState(true);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [intent, setIntent] = useState<KioskIntent | null>(null);
  const [runbook, setRunbook] = useState<KioskRunbookView | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [stepFails, setStepFails] = useState<Record<string, number>>({});
  const [attemptedSteps, setAttemptedSteps] = useState<AttemptedStep[]>([]);
  const [muted, setMuted] = useState(false);
  const [resolvedVisit, setResolvedVisit] = useState(false);
  const [whisperReadyMs, setWhisperReadyMs] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const whisperStartedAtRef = useRef<number | null>(null);
  const mutedRef = useRef(false);
  const runbookRef = useRef<KioskRunbookView | null>(null);
  const [escalateError, setEscalateError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intentAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const lastCompletedIntentRef = useRef<string>('');
  const lastSearchQueryRef = useRef<string>('');
  const serverReadyRef = useRef(false);
  const requestIntentRef = useRef<(text: string, immediate: boolean) => void>(() => {});
  const privacyResetRef = useRef<() => void>(() => {});
  const onPrivacyTimeout = useCallback(() => {
    privacyResetRef.current();
  }, []);

  const visit = useKioskVisit({
    teamId,
    clientCode,
    language,
    whisperReady: isReady,
    whisperReadyMs,
    lastError,
    onPrivacyTimeout,
  });
  const { patch, armPrivacyTimer } = visit;

  const showingFound = isSearching || liveSearched || liveHits.length > 0;
  const panelMode = showingFound ? 'found' : 'popular';

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/client/popular-solutions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId, clientCode, language }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { results?: KioskSolution[] };
        setPopularHits(Array.isArray(data.results) ? data.results : []);
      })
      .catch((err: unknown) => {
        if (isAbortError(err)) return;
        console.error('popular-solutions error:', err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPopularLoading(false);
      });

    return () => controller.abort();
  }, [clientCode, language, teamId]);

  const runSearch = useCallback(
    (query: string) => {
      const trimmed = query.trim();
      if (trimmed.length < 3 || trimmed === lastSearchQueryRef.current) return;
      lastSearchQueryRef.current = trimmed;

      searchAbortRef.current?.abort();
      chatAbortRef.current?.abort();
      const searchController = new AbortController();
      const chatController = new AbortController();
      searchAbortRef.current = searchController;
      chatAbortRef.current = chatController;

      setFinalTranscript(trimmed);
      setIsProcessingRAG(true);
      setN8nResponse(null);
      setIsSearching(true);
      setLiveSearched(false);

      fetch('/api/client/live-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, teamId, clientCode }),
        signal: searchController.signal,
      })
        .then(async (response) => {
          if (!response.ok || searchAbortRef.current !== searchController) return;
          const data = (await response.json()) as { results?: KioskSolution[] };
          setLiveHits(Array.isArray(data.results) ? data.results : []);
        })
        .catch((err: unknown) => {
          if (isAbortError(err)) return;
          console.error('live-search error:', err);
        })
        .finally(() => {
          if (searchAbortRef.current === searchController) {
            setIsSearching(false);
            setLiveSearched(true);
          }
        });

      fetch('/api/clientChat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          teamId,
          context: 'public',
          clientCode,
          language,
          fileAccessMode,
          allowedFileIds: fileAccessMode === 'selected_files' ? allowedFileIds ?? [] : null,
          streaming: false,
        }),
        signal: chatController.signal,
      })
        .then(async (response) => {
          if (chatAbortRef.current !== chatController) return;
          if (!response.ok) {
            setN8nResponse(`Feil: Kunne ikke hente svar (${response.status}).`);
            return;
          }
          const data = await response.json();
          const answer =
            data?.response?.answer ?? data?.output ?? data?.reply ?? 'Ingen tekstsvar mottatt.';
          setN8nResponse(answer);
          void patch({ answer, transcript: trimmed });
          if (!mutedRef.current && !runbookRef.current) speakKioskText(answer, language);
        })
        .catch((err: unknown) => {
          if (isAbortError(err) || chatAbortRef.current !== chatController) return;
          console.error('clientChat error:', err);
          setN8nResponse('Kunne ikke kontakte assistenten. Prøv igjen.');
        })
        .finally(() => {
          if (chatAbortRef.current === chatController) setIsProcessingRAG(false);
        });
    },
    [allowedFileIds, clientCode, fileAccessMode, language, patch, teamId]
  );

  const loadRunbook = useCallback(
    (nextIntent: KioskIntent) => {
      if (nextIntent === 'other') {
        runbookRef.current = null;
        setRunbook(null);
        return;
      }
      fetch('/api/client/kiosk-runbooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, clientCode, language, intent: nextIntent }),
      })
        .then(async (response) => {
          if (!response.ok) return;
          const data = (await response.json()) as { runbooks?: KioskRunbookView[] };
          const next = data.runbooks?.[0] ?? null;
          runbookRef.current = next;
          setRunbook(next);
          setStepIndex(0);
          setStepFails({});
        })
        .catch((err: unknown) => {
          console.error('kiosk-runbooks error:', err);
        });
    },
    [clientCode, language, teamId],
  );

  const requestIntent = useCallback(
    (text: string, immediate: boolean) => {
      const trimmed = text.trim();
      if (trimmed.length < MIN_INTENT_CHARS) return;
      if (intentTimerRef.current) {
        clearTimeout(intentTimerRef.current);
        intentTimerRef.current = null;
      }

      const run = () => {
        if (trimmed === lastCompletedIntentRef.current) return;
        intentAbortRef.current?.abort();
        const controller = new AbortController();
        intentAbortRef.current = controller;
        setIsUnderstanding(true);

        fetch('/api/client/kiosk-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: trimmed,
            teamId,
            clientCode,
            language,
          }),
          signal: controller.signal,
        })
          .then(async (response) => {
            if (!response.ok || intentAbortRef.current !== controller) return;
            const data = (await response.json()) as IntentResult;
            lastCompletedIntentRef.current = trimmed;
            if (data.intent) {
              setIntent(data.intent);
              void patch({
                intent: data.intent,
                urgency: data.urgency,
                transcript: trimmed,
              });
              void loadRunbook(data.intent);
            }
            if (data.shouldSearch && data.searchQuery) {
              runSearch(data.searchQuery);
            }
          })
          .catch((err: unknown) => {
            if (isAbortError(err)) return;
            console.error('kiosk-intent error:', err);
          })
          .finally(() => {
            if (intentAbortRef.current === controller) setIsUnderstanding(false);
          });
      };

      if (immediate) {
        run();
        return;
      }
      intentTimerRef.current = setTimeout(run, INTENT_DELAY);
    },
    [clientCode, language, loadRunbook, patch, runSearch, teamId]
  );

  useEffect(() => {
    requestIntentRef.current = requestIntent;
  }, [requestIntent]);

  const initWebSocket = useCallback(() => {
    return new Promise<void>((resolve, reject) => {
      if (socketRef.current?.readyState === WebSocket.OPEN && serverReadyRef.current) {
        resolve();
        return;
      }

      const existing = socketRef.current;
      if (existing && existing.readyState !== WebSocket.CLOSED) {
        existing.close();
      }

      const wsUrl = process.env.NEXT_PUBLIC_WHISPER_WS_URL || DEFAULT_WHISPER_URL;
      try {
        whisperStartedAtRef.current = Date.now();
        const ws = new WebSocket(wsUrl);
        ws.binaryType = 'arraybuffer';
        socketRef.current = ws;
        serverReadyRef.current = false;
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          if (error) reject(error);
          else resolve();
        };

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              uid: clientCode,
              language: whisperLanguage(language),
              task: 'transcribe',
              audio_format: 'float32',
              use_vad: true,
            })
          );
        };

        ws.onmessage = (event) => {
          if (typeof event.data !== 'string') return;
          try {
            const data = JSON.parse(event.data) as WhisperMessage;
            if (data.message === 'SERVER_READY') {
              serverReadyRef.current = true;
              setIsReady(true);
              if (whisperStartedAtRef.current) {
                setWhisperReadyMs(Date.now() - whisperStartedAtRef.current);
              }
              setLastError(null);
              finish();
              return;
            }
            if (data.status === 'ERROR') {
              const message = data.message ?? 'Whisper error';
              console.error('Whisper server error:', message);
              setLastError(message);
              return;
            }

            const newText = extractWhisperText(data);
            if (!newText) return;

            setTranscript(newText);
            transcriptRef.current = newText;
            requestIntentRef.current(newText, whisperTranscriptIsFinal(data));
          } catch {
            const text = event.data.trim();
            if (!text) return;
            setTranscript(text);
            transcriptRef.current = text;
            requestIntentRef.current(text, false);
          }
        };

        ws.onclose = () => {
          serverReadyRef.current = false;
          setIsReady(false);
          if (!settled && socketRef.current === ws) {
            finish(
              new Error(
                'Whisper-serveren lukket tilkoblingen før den var klar. Prøv igjen om noen sekunder.'
              )
            );
          }
        };
        ws.onerror = () => {
          finish(new Error('Kunne ikke koble til Whisper-serveren.'));
        };
        window.setTimeout(() => {
          if (!serverReadyRef.current && socketRef.current === ws) {
            finish(
              new Error('Whisper ble ikke klar i tide (modellen kan lastes første gang). Prøv igjen.')
            );
          }
        }, WHISPER_READY_TIMEOUT_MS);
      } catch (error) {
        reject(error);
      }
    });
  }, [clientCode, language]);

  const calculateRMS = (samples: Float32Array) => {
    let sumSquares = 0;
    for (let i = 0; i < samples.length; i++) {
      sumSquares += samples[i] * samples[i];
    }
    return Math.sqrt(sumSquares / (samples.length || 1));
  };

  const clearSearchResults = () => {
    searchAbortRef.current?.abort();
    chatAbortRef.current?.abort();
    intentAbortRef.current?.abort();
    setN8nResponse(null);
    setFinalTranscript('');
    setIsProcessingRAG(false);
    setIsUnderstanding(false);
    setLiveHits([]);
    setLiveSearched(false);
    setIsSearching(false);
    lastSearchQueryRef.current = '';
    lastCompletedIntentRef.current = '';
    runbookRef.current = null;
    setRunbook(null);
    setIntent(null);
    setStepIndex(0);
    setAttemptedSteps([]);
    setResolvedVisit(false);
    stopKioskSpeech();
  };

  const startRecording = async () => {
    try {
      intentAbortRef.current?.abort();
      searchAbortRef.current?.abort();
      chatAbortRef.current?.abort();
      lastSearchQueryRef.current = '';
      lastCompletedIntentRef.current = '';
      setLiveHits([]);
      setLiveSearched(false);
      setN8nResponse(null);
      setFinalTranscript('');
      setIsProcessingRAG(false);
      await visit.ensureSession();
      visit.armPrivacyTimer();
      await initWebSocket();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const audioCtx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audioContextRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      await audioCtx.audioWorklet.addModule('/audio-processor.js');

      const source = audioCtx.createMediaStreamSource(stream);
      const analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 256;
      setAnalyser(analyserNode);

      const workletNode = new AudioWorkletNode(audioCtx, 'audio-processor');
      workletNodeRef.current = workletNode;

      workletNode.port.onmessage = (event) => {
        const samples = new Float32Array(event.data as ArrayBuffer);

        if (serverReadyRef.current && socketRef.current?.readyState === WebSocket.OPEN) {
          socketRef.current.send(samples);
        }

        const rms = calculateRMS(samples);
        if (rms > ENERGY_THRESHOLD) {
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        } else if (!silenceTimerRef.current && (transcriptRef.current || '').length > 0) {
          silenceTimerRef.current = setTimeout(() => {
            const pending = (transcriptRef.current || '').trim();
            if (pending.length > 0) requestIntentRef.current(pending, true);
          }, SILENCE_DURATION);
        }
      };

      const silent = audioCtx.createGain();
      silent.gain.value = 0;
      source.connect(analyserNode);
      analyserNode.connect(workletNode);
      workletNode.connect(silent);
      silent.connect(audioCtx.destination);

      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing microphone:', err);
      const detail = err instanceof Error && err.message ? err.message : null;
      alert(
        detail ?? 'Kan ikke aksessere mikrofon. Sjekk tillatelse og at siden kjører over HTTPS.'
      );
    }
  };

  const stopRecording = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (intentTimerRef.current) clearTimeout(intentTimerRef.current);
    intentAbortRef.current?.abort();

    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    audioContextRef.current?.close();

    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.close();
    }

    setIsRecording(false);
    setIsUnderstanding(false);
    setAnalyser(null);
  };

  privacyResetRef.current = () => {
    stopRecording();
    clearSearchResults();
  };

  const recordStep = (title: string, result: string) => {
    const next = [...attemptedSteps, { title, result }];
    setAttemptedSteps(next);
    void visit.patch({ attemptedSteps: next, intent });
    return next;
  };

  const handleStepWorked = () => {
    if (!runbook) return;
    const step = runbook.steps[stepIndex];
    if (!step) return;
    visit.armPrivacyTimer();
    const next = recordStep(step.title, 'worked');
    const last = stepIndex >= runbook.steps.length - 1;
    if (last) {
      setResolvedVisit(true);
      void visit.patch({ status: 'resolved', feedback: 'resolved', attemptedSteps: next });
      if (!mutedRef.current) speakKioskText(copy.resolved, language);
      return;
    }
    setStepIndex((current) => current + 1);
  };

  const handleStepFailed = () => {
    if (!runbook) return;
    const step = runbook.steps[stepIndex];
    if (!step) return;
    visit.armPrivacyTimer();
    const fails = (stepFails[step.id] ?? 0) + 1;
    setStepFails((current) => ({ ...current, [step.id]: fails }));
    recordStep(step.title, fails >= 2 ? 'escalated' : 'retry');
    if (fails >= 2) {
      void visit.escalate().catch((err: unknown) => {
        setEscalateError(err instanceof Error ? err.message : 'Escalation failed');
      });
      return;
    }
  };

  const handleEscalate = () => {
    visit.armPrivacyTimer();
    setEscalateError(null);
    void visit.escalate().catch((err: unknown) => {
      setEscalateError(err instanceof Error ? err.message : 'Escalation failed');
    });
  };

  const showAnswer = isProcessingRAG || Boolean(n8nResponse) || Boolean(runbook);
  const numberedSteps = n8nResponse && !runbook ? parseNumberedSteps(n8nResponse) : [];
  const identityBlocked = Boolean(runbook?.requiresIdentity && !visit.requester?.email);
  const idleLayout = !isRecording && !showAnswer;

  useEffect(() => {
    mutedRef.current = muted;
    runbookRef.current = runbook;
  }, [muted, runbook]);

  useEffect(() => {
    if (!showAnswer) return;
    armPrivacyTimer();
  }, [armPrivacyTimer, showAnswer]);

  useEffect(() => {
    if (!runbook || muted || identityBlocked) return;
    const step = runbook.steps[stepIndex];
    if (!step) return;
    speakKioskText(`${step.title}. ${step.detail}`, language);
  }, [identityBlocked, language, muted, runbook, stepIndex]);

  return (
    <div className="h-[100dvh] bg-[#050505] text-white flex flex-col overflow-hidden font-sans">
      <header className="flex justify-between items-center px-6 sm:px-10 py-6 border-b border-white/5 z-20 shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.4)]">
            <div className="w-5 h-5 border-2 border-white rounded-full" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight uppercase">{displayName}</h1>
            <p className="text-xs text-white/40 font-mono tracking-widest">
              {building || locationId ? `${copy.location} ${building || locationId} · ` : ''}
              {teamName}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
            <div
              className={`w-2 h-2 rounded-full ${isRecording ? 'bg-emerald-500 animate-pulse' : 'bg-emerald-500/20'}`}
            />
            <span className="text-[10px] font-bold uppercase tracking-widest">Whisper</span>
          </div>
          <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
            <div className={`w-2 h-2 rounded-full ${isReady ? 'bg-emerald-500' : 'bg-red-500/80'}`} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Live</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMuted((current) => {
                if (!current) stopKioskSpeech();
                return !current;
              });
            }}
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest"
          >
            {muted ? copy.speak : copy.mute}
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3">
        <main
          className={`min-h-0 overflow-y-auto px-4 py-8 lg:col-span-2 flex flex-col ${
            idleLayout ? 'items-center justify-center' : 'items-center'
          }`}
        >
          <AnimatePresence mode="wait">
            {!isRecording && !showAnswer ? (
              <motion.div
                key="idle"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex flex-col items-center gap-8 cursor-pointer group"
                onClick={startRecording}
              >
                <div className="relative">
                  <div className="absolute inset-0 bg-emerald-500/20 rounded-full blur-3xl group-hover:bg-emerald-500/30 transition-colors" />
                  <div className="w-36 h-36 sm:w-48 sm:h-48 rounded-full bg-[#111] border border-white/10 flex items-center justify-center group-hover:border-emerald-500/50 transition-all shadow-2xl relative z-10">
                    <Mic className="w-14 h-14 sm:w-16 sm:h-16 text-emerald-400" />
                  </div>
                </div>
                <div className="space-y-3 text-center">
                  <h2 className="text-3xl sm:text-5xl font-light tracking-tight">{copy.tap}</h2>
                  <p className="text-white/60 text-base sm:text-lg font-light">{copy.hint}</p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="recording"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full max-w-4xl mx-auto"
              >
                <div className="text-center mb-8">
                  <p className="text-emerald-400 font-mono text-sm tracking-[0.3em] uppercase mb-4">
                    {copy.listening}
                  </p>
                  <Visualizer analyser={analyser} isActive={isRecording} />
                </div>
                <div className="bg-[#0F0F0F] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl">
                  <p className="text-xl sm:text-2xl leading-relaxed font-medium min-h-[4rem]">
                    {transcript || <span className="text-white/40 italic">{copy.listening}</span>}
                  </p>
                  {isUnderstanding && (
                    <p className="mt-4 text-sm text-emerald-200/80">{copy.understanding}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="mt-10 px-8 py-3 bg-white/5 text-white/80 rounded-full border border-white/10 hover:bg-white/10 flex items-center gap-3 mx-auto text-sm font-medium uppercase tracking-widest"
                >
                  <MicOff className="w-4 h-4" />
                  {copy.stop}
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {showAnswer && (
            <div className="mt-8 w-full max-w-4xl bg-[#0F0F0F] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl">
              <p className="text-sm text-white/50 italic mb-6">&ldquo;{finalTranscript}&rdquo;</p>
              {isProcessingRAG ? (
                <div className="flex items-center gap-4 text-emerald-200/80">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
                  <p className="text-sm">{copy.processing}</p>
                </div>
              ) : (
                <div className="flex gap-4">
                  <BrainCircuit className="w-8 h-8 text-emerald-400 shrink-0" />
                  <div className="text-lg sm:text-2xl text-white leading-relaxed">
                    <TypewriterText text={runbook?.title || n8nResponse || ''} />
                  </div>
                </div>
              )}
              {numberedSteps.length > 0 && (
                <ol className="mt-6 space-y-4">
                  {numberedSteps.map((step) => (
                    <li key={step.title} className="text-2xl sm:text-4xl leading-snug">
                      <span className="text-emerald-300">{step.title}. </span>
                      {step.detail}
                    </li>
                  ))}
                </ol>
              )}
              {(runbook?.requiresIdentity || visit.requester || visit.challenge) && (
                <div className="mt-6">
                  <KioskIdentityPanel
                    language={language}
                    requester={visit.requester}
                    challenge={visit.challenge}
                    error={visit.identityError}
                    onStart={() => {
                      visit.armPrivacyTimer();
                      void visit.startIdentity();
                    }}
                  />
                </div>
              )}
              {runbook && !isProcessingRAG && (
                <KioskRunbookStepper
                  runbook={runbook}
                  stepIndex={stepIndex}
                  language={language}
                  blocked={identityBlocked}
                  onWorked={handleStepWorked}
                  onFailed={handleStepFailed}
                  onEscalate={handleEscalate}
                />
              )}
              {resolvedVisit && (
                <p className="mt-4 text-lg text-emerald-200">{copy.resolved}</p>
              )}
              {visit.ticket && (
                <p className="mt-4 text-sm text-amber-100">
                  {copy.ticket}: {visit.ticket.ticketId}
                </p>
              )}
              {escalateError && <p className="mt-4 text-sm text-amber-200">{escalateError}</p>}
              {!isProcessingRAG && (
                <div className="mt-8 flex flex-wrap justify-end gap-3">
                  {!runbook && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void visit.patch({ status: 'resolved', feedback: 'resolved' });
                          setResolvedVisit(true);
                        }}
                        className="rounded-full bg-emerald-500 px-5 py-2 text-xs font-semibold uppercase tracking-widest text-black"
                      >
                        {copy.resolved}
                      </button>
                      <button
                        type="button"
                        onClick={handleEscalate}
                        disabled={visit.escalating}
                        className="rounded-full border border-amber-300/30 px-5 py-2 text-xs uppercase tracking-widest text-amber-100"
                      >
                        {copy.escalate}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={clearSearchResults}
                    className="px-6 py-2 rounded-full border border-white/10 bg-white/5 text-xs uppercase tracking-widest hover:bg-white/10"
                  >
                    {copy.reset}
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        <KioskSolutionsPanel
          mode={panelMode}
          hits={showingFound ? liveHits : popularHits}
          isLoading={!showingFound && popularLoading}
          isSearching={isSearching}
        />
      </div>
    </div>
  );
}
