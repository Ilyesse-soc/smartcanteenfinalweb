"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, Loader2, Sparkles, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { askMelissaApi, checkMelissaHealthApi, type ChatMessage } from "@/lib/api/melissa";

// ─── Étapes de chargement ─────────────────────────────────────────────────────

const LOADING_STEPS = [
  { label: "Collecte des données en temps réel…",  duration: 600 },
  { label: "Analyse des stocks et des menus…",      duration: 700 },
  { label: "Consultation des prévisions IA…",       duration: 600 },
  { label: "Vérification des alertes actives…",     duration: 500 },
  { label: "Synthèse de la réponse…",               duration: 400 },
];

function ThinkingBubble({ step }: { step: string }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] rounded-2xl px-4 py-3 text-sm border border-border/70 bg-background text-muted-foreground shadow-sm flex items-center gap-2">
        <span className="flex gap-[3px] items-end h-4">
          <span className="w-1 h-1 rounded-full bg-orange-400 animate-bounce [animation-delay:0ms]" />
          <span className="w-1 h-1.5 rounded-full bg-orange-400 animate-bounce [animation-delay:150ms]" />
          <span className="w-1 h-1 rounded-full bg-orange-400 animate-bounce [animation-delay:300ms]" />
        </span>
        <span className="text-xs italic">{step}</span>
      </div>
    </div>
  );
}

// ─── Typewriter ───────────────────────────────────────────────────────────────

function TypewriterText({
  text,
  active,
  onDone,
  speed = 16,
}: {
  text: string;
  active: boolean;
  onDone?: () => void;
  speed?: number;
}) {
  const [displayed, setDisplayed] = useState(active ? "" : text);

  useEffect(() => {
    if (!active) { setDisplayed(text); return; }
    setDisplayed("");
    let i = 0;
    const interval = setInterval(() => {
      i++;
      setDisplayed(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(interval);
        onDone?.();
      }
    }, speed);
    return () => clearInterval(interval);
  }, [text, active, speed, onDone]);

  return <span>{displayed}{active && displayed.length < text.length && <span className="inline-block w-[2px] h-[1em] bg-current align-middle ml-[1px] animate-pulse" />}</span>;
}

interface MelissaMessage extends ChatMessage {
  id: string;
  timestamp: Date;
  urgency?: "low" | "medium" | "high" | "critical";
  nextActions?: string[];
}

function isMelissaUrgency(value: unknown): value is MelissaMessage["urgency"] {
  return value === "low" || value === "medium" || value === "high" || value === "critical";
}

const QUICK_QUESTIONS = [
  "Résume-moi les stocks",
  "Quels menus sont prêts cette semaine ?",
  "Quelles alertes dois-je traiter ?",
  "Comment améliorer la prédiction ?",
  "Quelle météo est prévue ?",
];

const URGENCY_COLORS: Record<string, string> = {
  low: "bg-blue-100 text-blue-900",
  medium: "bg-yellow-100 text-yellow-900",
  high: "bg-orange-100 text-orange-900",
  critical: "bg-red-100 text-red-900",
};

const URGENCY_LABELS: Record<string, string> = {
  low: "Basse",
  medium: "Moyenne",
  high: "Haute",
  critical: "Critique ⚠️",
};

export function MelissaAssistant() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState("");
  const [typingMessageId, setTypingMessageId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<MelissaMessage[]>([
    {
      id: "intro",
      role: "assistant",
      content:
        "Salut ! 👋 Je suis Melissa, ton assistante IA pour SmartCanteen. Je comprends tes questions naturelles sur les stocks, les menus, les alertes, et bien d'autres choses. Pose-moi n'importe quelle question !",
      timestamp: new Date(),
    },
  ]);
  const [isHealthy, setIsHealthy] = useState(false);
  const [provider, setProvider] = useState<string>("unknown");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Vérifier la santé de Melissa au démarrage
  useEffect(() => {
    checkMelissaHealthApi().then((health) => {
      setIsHealthy(health.status === "healthy" || health.status === "degraded");
      setProvider((health as { provider?: string }).provider ?? "unknown");
    });
  }, []);

  // Auto-scroll vers le dernier message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  const sendQuestion = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;

    // Ajouter le message utilisateur
    const userMessageId = `user-${Date.now()}`;
    const userMessage: MelissaMessage = {
      id: userMessageId,
      role: "user",
      content: trimmed,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      if (!isHealthy) {
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            content:
              "Désolée, je ne suis pas encore connectée. Assure-toi que les clés API sont configurées dans les variables d'environnement du backend.",
            timestamp: new Date(),
          },
        ]);
        return;
      }

      // Préparer l'historique de conversation (sans les IDs pour l'API)
      const conversationHistory = messages
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        }));

      // Lancer les étapes de chargement en parallèle de l'appel API
      const startedAt = Date.now();
      setLoadingStep(LOADING_STEPS[0].label);

      const stepTimers: ReturnType<typeof setTimeout>[] = [];
      let cumulativeDelay = 0;
      for (let i = 1; i < LOADING_STEPS.length; i++) {
        cumulativeDelay += LOADING_STEPS[i - 1].duration;
        const label = LOADING_STEPS[i].label;
        const delay = cumulativeDelay;
        stepTimers.push(setTimeout(() => setLoadingStep(label), delay));
      }

      const totalDuration = LOADING_STEPS.reduce((sum, s) => sum + s.duration, 0);

      const response = await askMelissaApi({
        question: trimmed,
        conversation_history: conversationHistory,
      });

      // Attendre la fin des étapes si l'API a répondu trop vite
      const elapsed = Date.now() - startedAt;
      if (elapsed < totalDuration) {
        await new Promise((r) => setTimeout(r, totalDuration - elapsed));
      }
      stepTimers.forEach(clearTimeout);
      setLoadingStep("");

      // Ajouter la réponse de Melissa et déclencher le typewriter
      const msgId = `assistant-${Date.now()}`;
      const assistantMessage: MelissaMessage = {
        id: msgId,
        role: "assistant",
        content: response.response,
        timestamp: new Date(),
        urgency: isMelissaUrgency(response.urgency) ? response.urgency : undefined,
        nextActions: response.next_actions,
      };

      setLoading(false);
      setMessages((prev) => [...prev, assistantMessage]);
      setTypingMessageId(msgId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Erreur inconnue";
      setLoadingStep("");
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: `Oups ! Une erreur s'est produite: ${errorMessage}`,
          timestamp: new Date(),
        },
      ]);
      setLoading(false);
    }
  };

  const renderMessage = (message: MelissaMessage) => {
    const isUser = message.role === "user";
    const isTyping = message.id === typingMessageId;

    return (
      <div
        key={message.id}
        className={`flex ${isUser ? "justify-end" : "justify-start"}`}
      >
        <div
          className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
            isUser
              ? "bg-primary text-primary-foreground"
              : "border border-border/70 bg-background text-foreground space-y-2"
          }`}
          style={{ whiteSpace: "pre-wrap" }}
        >
          <TypewriterText
            text={message.content}
            active={isTyping}
            onDone={() => setTypingMessageId(null)}
          />

          {message.urgency && (
            <div className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${URGENCY_COLORS[message.urgency]}`}>
              Urgence: {URGENCY_LABELS[message.urgency]}
            </div>
          )}

          {message.nextActions && message.nextActions.length > 0 && (
            <div className="mt-2 space-y-1 rounded-lg bg-white/30 p-2">
              <p className="text-xs font-semibold">Prochaines étapes:</p>
              <ul className="list-inside list-disc space-y-0.5 text-xs">
                {message.nextActions.map((action, idx) => (
                  <li key={idx}>{action}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="text-[10px] opacity-50">
            {message.timestamp.toLocaleTimeString("fr-FR", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-black/10 backdrop-blur-[1px] sm:hidden" onClick={() => setOpen(false)} />
      )}

      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
        {open && (
          <div className="pointer-events-auto w-[min(500px,calc(100vw-1.5rem))] overflow-hidden rounded-[28px] border border-border/70 bg-card shadow-2xl">
            {/* Header */}
            <div className="relative overflow-hidden border-b border-border/70 bg-[linear-gradient(135deg,#fff7ed_0%,#fde6d3_45%,#f8fafc_100%)] p-5">
              <div className="absolute -right-8 -top-10 size-28 rounded-full bg-orange-200/40 blur-2xl" />
              <div className="absolute left-0 top-0 size-20 rounded-full bg-white/40 blur-xl" />
              <div className="relative flex items-center gap-4">
                <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/60 shadow-lg">
                  <Image src="/melissa-avatar.png" alt="Melissa" width={72} height={72} unoptimized className="size-[72px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold text-foreground">Melissa</p>
                  <p className="text-sm text-muted-foreground">Assistante IA SmartCanteen</p>
                  <div className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium ${isHealthy ? "border border-white/80 bg-white/70 text-slate-700" : "bg-red-100 text-red-700"}`}>
                    <Sparkles className={`size-3.5 ${isHealthy ? "text-orange-500" : "text-red-500"}`} />
                    {loading
                      ? "Analyse en cours..."
                      : isHealthy
                        ? `En ligne ✓${provider === "openai" ? " · OpenAI" : ""}`
                        : "Hors ligne ✗"}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="ml-auto rounded-full"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer Melissa"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            {/* Messages */}
            <ScrollArea className="h-[420px]">
              <div ref={scrollRef} className="space-y-3 p-4">
                {messages.map(renderMessage)}
                {loading && loadingStep && <ThinkingBubble step={loadingStep} />}
                <div ref={bottomRef} />
              </div>
            </ScrollArea>

            {/* Input Area */}
            <div className="border-t border-border/70 bg-background/80 p-4">
              {/* Quick Questions */}
              <div className="mb-3 flex flex-wrap gap-2">
                {QUICK_QUESTIONS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => sendQuestion(question)}
                    disabled={loading || !isHealthy}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {question}
                  </button>
                ))}
              </div>

              {/* Input Form */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!loading && isHealthy) {
                    sendQuestion(input);
                  }
                }}
                className="flex items-center gap-2"
              >
                <Input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={isHealthy ? "Pose ta question à Melissa..." : "Melissa est hors ligne..."}
                  disabled={loading || !isHealthy}
                  className="h-11 rounded-2xl disabled:opacity-50"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={loading || !isHealthy}
                  className="size-11 rounded-2xl"
                >
                  {loading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ArrowUp className="size-4" />
                  )}
                </Button>
              </form>
            </div>
          </div>
        )}

        {/* Floating Button */}
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="pointer-events-auto group flex items-center gap-3 rounded-full border border-border/70 bg-card px-3 py-2 shadow-2xl transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_rgba(15,23,42,0.18)]"
          aria-label="Ouvrir Melissa"
        >
          <div className="overflow-hidden rounded-full border border-white/80 bg-white shadow-md relative">
            <Image src="/melissa-avatar.png" alt="Melissa" width={52} height={52} unoptimized className="size-[52px]" />
            {isHealthy && (
              <div className="absolute bottom-0 right-0 size-3 rounded-full bg-green-500 border-2 border-white" />
            )}
          </div>
          <div className="hidden text-left sm:block">
            <p className="text-sm font-semibold text-foreground">Melissa</p>
            <p className="text-xs text-muted-foreground">Assistante du projet</p>
          </div>
          <div className={`rounded-full px-2 py-1 text-[11px] font-semibold ${isHealthy ? "bg-orange-100 text-orange-700" : "bg-red-100 text-red-700"}`}>
            {isHealthy ? "Chat" : "⚠️"}
          </div>
        </button>
      </div>
    </>
  );
}
