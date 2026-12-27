"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { getApiBase } from "@/lib/api";

const APP_DEEP_LINK = "keepers://auth/reset-password";

function buildAppUrl(params: URLSearchParams) {
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  const type = params.get("type") || "recovery";
  const error = params.get("error");
  const errorDescription = params.get("error_description");

  const next = new URLSearchParams();
  if (accessToken) next.set("access_token", accessToken);
  if (refreshToken) next.set("refresh_token", refreshToken);
  if (type) next.set("type", type);
  if (error) next.set("error", error);
  if (errorDescription) next.set("error_description", errorDescription);

  const qs = next.toString();
  // Query string (not hash) — Android Intent filters often strip URL fragments.
  return qs ? `${APP_DEEP_LINK}?${qs}` : APP_DEEP_LINK;
}

function readRecoveryParams() {
  const hash = window.location.hash.startsWith("#")
    ? window.location.hash.slice(1)
    : window.location.hash || "";
  const fromHash = new URLSearchParams(hash);
  const fromQuery = new URLSearchParams(window.location.search);
  const merged = new URLSearchParams();

  for (const key of [
    "access_token",
    "refresh_token",
    "type",
    "error",
    "error_description",
    "error_code",
  ]) {
    const value = fromHash.get(key) || fromQuery.get(key);
    if (value) merged.set(key, value);
  }
  return merged;
}

/**
 * HTTPS bridge for Supabase password-recovery emails.
 * Members can open the Keepers app or set a new password on this page.
 */
export default function MobileResetBridgePage() {
  const [status, setStatus] = useState<"opening" | "ready" | "saving" | "done" | "error">(
    "opening",
  );
  const [message, setMessage] = useState("Opening the Keepers app…");
  const [appUrl, setAppUrl] = useState(APP_DEEP_LINK);
  const [accessToken, setAccessToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const title = useMemo(() => {
    if (status === "error") return "Reset link issue";
    if (status === "done") return "Password updated";
    return "Reset password";
  }, [status]);

  useEffect(() => {
    const merged = readRecoveryParams();

    if (merged.get("error")) {
      setStatus("error");
      setMessage(
        merged.get("error_description") ||
          "This reset link is invalid or has expired. Request a new one from the app.",
      );
      return;
    }

    const token = merged.get("access_token") || "";
    if (!token) {
      setStatus("error");
      setMessage(
        "No reset token was found. Open the latest reset email and tap the link again.",
      );
      return;
    }

    const deepLink = buildAppUrl(merged);
    setAccessToken(token);
    setAppUrl(deepLink);
    setStatus("ready");
    setMessage("Choose a new password here, or continue in the Keepers app.");
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!accessToken) return;
    if (password.length < 8) {
      setStatus("ready");
      setMessage("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setStatus("ready");
      setMessage("Passwords do not match.");
      return;
    }

    setStatus("saving");
    setMessage("Updating your password…");
    try {
      const response = await fetch(`${getApiBase()}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, password }),
      });
      const payload = (await response.json()) as {
        success?: boolean;
        message?: string;
        error?: { message?: string };
      };
      if (!response.ok || payload.success === false) {
        throw new Error(payload.error?.message || payload.message || "Unable to update password.");
      }
      setStatus("done");
      setMessage("Your password has been updated. You can now sign in to the Keepers app.");
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setStatus("ready");
      setMessage(err instanceof Error ? err.message : "Unable to update password.");
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
        background: "#111110",
        color: "#F3F0EA",
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
      }}
    >
      <div style={{ maxWidth: 420, width: "100%", textAlign: "center" }}>
        <BrandLogo variant="wordmark" tone="dark" height={32} />
        <h1
          style={{
            margin: "1rem 0 0.75rem",
            fontSize: "2rem",
            fontWeight: 500,
            lineHeight: 1.15,
          }}
        >
          {title}
        </h1>
        <p style={{ margin: 0, color: "#D2CEC6", lineHeight: 1.55 }}>{message}</p>

        {status === "ready" || status === "saving" ? (
          <form onSubmit={onSubmit} style={{ marginTop: "1.75rem", textAlign: "left" }}>
            <label htmlFor="new-password" style={{ display: "block", fontSize: 13, marginBottom: 8 }}>
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              required
              disabled={status === "saving"}
              style={{
                width: "100%",
                marginBottom: "1rem",
                padding: "0.8rem 0.9rem",
                background: "#1C1B19",
                color: "#F3F0EA",
                border: "1px solid #3A3834",
              }}
            />
            <label
              htmlFor="confirm-password"
              style={{ display: "block", fontSize: 13, marginBottom: 8 }}
            >
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              required
              disabled={status === "saving"}
              style={{
                width: "100%",
                marginBottom: "1.25rem",
                padding: "0.8rem 0.9rem",
                background: "#1C1B19",
                color: "#F3F0EA",
                border: "1px solid #3A3834",
              }}
            />
            <button
              type="submit"
              disabled={status === "saving"}
              style={{
                width: "100%",
                padding: "0.9rem 1.25rem",
                background: "#F3F0EA",
                color: "#111110",
                border: 0,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {status === "saving" ? "Saving…" : "Update password"}
            </button>
          </form>
        ) : null}

        {status === "ready" || status === "saving" ? (
          <a
            href={appUrl}
            style={{
              display: "inline-block",
              marginTop: "1.25rem",
              color: "#D2CEC6",
              fontSize: 13,
            }}
          >
            Open Keepers app
          </a>
        ) : null}
      </div>
    </main>
  );
}
