"use client";

/**
 * Soft 3D clay blob agent, matching the live site: shaded body, highlight,
 * rosy cheeks, glossy eyes with catchlights, ground shadow, squash-stretch
 * bobbing, blinking. State is carried by motion, not a spinner.
 */
export type AgentState = "idle" | "working" | "thinking" | "waiting" | "blocked" | "done";

export interface AgentDef {
  name: string;
  role: string;
  body: string;
  shade: string;
  light: string;
}

export const AGENTS: AgentDef[] = [
  { name: "Sourcing", role: "suppliers dhoondhta hai", body: "#e8a55a", shade: "#c97f3a", light: "#f6c88f" },
  { name: "Negotiator", role: "bargain karta hai", body: "#cc785c", shade: "#a9583e", light: "#e2a58c" },
  { name: "Benchmark", role: "price check karta hai", body: "#5db8a6", shade: "#3f8f7f", light: "#93d3c4" },
  { name: "Pooling", role: "founders jodta hai", body: "#d9a05b", shade: "#b57f3d", light: "#ecc08c" },
  { name: "Guard", role: "ceiling bachata hai", body: "#8a9a5b", shade: "#6b7a44", light: "#b3c08a" },
  { name: "Orchestrator", role: "team chalata hai", body: "#c46a8a", shade: "#9e4f6d", light: "#dda0b6" },
];

export default function AgentAvatar({
  agent, state = "idle", size = 72, delay = 0,
}: {
  agent: AgentDef;
  state?: AgentState;
  size?: number;
  delay?: number;
}) {
  const gid = `clay-${agent.name}`;
  return (
    <div className={`agent state-${state}`} title={`${agent.name} — ${agent.role}`}>
      <div className="agent-face" style={{ animationDelay: `${delay}s` }}>
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={agent.name}>
          <defs>
            <radialGradient id={gid} cx="35%" cy="28%" r="80%">
              <stop offset="0%" stopColor={agent.light} />
              <stop offset="55%" stopColor={agent.body} />
              <stop offset="100%" stopColor={agent.shade} />
            </radialGradient>
          </defs>
          <ellipse cx="50" cy="56" rx="38" ry="34" fill={`url(#${gid})`} />
          <ellipse cx="36" cy="34" rx="14" ry="9" fill="#ffffff" opacity="0.45" />
          <ellipse cx="30" cy="64" rx="8" ry="5" fill="#e88a7a" opacity="0.55" />
          <ellipse cx="70" cy="64" rx="8" ry="5" fill="#e88a7a" opacity="0.55" />
          <g className="agent-eyes" style={{ animationDelay: `${delay}s` }}>
            <circle cx="38" cy="54" r="5.5" fill="#241d18" />
            <circle cx="62" cy="54" r="5.5" fill="#241d18" />
            <circle cx="40" cy="52" r="1.8" fill="#ffffff" />
            <circle cx="64" cy="52" r="1.8" fill="#ffffff" />
          </g>
          <path d="M42 68 Q50 74 58 68" stroke="#241d18" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
        {state === "waiting" && <span className="agent-badge">!</span>}
        {state === "blocked" && <span className="agent-badge stop">✕</span>}
        {state === "done" && <span className="agent-badge ok">✓</span>}
      </div>
      <div className="agent-shadow" style={{ animationDelay: `${delay}s` }} />
      <div className="agent-name">{agent.name}</div>
      <div className="agent-role">{agent.role}</div>
    </div>
  );
}
