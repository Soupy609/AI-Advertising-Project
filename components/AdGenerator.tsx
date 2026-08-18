"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { PLATFORM_ORDER, PLATFORM_SPECS, type Platform } from "@/lib/formatting/platform-specs";
import type { UsageStatus } from "@/lib/usage/types";

interface Concept {
  conceptId: string;
  headline: string;
  body: string;
  cta: string;
  hashtags: string[];
  imageUrl: string;
  usage?: UsageStatus | null;
}

interface Reformatted {
  caption: string;
  imageDownloadUrl: string;
}

interface AdviceTip {
  category: "messaging" | "platform_fit" | "general";
  text: string;
}

function adviceCategoryLabel(category: AdviceTip["category"]): string {
  switch (category) {
    case "messaging":
      return "Messaging";
    case "platform_fit":
      return "Platform fit";
    default:
      return "Tip";
  }
}

export default function AdGenerator() {
  // §6: minimal email sign-in + usage tracking. Anonymous visitors get
  // exactly one free generation (lib/usage/anonymousLimit.ts); after that
  // — or any time — they can sign in for 5/month.
  const [email, setEmail] = useState<string | null>(null);
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [signInValue, setSignInValue] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  const [description, setDescription] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [useWebsiteStyle, setUseWebsiteStyle] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [concept, setConcept] = useState<Concept | null>(null);

  const [platform, setPlatform] = useState<Platform | null>(null);
  const [reformatting, setReformatting] = useState(false);
  const [reformatError, setReformatError] = useState<string | null>(null);
  const [reformattedByPlatform, setReformattedByPlatform] = useState<
    Partial<Record<Platform, Reformatted>>
  >({});

  const [advice, setAdvice] = useState<AdviceTip[] | null>(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  useEffect(() => {
    fetch("/api/session")
      .then((res) => res.json())
      .then((data) => {
        if (data.loggedIn) {
          setEmail(data.email);
          setUsage(data.usage);
        }
      })
      .finally(() => setSessionLoaded(true));
  }, []);

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setSigningIn(true);
    setSignInError(null);
    try {
      const res = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: signInValue }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't sign in.");
      setEmail(data.email);
      setUsage(data.usage);
      setNeedsSignIn(false);
      setGenerateError(null);
      showToast("Signed in");
    } catch (err) {
      setSignInError(err instanceof Error ? err.message : "Couldn't sign in.");
    } finally {
      setSigningIn(false);
    }
  }

  function handleSignOut() {
    fetch("/api/session", { method: "DELETE" }).finally(() => {
      setEmail(null);
      setUsage(null);
    });
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!description.trim() || generating) return;

    setGenerating(true);
    setGenerateError(null);
    setConcept(null);
    setPlatform(null);
    setReformattedByPlatform({});
    setReformatError(null);
    setAdvice(null);
    setAdviceError(null);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          websiteUrl: websiteUrl.trim() || undefined,
          useWebsiteStyle: Boolean(websiteUrl.trim()) && useWebsiteStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requiresSignIn) setNeedsSignIn(true);
        throw new Error(data.error ?? "Failed to generate ad");
      }
      setConcept(data);
      if (data.usage) setUsage(data.usage);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSelectPlatform(p: Platform) {
    setPlatform(p);
    setReformatError(null);

    if (reformattedByPlatform[p] || !concept) return;

    setReformatting(true);
    try {
      const res = await fetch("/api/reformat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptId: concept.conceptId, platform: p }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to reformat for this platform");
      }
      setReformattedByPlatform((prev) => ({ ...prev, [p]: data }));
    } catch (err) {
      setReformatError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setReformatting(false);
    }
  }

  async function handleGetAdvice() {
    if (!concept || adviceLoading) return;
    setAdviceLoading(true);
    setAdviceError(null);
    try {
      const res = await fetch("/api/advice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conceptId: concept.conceptId,
          platform: platform ?? undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to get advertising tips");
      setAdvice(data.tips);
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setAdviceLoading(false);
    }
  }

  async function handleCopy() {
    if (!platform) return;
    const caption = reformattedByPlatform[platform]?.caption;
    if (!caption) return;
    try {
      await navigator.clipboard.writeText(caption);
      showToast("Caption copied");
    } catch {
      showToast("Couldn't copy — select and copy manually");
    }
  }

  const activeReformat = platform ? reformattedByPlatform[platform] : null;
  const activeSpec = platform ? PLATFORM_SPECS[platform] : null;
  const captionLen = activeReformat?.caption.length ?? 0;
  const overLimit = activeSpec ? captionLen > activeSpec.captionMaxChars : false;
  const atLimit = usage ? usage.remaining <= 0 : false;

  return (
    <>
      {sessionLoaded && email && usage && (
        <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px" }}>
          <span style={{ fontSize: "0.9rem" }}>
            Signed in as <strong>{email}</strong>
          </span>
          <span style={{ fontSize: "0.85rem", color: "var(--text-dim)" }}>
            {usage.count}/{usage.limit} generations used this month
            {!usage.isPaid && atLimit ? " — upgrade for 100/month" : ""}
            {" · "}
            <button
              type="button"
              onClick={handleSignOut}
              className="secondary"
              style={{ padding: "4px 10px", fontSize: "0.8rem" }}
            >
              Sign out
            </button>
          </span>
        </div>
      )}

      {sessionLoaded && !email && (
        <form className="panel" onSubmit={handleSignIn}>
          <div className="field">
            <label htmlFor="signInEmail">
              {needsSignIn
                ? "You've used your free trial generation — sign in for 5 free ads/month"
                : "Optional: sign in now for 5 free ads/month (or just try one below first)"}
            </label>
            <div style={{ display: "flex", gap: 10 }}>
              <input
                id="signInEmail"
                type="text"
                placeholder="you@example.com"
                value={signInValue}
                onChange={(e) => setSignInValue(e.target.value)}
                style={{ flex: 1 }}
              />
              <button type="submit" className="secondary" disabled={signingIn || !signInValue.trim()}>
                {signingIn ? "Signing in…" : "Sign in"}
              </button>
            </div>
          </div>
          {signInError && <p className="error">{signInError}</p>}
        </form>
      )}

      <form className="panel" onSubmit={handleGenerate}>
        <div className="field">
          <label htmlFor="description">What are you advertising?</label>
          <textarea
            id="description"
            required
            placeholder="e.g. A weekend pottery workshop for beginners in Austin, $65/person, next class Saturday"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="websiteUrl">Website URL (optional, for extra brand context)</label>
          <input
            id="websiteUrl"
            type="url"
            placeholder="https://example.com"
            value={websiteUrl}
            onChange={(e) => {
              const value = e.target.value;
              setWebsiteUrl(value);
              if (!value.trim()) setUseWebsiteStyle(false);
            }}
          />
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={useWebsiteStyle}
              disabled={!websiteUrl.trim()}
              onChange={(e) => setUseWebsiteStyle(e.target.checked)}
            />
            Use website&apos;s visual style for the image
          </label>
        </div>
        <button
          type="submit"
          className="primary"
          disabled={generating || !description.trim() || (Boolean(email) && atLimit)}
        >
          {generating && <span className="spinner" />}
          {generating ? "Generating…" : "Generate ad"}
        </button>
        {email && atLimit && (
          <p className="error">
            You&apos;re out of generations for this billing period.
            {!usage?.isPaid && " Paid tier: $9/mo for 100/month (billing coming soon)."}
          </p>
        )}
        {generateError && <p className="error">{generateError}</p>}
      </form>

      {concept && (
        <div className="panel">
          <div className="concept-preview">
            <img className="concept-image" src={concept.imageUrl} alt="Generated ad visual" />
            <div>
              <label>Headline</label>
              <p style={{ margin: "0 0 14px", fontWeight: 600 }}>{concept.headline}</p>
              <label>Body</label>
              <p style={{ margin: "0 0 14px", color: "var(--text-dim)" }}>{concept.body}</p>
              <label>CTA</label>
              <p style={{ margin: 0, color: "var(--text-dim)" }}>{concept.cta}</p>
            </div>
          </div>
        </div>
      )}

      {concept && (
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <label style={{ marginBottom: 0 }}>Advertising tips (optional)</label>
            <button
              type="button"
              className="secondary"
              onClick={handleGetAdvice}
              disabled={adviceLoading}
            >
              {adviceLoading && <span className="spinner" />}
              {adviceLoading ? "Thinking…" : advice ? "Refresh tips" : "Get advertising tips"}
            </button>
          </div>
          {!advice && !adviceLoading && (
            <p className="hint" style={{ marginTop: 10, marginBottom: 0 }}>
              Get quick feedback on this ad&apos;s messaging and platform fit
              {platform ? ` for ${PLATFORM_SPECS[platform].label}` : ""}.
            </p>
          )}
          {adviceError && <p className="error">{adviceError}</p>}
          {advice && (
            <ul className="tips-list">
              {advice.map((tip, i) => (
                <li key={i}>
                  <strong>{adviceCategoryLabel(tip.category)}:</strong> {tip.text}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {concept && (
        <div className="panel">
          <label>Pick a platform</label>
          <div className="platform-grid">
            {PLATFORM_ORDER.map((p) => (
              <label key={p} className="platform-option">
                <input
                  type="radio"
                  name="platform"
                  value={p}
                  checked={platform === p}
                  onChange={() => handleSelectPlatform(p)}
                />
                {PLATFORM_SPECS[p].label}
              </label>
            ))}
          </div>

          {reformatting && (
            <p className="hint" style={{ marginTop: 16 }}>
              <span className="spinner" />
              Reformatting for {activeSpec?.label}…
            </p>
          )}
          {reformatError && <p className="error">{reformatError}</p>}

          {activeReformat && activeSpec && !reformatting && (
            <div style={{ marginTop: 20 }}>
              <img
                className="concept-image"
                src={activeReformat.imageDownloadUrl.replace("&download=1", "")}
                alt={`${activeSpec.label} crop preview`}
                style={{
                  maxWidth: 280,
                  aspectRatio: `${activeSpec.image.width} / ${activeSpec.image.height}`,
                  marginBottom: 16,
                }}
              />
              <div className="caption-box">{activeReformat.caption}</div>
              <p className={`char-count ${overLimit ? "over" : ""}`}>
                {captionLen} / {activeSpec.captionMaxChars} characters
                {overLimit ? " — over the platform limit" : ""} · sweet spot:{" "}
                {activeSpec.sweetSpot}
              </p>
              <div className="action-row">
                <button type="button" className="secondary" onClick={handleCopy}>
                  Copy text
                </button>
                <a
                  href={activeReformat.imageDownloadUrl}
                  className="secondary"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    textDecoration: "none",
                  }}
                >
                  Download image ({activeSpec.image.width}×{activeSpec.image.height})
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
