/**
 * components/members/MembersPage.tsx — Main members management page component
 */

"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { UserPlus, Search, Users } from "lucide-react";
import { MembersList } from "./MembersList";
import { PendingInvitations } from "./PendingInvitations";
import { PermissionsMatrix } from "./PermissionsMatrix";
import { InviteModal } from "./InviteModal";
import { CredentialsModal, type CredentialLine } from "./CredentialsModal";
import { listUsersApi } from "@/lib/api/users";
import { listInvitationsApi } from "@/lib/api/invitations";
import { useHasRole } from "@/lib/auth/hooks";

export function MembersPage() {
  const isAdmin = useHasRole("admin");
  const [showInvite, setShowInvite] = useState(false);
  const [credentialsLines, setCredentialsLines] = useState<CredentialLine[] | null>(null);
  const [search, setSearch] = useState("");

  const usersQuery = useQuery({
    queryKey: ["users", search],
    queryFn: () => listUsersApi({ search: search || undefined, limit: 50 }),
    enabled: isAdmin,
  });

  const invitationsQuery = useQuery({
    queryKey: ["invitations"],
    queryFn: () => listInvitationsApi(),
    enabled: isAdmin,
  });

  const members = usersQuery.data?.items ?? [];
  const invitations = invitationsQuery.data?.items ?? [];
  const totalMembers = usersQuery.data?.total ?? 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Topbar */}
      <header className="bg-card border-b border-border px-8 py-4 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div>
          <p className="text-xs text-muted-foreground mb-1">
            <Link href="/" className="text-primary font-medium hover:underline">
              Dashboard
            </Link>
            {" / "}Paramètres{" / "}
            <span className="text-foreground">Gestion des accès</span>
          </p>
          <h1 className="font-[var(--font-sora)] text-xl font-bold tracking-tight text-foreground">
            Gestion des accès
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowInvite(true)}
              className="px-4 py-2.5 text-sm font-semibold bg-primary text-primary-foreground rounded-xl shadow-sm hover:bg-accent transition-all duration-200 flex items-center gap-2"
            >
              <UserPlus size={16} /> Inviter un membre
            </button>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-8 py-8 space-y-6">
        {/* Stats bar */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Users size={20} />
            </div>
            <div>
              <p className="font-[var(--font-sora)] font-bold text-lg text-foreground">
                {totalMembers} membre{totalMembers > 1 ? "s" : ""}
              </p>
              <p className="text-[13px] text-muted-foreground">
                {invitations.filter((i) => i.status === "pending").length} invitation
                {invitations.filter((i) => i.status === "pending").length > 1 ? "s" : ""} en
                attente
              </p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 px-3 py-2 border border-border rounded-xl bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all duration-200 w-64">
              <Search size={16} className="text-muted-foreground shrink-0" />
              <input
                type="text"
                className="flex-1 text-sm text-foreground placeholder:text-muted-foreground outline-none bg-transparent"
                placeholder="Rechercher..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Permissions Matrix */}
        <PermissionsMatrix />

        {/* Pending Invitations */}
        {isAdmin && invitations.length > 0 && (
          <PendingInvitations invitations={invitations} isAdmin={isAdmin} />
        )}

        {/* Members List */}
        {usersQuery.isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <MembersList members={members} isAdmin={isAdmin} />
        )}
      </main>

      {/* Invite Modal */}
      {showInvite && (
        <InviteModal
          onClose={() => setShowInvite(false)}
          onCredentialsCreated={(lines) => setCredentialsLines(lines)}
        />
      )}
      {credentialsLines && credentialsLines.length > 0 && (
        <CredentialsModal items={credentialsLines} onAcknowledge={() => setCredentialsLines(null)} />
      )}
    </div>
  );
}
