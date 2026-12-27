"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { useAdminQuery } from "@/lib/useAdminQuery";
import { queryKeys, stale } from "@/lib/queryKeys";
import { afterProgressionMutation } from "@/lib/invalidate";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import type { ProgressionLevel } from "@/lib/types";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

type ProgressionHierarchy = {
  levels: ProgressionLevel[];
  groups: Array<{
    code: string;
    label: string;
    levels: ProgressionLevel[];
  }>;
};

function canManageMembership(user: {
  roles?: Array<{ code: string; name?: string } | string>;
  permissions?: string[];
} | null): boolean {
  if (!user) return false;
  const roles = (user.roles || []).map((role) =>
    typeof role === "string" ? role : role.code,
  );
  if (roles.includes("super_admin")) return true;
  return (user.permissions || []).includes("members.manage");
}

export function MembershipLevelEditor({
  memberId,
  currentCode,
  currentRank,
  currentLabel,
  disabled = false,
  compact = false,
  onUpdated,
}: {
  memberId: string;
  currentCode?: string | null;
  currentRank?: number | null;
  currentLabel?: string | null;
  disabled?: boolean;
  compact?: boolean;
  onUpdated?: () => void | Promise<void>;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canManage = canManageMembership(user);
  const levelsQuery = useAdminQuery(
    queryKeys.progression.levels(),
    (signal) => api.get<ProgressionHierarchy>("/progression/levels", { signal }),
    { staleTime: stale.settings, enabled: canManage && !disabled },
  );

  const [levelCode, setLevelCode] = useState(currentCode || "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => (levelsQuery.data?.levels || []).find((level) => level.code === levelCode) || null,
    [levelsQuery.data?.levels, levelCode],
  );

  const unchanged = !levelCode || levelCode === (currentCode || "");
  const nextLabel = selected?.displayName || selected?.name || levelCode;
  const rankDelta =
    selected?.rank != null && currentRank != null ? selected.rank - currentRank : null;
  const actionLabel =
    rankDelta == null
      ? "Update level"
      : rankDelta > 1
        ? "Upgrade and skip stages"
        : rankDelta === 1
          ? "Upgrade level"
          : rankDelta < 0
            ? "Set lower level"
            : "Update level";

  async function applyLevel() {
    if (!levelCode || unchanged || busy || disabled) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/members/${memberId}/membership-level`, {
        levelCode,
        reason: reason.trim() || undefined,
      });
      await afterProgressionMutation(queryClient);
      toast.success(`Membership level set to ${nextLabel}`);
      setConfirmOpen(false);
      setReason("");
      await onUpdated?.();
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to update membership level";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  if (!canManage || disabled) return null;

  const fieldId = `membership-level-${memberId}`;

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      {!compact ? (
        <div>
          <h3 className="font-display m-0 text-xl">Membership level</h3>
          <p className="mt-2 mb-0 text-sm text-[var(--keepers-muted)]">
            Set this member’s driving level directly when the usual upgrade path is not enough.
          </p>
        </div>
      ) : (
        <p className="form-label m-0">Membership level</p>
      )}

      <p className="m-0 text-sm text-[var(--keepers-muted)]">
        Current: {currentLabel || "No membership level"}
      </p>

      <label className="block" htmlFor={fieldId}>
        <span className="mb-2 block text-[0.68rem] tracking-[0.14em] uppercase text-[var(--keepers-muted)]">
          New level
        </span>
        <select
          id={fieldId}
          className="admin-select"
          value={levelCode}
          disabled={busy || levelsQuery.loading}
          aria-label="New membership level"
          onChange={(e) => setLevelCode(e.target.value)}
        >
          <option value="">Select a level</option>
          {(levelsQuery.data?.groups || []).map((group) => (
            <optgroup key={group.code} label={group.label}>
              {group.levels.map((level) => (
                <option key={level.code} value={level.code}>
                  {level.displayName || level.name}
                  {level.code === currentCode ? " (current)" : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-2 block text-[0.68rem] tracking-[0.14em] uppercase text-[var(--keepers-muted)]">
          Reason (optional)
        </span>
        <textarea
          className="admin-textarea"
          value={reason}
          disabled={busy}
          aria-label="Membership level change reason"
          placeholder="Stored with the history and member notification"
          onChange={(e) => setReason(e.target.value)}
        />
      </label>

      {levelsQuery.error ? (
        <p className="m-0 text-sm text-[var(--keepers-danger)]">{levelsQuery.error}</p>
      ) : null}
      {error ? (
        <p className="m-0 text-sm text-[var(--keepers-danger)]">{error}</p>
      ) : null}

      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || unchanged || levelsQuery.loading}
        onClick={() => setConfirmOpen(true)}
      >
        {busy ? "Updating…" : actionLabel}
      </button>

      <ConfirmDialog
        open={confirmOpen}
        title="Change membership level?"
        description={
          <>
            Set this member from {currentLabel || "no level"} to {nextLabel}.
            {rankDelta != null && rankDelta !== 1
              ? " This overrides the usual one-step upgrade path."
              : null}
          </>
        }
        confirmLabel={actionLabel}
        tone="primary"
        busy={busy}
        onConfirm={() => void applyLevel()}
        onClose={() => {
          if (!busy) setConfirmOpen(false);
        }}
      />
    </div>
  );
}
