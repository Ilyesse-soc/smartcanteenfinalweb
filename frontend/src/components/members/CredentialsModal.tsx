/**
 * components/members/CredentialsModal.tsx — Affichage unique des identifiants (mode sans SMTP)
 *
 * Changements : nouvelle modale (copie, masquage MDP, avertissement 5 min d’inactivité, pas de fermeture par ×).
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ROLE_LABELS, type Role } from "@/types";

const IDLE_WARN_MS = 5 * 60 * 1000;
const COPY_FEEDBACK_MS = 2000;

export interface CredentialLine {
  readonly email: string;
  readonly password: string;
  readonly role: Role;
}

interface CredentialsModalProps {
  readonly items: CredentialLine[];
  readonly onAcknowledge: () => void;
}

type CopyKey = `${number}-email` | `${number}-password` | null;

export function CredentialsModal({ items, onAcknowledge }: CredentialsModalProps) {
  const [visiblePw, setVisiblePw] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState<CopyKey>(null);
  const [idleWarn, setIdleWarn] = useState(false);
  const lastActivityRef = useRef<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const bumpActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIdleWarn(false);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onAct = () => bumpActivity();
    el.addEventListener("mousemove", onAct);
    el.addEventListener("keydown", onAct);
    el.addEventListener("click", onAct);
    return () => {
      el.removeEventListener("mousemove", onAct);
      el.removeEventListener("keydown", onAct);
      el.removeEventListener("click", onAct);
    };
  }, [bumpActivity]);

  useEffect(() => {
    lastActivityRef.current = Date.now();
    const t = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= IDLE_WARN_MS) {
        setIdleWarn(true);
      }
    }, 15_000);
    return () => window.clearInterval(t);
  }, []);

  const copyToClipboard = async (text: string, key: CopyKey) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), COPY_FEEDBACK_MS);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" aria-hidden />

      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="credentials-title"
        className="relative w-full max-w-lg rounded-2xl border border-amber-500/40 bg-amber-50/95 dark:bg-amber-950/40 dark:border-amber-600/50 shadow-2xl p-6 text-foreground"
      >
        <h2
          id="credentials-title"
          className="font-[var(--font-sora)] font-bold text-lg text-foreground"
        >
          Compte créé avec succès
        </h2>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
          Transmettez ces informations à l&apos;invité via un canal sécurisé (Slack, Teams…).
        </p>

        {idleWarn && (
          <p className="mt-3 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-100/80 dark:bg-amber-900/50 rounded-lg px-3 py-2">
            Vous êtes inactif depuis 5 minutes — fermez cette fenêtre dès que les informations ont été
            copiées.
          </p>
        )}

        <div className="mt-5 space-y-6 max-h-[50vh] overflow-y-auto pr-1">
          {items.map((line, idx) => (
            <div key={line.email} className="space-y-3 border-b border-amber-200/60 dark:border-amber-800/40 pb-5 last:border-0 last:pb-0">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Email
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-mono break-all flex-1 min-w-0">{line.email}</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(line.email, `${idx}-email`)}
                    className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted transition-colors"
                  >
                    {copied === `${idx}-email` ? "Copié ✓" : "Copier"}
                  </button>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Mot de passe
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-mono break-all flex-1 min-w-0">
                    {visiblePw[idx] ? line.password : "•".repeat(line.password.length)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisiblePw((p) => ({ ...p, [idx]: !p[idx] }))}
                    className="shrink-0 p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
                    aria-label={visiblePw[idx] ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  >
                    {visiblePw[idx] ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(line.password, `${idx}-password`)}
                    className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg bg-card border border-border hover:bg-muted transition-colors"
                  >
                    {copied === `${idx}-password` ? "Copié ✓" : "Copier"}
                  </button>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Rôle assigné
                </p>
                <span className="inline-flex text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/15 text-primary">
                  {ROLE_LABELS[line.role].label}
                </span>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs text-amber-900/90 dark:text-amber-100/90 flex gap-2 items-start">
          <span className="shrink-0" aria-hidden>
            ⚠
          </span>
          <span>
            Ces informations ne seront plus accessibles après fermeture de cette fenêtre. L&apos;utilisateur
            devra changer son mot de passe à la première connexion.
          </span>
        </p>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onAcknowledge}
            className="px-5 py-2.5 text-sm font-semibold bg-primary text-primary-foreground rounded-xl shadow-sm hover:bg-accent transition-colors"
          >
            J&apos;ai copié les infos
          </button>
        </div>
      </div>
    </div>
  );
}
