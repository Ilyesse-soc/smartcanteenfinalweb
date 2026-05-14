"use client";

import { useEffect, useState } from "react";
import { Bell, HelpCircle } from "lucide-react";

interface TopbarProps {
  readonly title: string;
  readonly breadcrumb?: readonly { label: string; href: string }[];
  readonly showNotifDot?: boolean;
  readonly showHelpBtn?: boolean;
}

export function Topbar({ title, breadcrumb, showNotifDot = false, showHelpBtn = false }: TopbarProps) {
  const [clock, setClock] = useState("--:--");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setClock(
        String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0")
      );
    };
    update();
    const id = setInterval(update, 10_000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="bg-card/90 backdrop-blur-md border-b border-border/60 px-6 py-3.5 flex items-center justify-between sticky top-0 z-30">
      <div className="animate-fade-in">
        {breadcrumb && (
          <p className="text-[11px] text-muted-foreground/70 mb-0.5 flex items-center gap-1">
            {breadcrumb.map((b, i) => (
              <span key={b.href} className="flex items-center gap-1">
                <a href={b.href} className="text-primary/80 font-medium hover:text-primary transition-colors">
                  {b.label}
                </a>
                {i < breadcrumb.length - 1 && <span className="text-border">/</span>}
              </span>
            ))}
            <span className="text-border">/</span>
            <span className="text-muted-foreground">{title}</span>
          </p>
        )}
        <h1 className="font-heading text-[22px] font-bold tracking-tight text-foreground leading-none">{title}</h1>
      </div>
      <div className="flex items-center gap-2 animate-fade-in stagger-2">
        <div className="flex items-center gap-1.5 bg-muted/60 border border-border/50 px-3 py-1.5 rounded-lg">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
          <span className="font-heading font-semibold text-sm text-foreground tabular-nums">{clock}</span>
        </div>
        <button
          type="button"
          className="relative w-9 h-9 rounded-lg border border-border/60 bg-muted/40 flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all duration-200"
        >
          <Bell size={15} strokeWidth={2} />
          {showNotifDot && (
            <span className="absolute top-1.5 right-1.5 flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-destructive opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-destructive" />
            </span>
          )}
        </button>
        {showHelpBtn && (
          <button
            type="button"
            className="w-9 h-9 rounded-lg border border-border/60 bg-muted/40 flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all duration-200"
          >
            <HelpCircle size={15} strokeWidth={2} />
          </button>
        )}
      </div>
    </header>
  );
}
