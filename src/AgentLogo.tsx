import logos from "./lib/logos.json";
import { serviceOf } from "./lib/services";

const paths: Record<string, string> = { ...logos, anthropic: logos.claude };
/** The mark of who thinks, in one color; the ones without a mark get a letter. */
export function AgentLogo({ id, size = 20 }: { id: string; size?: number }) {
  const path = paths[id === "codex" ? "openai" : id];
  return (
    <svg
      className="agent-logo"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      {path ? (
        <path d={path} />
      ) : (
        <text
          x="12"
          y="18.5"
          textAnchor="middle"
          fontSize="19"
          fontWeight="700"
        >
          {serviceOf(id).nome[0]}
        </text>
      )}
    </svg>
  );
}
