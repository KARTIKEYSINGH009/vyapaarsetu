"use client";

/**
 * Original decided clay agents (Kartikey's reference image, restored after
 * the Option C landing shrank them to tiny heads): six distinct soft 3D
 * clay shapes with highlights, shaded bases, ground shadows, glossy eyes
 * with catchlights, rosy cheeks, staggered squash-stretch bobbing,
 * blinking/glancing, hover/tap happy jump-wiggle. Names + job labels are
 * always visible. State is carried by motion, not a spinner.
 */
export type AgentState = "idle" | "working" | "thinking" | "waiting" | "blocked" | "done";

export type AgentShape = "lead" | "sourcing" | "negotiator" | "pooling" | "benchmark" | "guard";

export interface AgentDef {
  name: string;
  role: string;
  shape: AgentShape;
  body: string;
  shade: string;
  light: string;
  badge?: string;
}

export const AGENTS: AgentDef[] = [
  { name: "Lead", role: "orchestrates", shape: "lead", body: "#c96f52", shade: "#a95138", light: "#e59a7d", badge: "L" },
  { name: "Sourcing", role: "finds suppliers", shape: "sourcing", body: "#e3a583", shade: "#c47f5c", light: "#f4c9ae" },
  { name: "Negotiator", role: "bargains hard", shape: "negotiator", body: "#a85f45", shade: "#85452f", light: "#c98a6d" },
  { name: "Pooling", role: "joins founders", shape: "pooling", body: "#e8dcc4", shade: "#c9b48f", light: "#f7efdd" },
  { name: "Benchmark", role: "checks prices", shape: "benchmark", body: "#9a8f83", shade: "#776c60", light: "#c2b8ab" },
  { name: "Guard", role: "keeps you safe", shape: "guard", body: "#f0e2cf", shade: "#d3b995", light: "#fff6e8", badge: "✓" },
];

const INK = "#2b2118";

function Body({ agent, gid }: { agent: AgentDef; gid: string }) {
  const fill = `url(#${gid})`;
  switch (agent.shape) {
    case "lead":
      return <rect x="13" y="16" width="74" height="70" rx="25" fill={fill} />;
    case "sourcing":
      return <ellipse cx="50" cy="53" rx="34" ry="42" fill={fill} />;
    case "negotiator":
      return <ellipse cx="50" cy="56" rx="43" ry="31" fill={fill} transform="rotate(-11 50 56)" />;
    case "pooling":
      return <path d="M14 88 C14 50 30 18 50 18 C70 18 86 50 86 88 Z" fill={fill} />;
    case "benchmark":
      return <rect x="13" y="18" width="74" height="68" rx="22" fill={fill} />;
    case "guard":
      return <circle cx="50" cy="53" r="39" fill={fill} />;
  }
}

function Face({ agent, delay }: { agent: AgentDef; delay: number }) {
  const cheeks = (
    <>
      <ellipse cx="29" cy="66" rx="8" ry="5" fill="#e88a7a" opacity="0.55" />
      <ellipse cx="71" cy="66" rx="8" ry="5" fill="#e88a7a" opacity="0.55" />
    </>
  );
  const eyes = (lx: number, rx: number, y: number, r = 5.5, glance = false) => (
    <g className={glance ? "agent-eyes agent-glance" : "agent-eyes"} style={{ animationDelay: `${delay}s` }}>
      <circle cx={lx} cy={y} r={r} fill={INK} />
      <circle cx={rx} cy={y} r={r} fill={INK} />
      <circle cx={lx + 2} cy={y - 2} r={r * 0.34} fill="#ffffff" />
      <circle cx={rx + 2} cy={y - 2} r={r * 0.34} fill="#ffffff" />
    </g>
  );
  const smile = (y = 68) => (
    <path d={`M42 ${y} Q50 ${y + 6} 58 ${y}`} stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
  );

  switch (agent.shape) {
    case "lead":
      return (<>{cheeks}{eyes(38, 62, 54)}{smile(67)}</>);
    case "sourcing":
      // Wide curious eyes glancing up-side, small "o" mouth.
      return (
        <>
          {cheeks}
          <g className="agent-eyes agent-glance" style={{ animationDelay: `${delay}s` }}>
            <circle cx="39" cy="52" r="6.5" fill={INK} />
            <circle cx="63" cy="50" r="5.5" fill={INK} />
            <circle cx="41.5" cy="49.5" r="2.2" fill="#ffffff" />
            <circle cx="65" cy="48" r="1.8" fill="#ffffff" />
          </g>
          <ellipse cx="51" cy="70" rx="3.4" ry="4.4" fill={INK} />
        </>
      );
    case "negotiator":
      // Confident brows + smirk, face riding the tilted bean.
      return (
        <g transform="rotate(-6 50 56)">
          {cheeks}
          <path d="M30 42 Q38 37 46 41" stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
          <path d="M54 41 Q62 37 70 42" stroke={INK} strokeWidth="3.4" fill="none" strokeLinecap="round" />
          {eyes(38, 62, 54)}
          <path d="M42 68 Q52 75 60 66" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      );
    case "pooling":
      return (<>{cheeks}{eyes(39, 61, 60, 5)}{smile(72)}</>);
    case "benchmark":
      // Round glasses, calm half-lidded eyes.
      return (
        <>
          {cheeks}
          <g stroke={INK} strokeWidth="3.2" fill="none">
            <circle cx="36" cy="54" r="13" />
            <circle cx="64" cy="54" r="13" />
            <path d="M49 52 Q50 49 51 52" />
            <path d="M23 50 L14 46 M77 50 L86 46" strokeLinecap="round" />
          </g>
          <g className="agent-eyes" style={{ animationDelay: `${delay}s` }}>
            <circle cx="36" cy="55" r="3.4" fill={INK} />
            <circle cx="64" cy="55" r="3.4" fill={INK} />
            <circle cx="37.4" cy="53.6" r="1.2" fill="#ffffff" />
            <circle cx="65.4" cy="53.6" r="1.2" fill="#ffffff" />
          </g>
          <path d="M44 72 Q50 75 56 72" stroke={INK} strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </>
      );
    case "guard":
      // Closed happy eyes, rosy cheeks.
      return (
        <>
          <ellipse cx="28" cy="64" rx="9" ry="5.5" fill="#e88a7a" opacity="0.65" />
          <ellipse cx="72" cy="64" rx="9" ry="5.5" fill="#e88a7a" opacity="0.65" />
          <path d="M30 54 Q38 46 46 54" stroke={INK} strokeWidth="3.6" fill="none" strokeLinecap="round" />
          <path d="M54 54 Q62 46 70 54" stroke={INK} strokeWidth="3.6" fill="none" strokeLinecap="round" />
          {smile(66)}
        </>
      );
  }
}

export default function AgentAvatar({
  agent, state = "idle", size = 72, delay = 0,
}: {
  agent: AgentDef;
  state?: AgentState;
  size?: number;
  delay?: number;
}) {
  const gid = `clay-${agent.shape}`;
  return (
    <div className={`agent state-${state}`} title={`${agent.name} — ${agent.role}`}>
      <div className="agent-face" style={{ animationDelay: `${delay}s` }}>
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={agent.name}>
          <defs>
            <radialGradient id={gid} cx="35%" cy="26%" r="82%">
              <stop offset="0%" stopColor={agent.light} />
              <stop offset="55%" stopColor={agent.body} />
              <stop offset="100%" stopColor={agent.shade} />
            </radialGradient>
          </defs>
          <Body agent={agent} gid={gid} />
          {/* shaded base + clay highlight */}
          <ellipse cx="50" cy="84" rx="30" ry="8" fill={agent.shade} opacity="0.35" />
          <ellipse cx="35" cy="32" rx="13" ry="8" fill="#ffffff" opacity="0.5" transform="rotate(-18 35 32)" />
          <circle cx="63" cy="27" r="3" fill="#ffffff" opacity="0.55" />
          <Face agent={agent} delay={delay} />
        </svg>
        {agent.badge && (
          <span className={`agent-badge identity${agent.shape === "guard" ? " ok" : ""}`} aria-hidden="true">
            {agent.badge}
          </span>
        )}
        {state === "waiting" && <span className="agent-badge state-badge">!</span>}
        {state === "blocked" && <span className="agent-badge state-badge stop">✕</span>}
        {state === "done" && agent.shape !== "guard" && (
          <span className="agent-badge state-badge ok">✓</span>
        )}
      </div>
      <div className="agent-shadow" style={{ animationDelay: `${delay}s` }} />
      <div className="agent-name">{agent.name}</div>
      <div className="agent-role">{agent.role}</div>
    </div>
  );
}
