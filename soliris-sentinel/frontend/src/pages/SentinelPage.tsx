import { useState, useEffect, useCallback, useRef } from "react";

// In standalone mode, images live in /public/img/
const IMG = (name: string) => `/img/${name}`;

// ─── Types ────────────────────────────────────────────────────────────────────
interface RiskFactor {
  name: string;
  score: number;
  description: string;
  severity: "low" | "medium" | "high";
}

interface SentinelCheck {
  id: string;
  tokenAddress: string;
  tokenSymbol: string;
  riskScore: number;
  verdict: "safe" | "warning" | "danger";
  factors: RiskFactor[];
  arcTxHash: string;
  blockNumber: number;
  timestamp: number;
  amountUsdc: number;
}

interface SentinelStats {
  totalChecks: number;
  rugsCaught: number;
  warnings: number;
  safe: number;
  totalUsdcCollected: number;
  checkPriceUsdc: number;
  chainId: number;
  chainName: string;
  latestBlock: number;
  catchRate: number;
}

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function truncHash(hash: string, n = 6) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, n + 2)}…${hash.slice(-4)}`;
}

function verdictColor(v: "safe" | "warning" | "danger") {
  return v === "safe" ? "#22c55e" : v === "warning" ? "#f59e0b" : "#ef4444";
}

function verdictBg(v: "safe" | "warning" | "danger") {
  return v === "safe" ? "rgba(34,197,94,0.12)" : v === "warning" ? "rgba(245,158,11,0.12)" : "rgba(239,68,68,0.12)";
}

function verdictLabel(v: "safe" | "warning" | "danger") {
  return v === "safe" ? "SAFE" : v === "warning" ? "WARNING" : "RUG DETECTED";
}

function severityColor(s: "low" | "medium" | "high") {
  return s === "low" ? "#22c55e" : s === "medium" ? "#f59e0b" : "#ef4444";
}

// ─── RiskRing ────────────────────────────────────────────────────────────────
function RiskRing({ score, verdict }: { score: number; verdict: "safe" | "warning" | "danger" }) {
  const r = 40;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - score / 100);
  const color = verdictColor(verdict);
  return (
    <div style={{ position: "relative", width: 100, height: 100 }}>
      <svg width={100} height={100} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={50} cy={50} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={8} />
        <circle cx={50} cy={50} r={r} fill="none" stroke={color} strokeWidth={8}
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.34,1.56,0.64,1)", filter: `drop-shadow(0 0 6px ${color}80)` }}
        />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 22, fontWeight: 800, color, lineHeight: 1 }}>{score}</span>
        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.45)", letterSpacing: 1 }}>RISK</span>
      </div>
    </div>
  );
}

// ─── CheckCard ───────────────────────────────────────────────────────────────
function CheckCard({ check, expanded = false }: { check: SentinelCheck; expanded?: boolean }) {
  const [open, setOpen] = useState(expanded);
  const color = verdictColor(check.verdict);
  const bg = verdictBg(check.verdict);
  return (
    <div onClick={() => setOpen(o => !o)} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${color}40`, borderRadius: 12, padding: "14px 18px", cursor: "pointer", marginBottom: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <RiskRing score={check.riskScore} verdict={check.verdict} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 17, color: "#fff" }}>{check.tokenSymbol ?? "TOKEN"}</span>
            <span style={{ padding: "2px 8px", borderRadius: 6, background: bg, color, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>{verdictLabel(check.verdict)}</span>
          </div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 3 }}>
            {truncHash(check.tokenAddress, 8)} · block {check.blockNumber.toLocaleString()} · {timeAgo(check.timestamp)}
          </div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", marginTop: 2 }}>
            Tx: <a href={`https://testnet.arcscan.app/tx/${check.arcTxHash}`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} style={{ color: "#22c55e", textDecoration: "none" }}>{truncHash(check.arcTxHash)}</a> · ${check.amountUsdc.toFixed(4)} USDC
          </div>
        </div>
        <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 12, userSelect: "none" }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div style={{ marginTop: 14, borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 12 }}>
          <p style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 8 }}>Risk Breakdown</p>
          {check.factors.map(f => (
            <div key={f.name} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
              <div style={{ marginTop: 3 }}><div style={{ width: 8, height: 8, borderRadius: 2, background: severityColor(f.severity) }} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#fff" }}>{f.name}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: severityColor(f.severity) }}>{f.score}/100</span>
                </div>
                <div style={{ width: "100%", height: 4, background: "rgba(255,255,255,0.08)", borderRadius: 2, marginTop: 3 }}>
                  <div style={{ width: `${f.score}%`, height: "100%", background: severityColor(f.severity), borderRadius: 2, transition: "width 0.8s ease" }} />
                </div>
                <p style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", marginTop: 3 }}>{f.description}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Demo Modal ───────────────────────────────────────────────────────────────
const DEMO_TOKENS = ["BONK","WIF","JUP","PYTH","RAY","ORCA","BOME","POPCAT","MEW","SLERF"];
const RISKY_DEMOS = ["HONEYPOT","SAFEMOON","BABYRUG","MOONDOGE"];

function DemoModal({ onClose }: { onClose: () => void }) {
  const [token, setToken] = useState("");
  const [step, setStep] = useState<"idle" | "paying" | "scanning" | "done">("idle");
  const [result, setResult] = useState<SentinelCheck | null>(null);
  const [error, setError] = useState("");
  const stepIdx = step === "paying" ? 0 : step === "scanning" ? 2 : step === "done" ? 3 : -1;
  const steps = ["Settling $0.001 USDC on Arc", "Fetching on-chain data", "Running AI rug analysis", "Report ready"];

  async function runDemo() {
    const t = token.trim() || DEMO_TOKENS[Math.floor(Math.random() * DEMO_TOKENS.length)];
    setStep("paying");
    await new Promise(r => setTimeout(r, 900));
    setStep("scanning");
    try {
      const res = await fetch("/api/sentinel/demo/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: t }),
      });
      const data = await res.json() as { ok: boolean; check: SentinelCheck };
      await new Promise(r => setTimeout(r, 600));
      setResult(data.check);
      setStep("done");
    } catch {
      setError("API error — make sure the backend is running on port 3000.");
      setStep("idle");
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", backdropFilter: "blur(8px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={onClose}>
      <div style={{ width: "100%", maxWidth: 520, background: "#0d1117", border: "1px solid #22c55e40", borderRadius: 16, padding: 28, boxShadow: "0 0 40px #22c55e20" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <span style={{ fontWeight: 800, fontSize: 18, color: "#22c55e" }}>🛡 Try Soliris Sentinel</span>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer", fontSize: 22 }}>✕</button>
        </div>
        {step === "idle" && (
          <>
            <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, marginBottom: 16 }}>Enter a Solana token symbol or address. Demo costs $0.001 USDC settled on Arc.</p>
            <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
              <input value={token} onChange={e => setToken(e.target.value)} placeholder="BONK, WIF, or paste token address…"
                style={{ flex: 1, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, padding: "10px 14px", color: "#fff", fontSize: 14, outline: "none" }}
                onKeyDown={e => e.key === "Enter" && runDemo()} />
              <button onClick={runDemo} style={{ padding: "10px 20px", borderRadius: 8, background: "#22c55e", color: "#000", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer" }}>Scan</button>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {[...DEMO_TOKENS.slice(0, 6), ...RISKY_DEMOS.slice(0, 3)].map(t => (
                <button key={t} onClick={() => setToken(t)} style={{ padding: "4px 10px", borderRadius: 6, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)", fontSize: 11, cursor: "pointer" }}>{t}</button>
              ))}
            </div>
            {error && <p style={{ color: "#ef4444", marginTop: 10, fontSize: 13 }}>{error}</p>}
          </>
        )}
        {(step === "paying" || step === "scanning") && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {steps.map((s, i) => {
              const done = i < stepIdx; const active = i === stepIdx;
              return (
                <div key={s} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 28, height: 28, borderRadius: "50%", background: done ? "#22c55e" : active ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.05)", border: `2px solid ${done ? "#22c55e" : active ? "#22c55e" : "rgba(255,255,255,0.1)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: done ? "#000" : active ? "#22c55e" : "rgba(255,255,255,0.2)", flexShrink: 0 }}>
                    {done ? "✓" : active ? <span style={{ animation: "spin 1s linear infinite", display: "block" }}>⟳</span> : i + 1}
                  </div>
                  <span style={{ fontSize: 14, color: done ? "#22c55e" : active ? "#fff" : "rgba(255,255,255,0.3)", fontWeight: active ? 600 : 400 }}>{s}</span>
                </div>
              );
            })}
          </div>
        )}
        {step === "done" && result && (
          <div>
            <CheckCard check={result} expanded />
            <button onClick={() => { setStep("idle"); setResult(null); setToken(""); }} style={{ marginTop: 16, width: "100%", padding: "10px 0", borderRadius: 8, background: "rgba(34,197,94,0.12)", border: "1px solid #22c55e40", color: "#22c55e", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
              Check Another Token
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Ticker ───────────────────────────────────────────────────────────────────
function CheckTicker({ checks }: { checks: SentinelCheck[] }) {
  if (!checks.length) return null;
  const items = [...checks, ...checks];
  return (
    <div style={{ overflow: "hidden", borderTop: "1px solid rgba(255,255,255,0.06)", borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "8px 0", background: "rgba(0,0,0,0.3)" }}>
      <div style={{ display: "flex", width: "max-content", animation: "ticker-scroll 30s linear infinite" }}>
        {items.map((c, i) => (
          <span key={i} style={{ padding: "0 24px", fontSize: 12, color: verdictColor(c.verdict), fontFamily: "monospace", whiteSpace: "nowrap" }}>
            {c.tokenSymbol} · risk {c.riskScore} · {verdictLabel(c.verdict)}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function SentinelPage() {
  const [checks, setChecks] = useState<SentinelCheck[]>([]);
  const [stats, setStats] = useState<SentinelStats | null>(null);
  const [showDemo, setShowDemo] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [cr, sr] = await Promise.all([
        fetch("/api/sentinel/checks"),
        fetch("/api/sentinel/stats"),
      ]);
      if (cr.ok) setChecks(((await cr.json()) as { checks: SentinelCheck[] }).checks ?? []);
      if (sr.ok) setStats((await sr.json()) as SentinelStats);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    void refresh();
    pollRef.current = setInterval(() => void refresh(), 8000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [refresh]);

  const rugsPercent = stats ? Math.round((stats.rugsCaught / Math.max(1, stats.totalChecks)) * 100) : 0;

  return (
    <div style={{ minHeight: "100vh", background: "hsl(220,25%,4%)", color: "#fff", fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Hero */}
      <section style={{ position: "relative", minHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <img src={IMG("hero-bg.png")} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.28 }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, hsl(220,25%,4%,0.75) 60%, hsl(220,25%,4%) 100%)" }} />

        <nav style={{ position: "relative", zIndex: 10, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 40px" }}>
          <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: -0.5 }}>
            <span style={{ color: "#22c55e" }}>Soliris</span><span style={{ color: "#fff" }}> Sentinel</span>
          </span>
          <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
            <a href="#how" style={{ color: "rgba(255,255,255,0.55)", textDecoration: "none", fontSize: 14 }}>How it works</a>
            <a href="#checks" style={{ color: "rgba(255,255,255,0.55)", textDecoration: "none", fontSize: 14 }}>Live checks</a>
            <a href="https://github.com/Mistakili/Circlular" target="_blank" rel="noreferrer" style={{ color: "rgba(255,255,255,0.55)", textDecoration: "none", fontSize: 14 }}>GitHub</a>
            <button onClick={() => setShowDemo(true)} style={{ padding: "8px 18px", borderRadius: 8, background: "#22c55e", color: "#000", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", boxShadow: "0 0 20px #22c55e40" }}>
              Try Free Demo
            </button>
          </div>
        </nav>

        <div style={{ position: "relative", zIndex: 10, flex: 1, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", textAlign: "center", padding: "0 20px 60px" }}>
          <div style={{ display: "inline-block", padding: "5px 14px", borderRadius: 20, background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)", fontSize: 12, color: "#22c55e", letterSpacing: 1.5, fontWeight: 600, marginBottom: 20 }}>
            OPEN SOURCE · SOLANA · AI-POWERED
          </div>
          <h1 style={{ fontSize: "clamp(36px,6vw,80px)", fontWeight: 900, lineHeight: 1.05, marginBottom: 20, letterSpacing: -1 }}>
            Stop Rugs Before<br /><span style={{ color: "#22c55e" }}>They Drain You</span>
          </h1>
          <p style={{ fontSize: "clamp(15px,2vw,20px)", color: "rgba(255,255,255,0.65)", maxWidth: 560, lineHeight: 1.6, marginBottom: 36 }}>
            Soliris Sentinel detects rug pulls, honeypots, and coordinated pump-and-dumps on Solana in real time. AI agents pay $0.001 USDC per check via Arc nanopayments — no keys, no friction.
          </p>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
            <button onClick={() => setShowDemo(true)} style={{ padding: "14px 32px", borderRadius: 10, background: "#22c55e", color: "#000", fontWeight: 800, fontSize: 16, border: "none", cursor: "pointer", boxShadow: "0 0 30px #22c55e50" }}>
              🛡 Scan a Token Free
            </button>
            <a href="https://github.com/Mistakili/Circlular" target="_blank" rel="noreferrer" style={{ padding: "14px 32px", borderRadius: 10, background: "rgba(255,255,255,0.06)", color: "#fff", fontWeight: 700, fontSize: 16, border: "1px solid rgba(255,255,255,0.12)", textDecoration: "none" }}>
              View Source
            </a>
          </div>
        </div>

        {stats && (
          <div style={{ position: "relative", zIndex: 10, display: "flex", borderTop: "1px solid rgba(255,255,255,0.06)", flexWrap: "wrap" }}>
            {[
              { label: "Checks run", val: stats.totalChecks.toLocaleString() },
              { label: "Rugs caught", val: stats.rugsCaught.toLocaleString(), accent: "#ef4444" },
              { label: "Catch rate", val: `${rugsPercent}%`, accent: "#22c55e" },
              { label: "USDC collected", val: `$${stats.totalUsdcCollected.toFixed(4)}` },
              { label: "Network", val: stats.chainName, accent: "#22c55e" },
              { label: "Block", val: `#${stats.latestBlock.toLocaleString()}` },
            ].map(({ label, val, accent }) => (
              <div key={label} style={{ flex: "1 1 140px", padding: "16px 24px", borderRight: "1px solid rgba(255,255,255,0.06)", textAlign: "center" }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: accent ?? "#fff" }}>{val}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: 0.5, marginTop: 2 }}>{label}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {checks.length > 0 && <CheckTicker checks={checks.slice(0, 20)} />}

      {/* Scanner Bot */}
      <section style={{ padding: "80px 40px", maxWidth: 1100, margin: "0 auto", display: "flex", alignItems: "center", gap: 60, flexWrap: "wrap" }}>
        <div style={{ flex: "0 0 260px" }}>
          <img src={IMG("scanner-bot.png")} alt="Soliris Sentinel AI Scanner" style={{ width: "100%", borderRadius: 20, border: "1px solid rgba(34,197,94,0.2)", boxShadow: "0 0 40px rgba(34,197,94,0.15)" }} />
        </div>
        <div style={{ flex: 1, minWidth: 280 }}>
          <div style={{ fontSize: 11, color: "#22c55e", letterSpacing: 2, fontWeight: 600, marginBottom: 12 }}>AI-POWERED ANALYSIS</div>
          <h2 style={{ fontSize: "clamp(24px,4vw,44px)", fontWeight: 800, lineHeight: 1.15, marginBottom: 20 }}>
            Five-Factor Rug<br /><span style={{ color: "#22c55e" }}>Risk Engine</span>
          </h2>
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 16, lineHeight: 1.7, marginBottom: 24 }}>
            Every scan checks liquidity lock depth, developer wallet concentration, token age, buy pressure distribution, and mint authority status — producing a 0–100 risk score with plain-language explanations.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {["LP Lock Analysis","Dev Wallet Tracking","Buy Pattern Detection","Mint Authority Check","Token Age Scoring","DEX Divergence Watch"].map(f => (
              <div key={f} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "rgba(255,255,255,0.7)" }}>
                <span style={{ color: "#22c55e", fontSize: 16 }}>✓</span> {f}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Risk HUD */}
      <section style={{ background: "rgba(0,0,0,0.3)", padding: "80px 40px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", alignItems: "center", gap: 60, flexWrap: "wrap-reverse" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <div style={{ fontSize: 11, color: "#ef4444", letterSpacing: 2, fontWeight: 600, marginBottom: 12 }}>REAL-TIME RISK DASHBOARD</div>
            <h2 style={{ fontSize: "clamp(24px,4vw,44px)", fontWeight: 800, lineHeight: 1.15, marginBottom: 20 }}>
              See the Risk Score<br /><span style={{ color: "#ef4444" }}>Before You Buy</span>
            </h2>
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 16, lineHeight: 1.7, marginBottom: 28 }}>
              A 0–100 risk score plus SAFE / WARNING / RUG DETECTED verdict with factor-by-factor breakdown. On-chain proof hash on ArcScan.
            </p>
            <button onClick={() => setShowDemo(true)} style={{ padding: "12px 28px", borderRadius: 8, background: "#ef4444", color: "#fff", fontWeight: 700, fontSize: 15, border: "none", cursor: "pointer", boxShadow: "0 0 20px rgba(239,68,68,0.3)" }}>
              Check a Risky Token
            </button>
          </div>
          <div style={{ flex: "0 0 320px" }}>
            <img src={IMG("risk-hud.png")} alt="Risk HUD" style={{ width: "100%", borderRadius: 16, border: "1px solid rgba(239,68,68,0.2)", boxShadow: "0 0 40px rgba(239,68,68,0.12)" }} />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" style={{ padding: "80px 40px", maxWidth: 1000, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 50 }}>
          <div style={{ fontSize: 11, color: "#22c55e", letterSpacing: 2, fontWeight: 600, marginBottom: 12 }}>HOW IT WORKS</div>
          <h2 style={{ fontSize: "clamp(24px,4vw,40px)", fontWeight: 800 }}>Check in 3 Steps</h2>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 24 }}>
          {[
            { n: "01", title: "Pay $0.001 USDC on Arc", body: "AI agents or humans trigger a check. $0.001 USDC settles on Arc testnet via Circle nanopayments (x402 standard). No wallet popup — fully programmatic.", color: "#22c55e" },
            { n: "02", title: "AI scans the token", body: "Sentinel fetches on-chain data: LP lock %, dev wallet holdings, token age, buy pressure patterns, and mint authority status — all in under 2 seconds.", color: "#f59e0b" },
            { n: "03", title: "Get a verdict + score", body: "A 0–100 risk score plus SAFE / WARNING / RUG DETECTED verdict with factor-by-factor breakdown. On-chain proof hash on ArcScan.", color: "#ef4444" },
          ].map(({ n, title, body, color }) => (
            <div key={n} style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${color}25`, borderRadius: 14, padding: 28 }}>
              <div style={{ fontSize: 40, fontWeight: 900, color: `${color}30`, marginBottom: 8 }}>{n}</div>
              <h3 style={{ fontWeight: 700, fontSize: 18, marginBottom: 12, color }}>{title}</h3>
              <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, lineHeight: 1.65 }}>{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Rug visual */}
      <section style={{ position: "relative", overflow: "hidden" }}>
        <img src={IMG("rug-visual.png")} alt="Rug pull" style={{ width: "100%", height: 420, objectFit: "cover", opacity: 0.45, display: "block" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to right, hsl(220,25%,4%) 0%, transparent 40%, transparent 60%, hsl(220,25%,4%) 100%)", display: "flex", alignItems: "center" }}>
          <div style={{ padding: "0 60px", maxWidth: 480 }}>
            <h2 style={{ fontSize: "clamp(22px,3vw,38px)", fontWeight: 800, lineHeight: 1.2, marginBottom: 14 }}>
              <span style={{ color: "#ef4444" }}>$2.8B lost</span> to rug pulls<br />on Solana in 2024
            </h2>
            <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 15, lineHeight: 1.65, marginBottom: 24 }}>
              Soliris Sentinel is the open-source shield the Solana ecosystem needs. Fork it, build on it, integrate it into your agent pipeline.
            </p>
            <button onClick={() => setShowDemo(true)} style={{ padding: "12px 26px", borderRadius: 8, background: "rgba(34,197,94,0.15)", border: "1px solid #22c55e50", color: "#22c55e", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
              Scan Your Token Now
            </button>
          </div>
        </div>
      </section>

      {/* Live checks */}
      <section id="checks" style={{ padding: "80px 40px", maxWidth: 900, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28, flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: "#22c55e", letterSpacing: 2, fontWeight: 600, marginBottom: 4 }}>LIVE LEDGER</div>
            <h2 style={{ fontSize: 28, fontWeight: 800 }}>Recent Scans</h2>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => setShowDemo(true)} style={{ padding: "10px 20px", borderRadius: 8, background: "#22c55e", color: "#000", fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer" }}>+ New Scan</button>
            <button onClick={refresh} style={{ padding: "10px 16px", borderRadius: 8, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.5)", fontSize: 14, border: "1px solid rgba(255,255,255,0.1)", cursor: "pointer" }}>↺</button>
          </div>
        </div>
        {checks.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px", color: "rgba(255,255,255,0.3)", border: "1px dashed rgba(255,255,255,0.1)", borderRadius: 14 }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🛡</div>
            <p>No scans yet — run the demo to check your first token.</p>
          </div>
        ) : (
          checks.slice(0, 20).map(c => <CheckCard key={c.id} check={c} />)
        )}
      </section>

      {/* API CTA */}
      <section style={{ padding: "60px 40px", background: "rgba(0,0,0,0.4)", textAlign: "center" }}>
        <div style={{ maxWidth: 640, margin: "0 auto" }}>
          <div style={{ fontSize: 11, color: "#22c55e", letterSpacing: 2, fontWeight: 600, marginBottom: 12 }}>AGENT API</div>
          <h2 style={{ fontSize: "clamp(22px,4vw,38px)", fontWeight: 800, marginBottom: 16 }}>Built for AI Agents</h2>
          <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 16, lineHeight: 1.65, marginBottom: 28 }}>
            Integrate rug detection into your trading bot or DeFi agent. The x402 payment gate handles USDC settlement on Arc automatically.
          </p>
          <div style={{ background: "rgba(0,0,0,0.5)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "18px 24px", fontFamily: "monospace", fontSize: 13, color: "#22c55e", textAlign: "left", marginBottom: 24 }}>
            <div style={{ color: "rgba(255,255,255,0.3)" }}># Check before you buy</div>
            <div>GET /api/sentinel/check?token=BONK</div>
            <div style={{ color: "rgba(255,255,255,0.3)", marginTop: 8 }}># Response includes risk score + verdict</div>
            <div>{"{"} "riskScore": 12, "verdict": "safe", "factors": [...] {"}"}</div>
          </div>
          <a href="https://github.com/Mistakili/Circlular" target="_blank" rel="noreferrer" style={{ padding: "12px 28px", borderRadius: 8, background: "rgba(34,197,94,0.12)", border: "1px solid #22c55e40", color: "#22c55e", fontWeight: 700, fontSize: 15, textDecoration: "none" }}>
            Read the Docs on GitHub
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer style={{ position: "relative", overflow: "hidden" }}>
        <img src={IMG("footer-bg.png")} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.2 }} />
        <div style={{ position: "relative", zIndex: 1, maxWidth: 1100, margin: "0 auto", padding: "48px 40px 32px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 32 }}>
          <div>
            <span style={{ fontSize: 20, fontWeight: 900 }}><span style={{ color: "#22c55e" }}>Soliris</span> Sentinel</span>
            <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 13, marginTop: 6, maxWidth: 280, lineHeight: 1.6 }}>
              Open-source Solana rug pull detector by the Soliris team. Fork it. Build on it. Protect your agents.
            </p>
          </div>
          <div style={{ display: "flex", gap: 48, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: 1, marginBottom: 10, fontWeight: 600 }}>ECOSYSTEM</div>
              {[["Arc Signal Market","https://github.com/Mistakili/Circlular"],["Soliris","#"],["GitHub","https://github.com/Mistakili/Circlular"]].map(([l,h]) => (
                <a key={l} href={h} target="_blank" rel="noreferrer" style={{ display: "block", color: "rgba(255,255,255,0.45)", fontSize: 13, textDecoration: "none", marginBottom: 8 }}>{l}</a>
              ))}
            </div>
            <div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: 1, marginBottom: 10, fontWeight: 600 }}>RESOURCES</div>
              {[["Demo Scanner","#"],["API Reference","#"],["ArcScan Testnet","https://testnet.arcscan.app"]].map(([l,h]) => (
                <a key={l} href={h} target="_blank" rel="noreferrer" style={{ display: "block", color: "rgba(255,255,255,0.45)", fontSize: 13, textDecoration: "none", marginBottom: 8 }}>{l}</a>
              ))}
            </div>
          </div>
        </div>
        <div style={{ borderTop: "1px solid rgba(255,255,255,0.06)", padding: "16px 40px", textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.25)" }}>
          © 2025 Soliris Sentinel · Open Source · Built on Solana + Arc
        </div>
      </footer>

      {showDemo && <DemoModal onClose={() => setShowDemo(false)} />}
    </div>
  );
}
