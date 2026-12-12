'use client';

import { QRCodeSVG } from 'qrcode.react';
import { kioskCopy } from '@/lib/kiosk/copy';

interface KioskIdentityPanelProps {
  language: string;
  requester: { email: string; name: string } | null;
  challenge: { userCode: string; verificationUri: string } | null;
  error: string | null;
  onStart: () => void;
}

export function KioskIdentityPanel({ language, requester, challenge, error, onStart }: KioskIdentityPanelProps) {
  const copy = kioskCopy(language);
  if (requester?.email) {
    return (
      <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm">
        <p className="font-semibold text-emerald-200">{copy.signedIn}</p>
        <p className="text-white/80">{requester.name || requester.email}</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-4">
      <button
        type="button"
        onClick={onStart}
        className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-black"
      >
        {copy.signIn}
      </button>
      {challenge && (
        <div className="mt-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="rounded-xl bg-white p-2">
            <QRCodeSVG value={challenge.verificationUri} size={112} />
          </div>
          <div>
            <p className="font-mono text-4xl tracking-[0.3em] text-white">{challenge.userCode}</p>
            <p className="mt-2 max-w-sm text-sm text-white/60">{copy.signInHint}</p>
          </div>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-amber-200">{error}</p>}
    </div>
  );
}
