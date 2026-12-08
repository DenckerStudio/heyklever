"use client";

import Link from "next/link";
import Image from "next/image";
import { footerLinks } from "@/components/landing/landing-copy";

export function LandingFooter() {
  return (
    <footer className="border-t border-white/10 px-4 py-14 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-4">
          <div className="sm:col-span-2">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Image src="/logo-icon.png" alt="" width={24} height={24} />
              <span className="text-sm font-semibold text-white">Klever AI</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/45">
              AI-native technology that turns scattered knowledge into connected workflows. From documents
              to decisions.
            </p>
          </div>
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h2 className="mb-4 text-xs font-medium uppercase tracking-[0.16em] text-white/35">
                {category}
              </h2>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-white/60 transition hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/35 sm:flex-row sm:items-center">
          <span>&copy; {new Date().getFullYear()} Klever AI. All rights reserved.</span>
          <div className="flex gap-6">
            <Link href="/privacy" className="transition hover:text-white/70">
              Privacy Policy
            </Link>
            <Link href="/terms" className="transition hover:text-white/70">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
