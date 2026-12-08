'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, BrainCircuit } from 'lucide-react';
import { Visualizer } from '@/components/client/kiosk/Visualizer';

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

interface LiveHit {
  fileName: string;
  snippet: string;
  score: number;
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
}

const ENERGY_THRESHOLD = 0.01;
const SILENCE_DURATION = 1500;
const LIVE_SEARCH_DELAY = 700;
const WHISPER_READY_TIMEOUT_MS = 90_000;
const DEFAULT_WHISPER_URL = "wss://whisper.heyklever.app";

function whisperLanguage(language: ClientLanguage): "no" | "en" {
  return language === "en" ? "en" : "no";
}

function TypewriterText({ text }: { text: string }) {
  const [displayedText, setDisplayedText] = useState('');

  useEffect(() => {
    let index = 0;
    setDisplayedText('');
    if (!text) return;

    const intervalId = setInterval(() => {
      setDisplayedText((prev) => {
        if (index < text.length) {
          const newStr = prev + text.charAt(index);
          index++;
          return newStr;
        }
        clearInterval(intervalId);
        return prev;
      });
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
}: WhisperKioskClientProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [transcript, setTranscript] = useState<string>('');
  const transcriptRef = useRef<string>('');
  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [n8nResponse, setN8nResponse] = useState<string | null>(null);
  const [isProcessingRAG, setIsProcessingRAG] = useState(false);
  const [liveHits, setLiveHits] = useState<LiveHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [liveSearched, setLiveSearched] = useState(false);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const lastSentRef = useRef<string>('');
  const lastSearchRef = useRef<string>('');
  const processingRef = useRef(false);
  const serverReadyRef = useRef(false);

  const searchLive = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (trimmed.length < 8 || trimmed === lastSearchRef.current) return;
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

      searchTimerRef.current = setTimeout(() => {
        lastSearchRef.current = trimmed;
        searchAbortRef.current?.abort();
        const controller = new AbortController();
        searchAbortRef.current = controller;
        setIsSearching(true);
        setLiveSearched(false);

        fetch("/api/client/live-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: trimmed,
            teamId,
            clientCode,
          }),
          signal: controller.signal,
        })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json()) as { results?: LiveHit[] };
            setLiveHits(Array.isArray(data.results) ? data.results : []);
          })
          .catch((err: unknown) => {
            if (err instanceof DOMException && err.name === "AbortError") return;
            console.error("live-search error:", err);
          })
          .finally(() => {
            if (searchAbortRef.current === controller) {
              setIsSearching(false);
              setLiveSearched(true);
            }
          });
      }, LIVE_SEARCH_DELAY);
    },
    [clientCode, teamId]
  );

  const handleFinalSentence = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || processingRef.current || trimmed === lastSentRef.current) {
        return;
      }

      processingRef.current = true;
      lastSentRef.current = trimmed;
      setFinalTranscript(trimmed);
      setTranscript('');
      transcriptRef.current = '';
      setIsProcessingRAG(true);
      setN8nResponse(null);

      try {
        const response = await fetch('/api/clientChat', {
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
        });

        if (response.ok) {
          const data = await response.json();
          const answer =
            data?.response?.answer ??
            data?.output ??
            data?.reply ??
            'Ingen tekstsvar mottatt.';
          setN8nResponse(answer);
        } else {
          setN8nResponse(`Feil: Kunne ikke hente svar (${response.status}).`);
        }
      } catch (err) {
        console.error('clientChat error:', err);
        setN8nResponse('Kunne ikke kontakte assistenten. Prøv igjen.');
      } finally {
        setIsProcessingRAG(false);
        processingRef.current = false;
      }
    },
    [allowedFileIds, clientCode, fileAccessMode, language, teamId]
  );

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
              finish();
              return;
            }
            if (data.status === 'ERROR') {
              console.error('Whisper server error:', data.message ?? data);
              return;
            }

            const newText = extractWhisperText(data);
            if (!newText) return;

            setTranscript(newText);
            transcriptRef.current = newText;
            searchLive(newText);
            if (whisperTranscriptIsFinal(data)) {
              handleFinalSentence(newText);
            }
          } catch {
            const text = event.data.trim();
            if (!text) return;
            setTranscript(text);
            transcriptRef.current = text;
            searchLive(text);
          }
        };

        ws.onclose = () => {
          serverReadyRef.current = false;
          setIsReady(false);
          if (!settled && socketRef.current === ws) {
            finish(
              new Error(
                "Whisper-serveren lukket tilkoblingen før den var klar. Prøv igjen om noen sekunder."
              )
            );
          }
        };
        ws.onerror = () => {
          finish(new Error("Kunne ikke koble til Whisper-serveren."));
        };
        window.setTimeout(() => {
          if (!serverReadyRef.current && socketRef.current === ws) {
            finish(
              new Error(
                "Whisper ble ikke klar i tide (modellen kan lastes første gang). Prøv igjen."
              )
            );
          }
        }, WHISPER_READY_TIMEOUT_MS);
      } catch (error) {
        reject(error);
      }
    });
  }, [clientCode, handleFinalSentence, language, searchLive]);

  const calculateRMS = (samples: Float32Array) => {
    let sumSquares = 0;
    for (let i = 0; i < samples.length; i++) {
      sumSquares += samples[i] * samples[i];
    }
    return Math.sqrt(sumSquares / (samples.length || 1));
  };

  const startRecording = async () => {
    try {
      lastSentRef.current = '';
      lastSearchRef.current = '';
      setLiveHits([]);
      setLiveSearched(false);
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
            if ((transcriptRef.current || '').trim().length > 0) {
              handleFinalSentence(transcriptRef.current);
            }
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
      const detail =
        err instanceof Error && err.message ? err.message : null;
      alert(
        detail ??
          'Kan ikke aksessere mikrofon. Sjekk tillatelse og at siden kjører over HTTPS.'
      );
    }
  };

  const stopRecording = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
    }
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }
    searchAbortRef.current?.abort();

    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    audioContextRef.current?.close();

    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.close();
    }

    setIsRecording(false);
    setAnalyser(null);
  };

  return (
    <div className="min-h-[100dvh] bg-[#050505] text-white flex flex-col relative overflow-hidden font-sans">
      <header className="flex justify-between items-center px-6 sm:px-10 py-6 border-b border-white/5 z-20">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.4)]">
            <div className="w-5 h-5 border-2 border-white rounded-full" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight uppercase">{displayName}</h1>
            <p className="text-xs text-white/40 font-mono tracking-widest">Whisper kiosk · {teamName}</p>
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
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center relative w-full px-4">
        <AnimatePresence mode="wait">
          {!isRecording ? (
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
                <h2 className="text-3xl sm:text-5xl font-light tracking-tight">Trykk for å snakke</h2>
                <p className="text-white/60 text-base sm:text-lg font-light">
                  Tale transkriberes lokalt og sendes til {displayName}.
                </p>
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
                  Lytter…
                </p>
                <Visualizer analyser={analyser} isActive={isRecording} />
              </div>
              <div className="bg-[#0F0F0F] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl">
                <p className="text-xl sm:text-2xl leading-relaxed font-medium min-h-[4rem]">
                  {transcript || <span className="text-white/40 italic">Lytter…</span>}
                </p>
                {(isSearching || liveSearched || liveHits.length > 0) && (
                  <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300/80">
                      {isSearching ? "Søker i kunnskapsbasen…" : "Treff mens du snakker"}
                    </p>
                    {liveSearched && liveHits.length === 0 && !isSearching && (
                      <p className="text-sm text-white/50">Ingen treff i kunnskapsbasen ennå.</p>
                    )}
                    {liveHits.map((hit) => (
                      <div key={`${hit.fileName}-${hit.snippet.slice(0, 24)}`} className="rounded-2xl bg-white/5 px-4 py-3">
                        <p className="text-xs font-semibold text-emerald-200">{hit.fileName}</p>
                        <p className="mt-1 text-sm text-white/75 leading-relaxed">{hit.snippet}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={stopRecording}
                className="mt-10 px-8 py-3 bg-white/5 text-white/80 rounded-full border border-white/10 hover:bg-white/10 flex items-center gap-3 mx-auto text-sm font-medium uppercase tracking-widest"
              >
                <MicOff className="w-4 h-4" />
                Stopp
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {(isProcessingRAG || n8nResponse) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#050505]/95 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-8"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="w-full max-w-3xl bg-[#0F0F0F] border border-white/10 rounded-3xl p-8 shadow-2xl"
            >
              <p className="text-sm text-white/50 italic mb-6">&ldquo;{finalTranscript}&rdquo;</p>
              {isProcessingRAG ? (
                <div className="flex items-center gap-4 text-emerald-200/80">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full animate-ping" />
                  <p className="text-sm">Behandler forespørselen…</p>
                </div>
              ) : (
                <div className="flex gap-4">
                  <BrainCircuit className="w-8 h-8 text-emerald-400 shrink-0" />
                  <div className="text-lg sm:text-2xl text-white leading-relaxed">
                    <TypewriterText text={n8nResponse || ''} />
                  </div>
                </div>
              )}
              {!isProcessingRAG && (
                <div className="mt-8 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setN8nResponse(null);
                      setFinalTranscript('');
                      lastSentRef.current = '';
                    }}
                    className="px-6 py-2 rounded-full border border-white/10 bg-white/5 text-xs uppercase tracking-widest hover:bg-white/10"
                  >
                    Lukk
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}