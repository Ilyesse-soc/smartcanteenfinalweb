/**
 * components/app-sidebar.tsx — Sidebar par rôle, réduction, confirmation déconnexion.
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { getNavItemsForRole, type NavIconId } from "@/lib/navigation";
import { useAuth } from "@/lib/auth/hooks";
import { ROLE_LABELS } from "@/types";
import { Button } from "@/components/ui/button";
import {
  Leaf,
  LayoutDashboard,
  Cpu,
  Utensils,
  Database,
  Package,
  Users,
  LogOut,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";

const SIDEBAR_COLLAPSED_KEY = "smartcanteen-sidebar-collapsed";

const ICONS: Record<NavIconId, LucideIcon> = {
  home: LayoutDashboard,
  cpu: Cpu,
  utensils: Utensils,
  database: Database,
  package: Package,
  users: Users,
  "book-open": BookOpen,
};

function initialsFromName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0] + parts[parts.length - 1]![0]).toUpperCase();
}

export function AppSidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!logoutDialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLogoutDialogOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [logoutDialogOpen]);

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    await logout();
  };

  if (!user) return null;

  const navItems = getNavItemsForRole(user.role);
  const narrow = collapsed;

  return (
    <>
      <aside
        className={cn(
          "shrink-0 bg-sidebar text-sidebar-foreground flex flex-col h-screen sticky top-0 border-r border-sidebar-border transition-[width] duration-200 ease-out",
          narrow ? "w-[72px]" : "w-[260px]"
        )}
      >
        <div
          className={cn(
            "flex items-center py-4 border-b border-sidebar-border/60",
            narrow ? "flex-col gap-2 px-2" : "flex-row justify-between gap-2 px-4"
          )}
        >
          {!narrow && (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 bg-gradient-to-br from-sidebar-primary to-emerald-600 rounded-xl flex items-center justify-center text-sidebar-primary-foreground shrink-0 shadow-sm shadow-primary/30">
                <Leaf size={17} strokeWidth={2.5} />
              </div>
              <span className="font-heading font-bold text-[19px] tracking-tight text-sidebar-foreground truncate">
                Smart<span className="text-sidebar-primary">Canteen</span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            className="rounded-lg p-2 text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors shrink-0"
            title={narrow ? "Agrandir le menu" : "Réduire le menu"}
            aria-expanded={!narrow}
            aria-label={narrow ? "Agrandir le menu" : "Réduire le menu"}
          >
            {narrow ? <ChevronRight size={20} strokeWidth={2} /> : <ChevronLeft size={20} strokeWidth={2} />}
          </button>

          {narrow && (
            <div className="w-9 h-9 bg-gradient-to-br from-sidebar-primary to-emerald-600 rounded-xl flex items-center justify-center text-sidebar-primary-foreground shrink-0 shadow-sm shadow-primary/30">
              <Leaf size={17} strokeWidth={2.5} />
            </div>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-3">
          {!narrow && (
            <p className="text-[10px] font-semibold uppercase tracking-[2px] text-sidebar-foreground/30 px-3 pt-2 pb-2">
              Navigation
            </p>
          )}
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = ICONS[item.icon];
              const isActive =
                pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={narrow ? item.label : undefined}
                  className={cn(
                    "flex items-center text-[13px] font-medium transition-all duration-200 rounded-lg",
                    narrow
                      ? cn("justify-center px-0 py-2.5 mx-auto w-11", isActive ? "bg-sidebar-primary/15 text-sidebar-primary" : "text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground")
                      : cn(
                          "gap-3 py-2.5 pr-3",
                          isActive
                            ? "bg-sidebar-primary/12 text-sidebar-primary pl-[11px] border-l-[3px] border-sidebar-primary rounded-l-none"
                            : "text-sidebar-foreground/60 hover:bg-sidebar-accent/70 hover:text-sidebar-foreground pl-3 border-l-[3px] border-transparent"
                        )
                  )}
                >
                  <Icon size={17} strokeWidth={isActive ? 2.5 : 2} className="shrink-0" />
                  {!narrow && <span className="flex-1 truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="h-px bg-sidebar-border mx-2" />

        <div
          className={cn(
            "py-4 flex gap-3",
            narrow ? "flex-col items-center px-2" : "flex-row items-center px-4"
          )}
        >
          <div
            className={cn(
              "rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0",
              narrow ? "w-10 h-10" : "w-9 h-9",
              !user.avatar_color && "bg-gradient-to-br from-sidebar-primary to-emerald-700"
            )}
            style={user.avatar_color ? { backgroundColor: user.avatar_color } : undefined}
          >
            {initialsFromName(user.full_name)}
          </div>
          {!narrow && (
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-sidebar-foreground truncate leading-snug">{user.full_name}</p>
              <p className="text-[11px] text-sidebar-primary/70 font-medium">{ROLE_LABELS[user.role].label}</p>
            </div>
          )}
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => setLogoutDialogOpen(true)}
            className={cn(
              "rounded-lg text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-all duration-200 disabled:opacity-50",
              narrow
                ? "p-2.5"
                : "flex items-center gap-1.5 shrink-0 px-2 py-1.5 text-[11px] font-medium max-w-[112px]"
            )}
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            <LogOut size={16} strokeWidth={2} className="shrink-0" />
            {!narrow && <span className="truncate">Déconnexion</span>}
          </button>
        </div>
      </aside>

      {logoutDialogOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
            aria-label="Fermer"
            onClick={() => !isLoggingOut && setLogoutDialogOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            className="relative z-10 w-full max-w-md rounded-xl border border-border bg-card text-card-foreground shadow-lg p-6"
          >
            <h2 id="logout-dialog-title" className="font-[var(--font-sora)] text-lg font-semibold tracking-tight">
              Se déconnecter ?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Vous allez être redirigé vers la page de connexion. Les données non enregistrées seront perdues.
            </p>
            <div className="mt-6 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                disabled={isLoggingOut}
                onClick={() => setLogoutDialogOpen(false)}
              >
                Annuler
              </Button>
              <Button type="button" variant="destructive" disabled={isLoggingOut} onClick={() => void confirmLogout()}>
                {isLoggingOut ? "Déconnexion…" : "Se déconnecter"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
