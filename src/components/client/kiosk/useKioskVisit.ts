'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface Requester {
  email: string;
  name: string;
}

interface IdentityChallenge {
  userCode: string;
  verificationUri: string;
  interval: number;
}

interface UseKioskVisitOptions {
  teamId: string;
  clientCode: string;
  language: string;
  whisperReady: boolean;
  whisperReadyMs: number | null;
  lastError: string | null;
  onPrivacyTimeout: () => void;
}

export function useKioskVisit({
  teamId,
  clientCode,
  language,
  whisperReady,
  whisperReadyMs,
  lastError,
  onPrivacyTimeout,
}: UseKioskVisitOptions) {
  const sessionIdRef = useRef<string | null>(null);
  const privacyMsRef = useRef(90_000);
  const privacyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [requester, setRequester] = useState<Requester | null>(null);
  const [ticket, setTicket] = useState<{ ticketId: string; ticketUrl: string } | null>(null);
  const [challenge, setChallenge] = useState<IdentityChallenge | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [escalating, setEscalating] = useState(false);

  const ensureSession = useCallback(async () => {
    if (sessionIdRef.current) return sessionIdRef.current;
    const response = await fetch('/api/client/kiosk-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId, clientCode, language }),
    });
    if (!response.ok) throw new Error('Could not start kiosk session');
    const data = (await response.json()) as {
      session?: { id?: string };
      privacyTimeoutSec?: number;
    };
    const id = data.session?.id;
    if (!id) throw new Error('Kiosk session id missing');
    sessionIdRef.current = id;
    privacyMsRef.current = Math.max(30, data.privacyTimeoutSec ?? 90) * 1000;
    setSessionId(id);
    return id;
  }, [clientCode, language, teamId]);

  const patch = useCallback(
    async (body: Record<string, unknown>) => {
      const id = await ensureSession();
      await fetch('/api/client/kiosk-session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, clientCode, sessionId: id, ...body }),
      });
    },
    [clientCode, ensureSession, teamId],
  );

  const armPrivacyTimer = useCallback(() => {
    if (privacyTimerRef.current) clearTimeout(privacyTimerRef.current);
    privacyTimerRef.current = setTimeout(() => {
      void patch({ status: 'timed_out' }).catch(() => undefined);
      sessionIdRef.current = null;
      setSessionId(null);
      setChallenge(null);
      onPrivacyTimeout();
    }, privacyMsRef.current);
  }, [onPrivacyTimeout, patch]);

  const escalate = useCallback(async () => {
    setEscalating(true);
    try {
      const id = await ensureSession();
      const response = await fetch('/api/client/kiosk-escalate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamId, clientCode, sessionId: id }),
      });
      const data = (await response.json()) as { ticketId?: string; ticketUrl?: string; error?: string };
      if (!response.ok || !data.ticketUrl) {
        throw new Error(data.error || 'Escalation failed');
      }
      setTicket({ ticketId: data.ticketId ?? '', ticketUrl: data.ticketUrl });
      return data;
    } finally {
      setEscalating(false);
    }
  }, [clientCode, ensureSession, teamId]);

  const pollIdentity = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    const response = await fetch('/api/client/entra/poll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId, clientCode, sessionId: id }),
    });
    const data = (await response.json()) as {
      status?: string;
      message?: string;
      interval?: number;
      requester?: Requester;
    };
    if (data.status === 'ready' && data.requester?.email) {
      setRequester(data.requester);
      setChallenge(null);
      setIdentityError(null);
      return;
    }
    if (data.status === 'error') {
      setIdentityError(data.message ?? 'Sign-in failed');
      return;
    }
    const wait = Math.max(3, data.interval ?? challenge?.interval ?? 5) * 1000;
    pollTimerRef.current = setTimeout(() => {
      void pollIdentity();
    }, wait);
  }, [challenge?.interval, clientCode, teamId]);

  const startIdentity = useCallback(async () => {
    setIdentityError(null);
    const id = await ensureSession();
    const response = await fetch('/api/client/entra/device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId, clientCode, sessionId: id }),
    });
    const data = (await response.json()) as IdentityChallenge & { error?: string; interval?: number };
    if (!response.ok) {
      setIdentityError(data.error ?? 'Sign-in is unavailable');
      return;
    }
    setChallenge({
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      interval: data.interval ?? 5,
    });
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    pollTimerRef.current = setTimeout(() => {
      void pollIdentity();
    }, (data.interval ?? 5) * 1000);
  }, [clientCode, ensureSession, pollIdentity, teamId]);

  useEffect(() => {
    const timer = setInterval(() => {
      void fetch('/api/client/kiosk-heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teamId,
          clientCode,
          whisperReady,
          whisperReadyMs,
          lastError,
        }),
      }).catch(() => undefined);
    }, 30_000);
    void fetch('/api/client/kiosk-heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teamId, clientCode, whisperReady, whisperReadyMs, lastError }),
    }).catch(() => undefined);
    return () => clearInterval(timer);
  }, [clientCode, lastError, teamId, whisperReady, whisperReadyMs]);

  useEffect(() => {
    return () => {
      if (privacyTimerRef.current) clearTimeout(privacyTimerRef.current);
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, []);

  return {
    sessionId,
    requester,
    ticket,
    challenge,
    identityError,
    escalating,
    ensureSession,
    patch,
    armPrivacyTimer,
    escalate,
    startIdentity,
  };
}
