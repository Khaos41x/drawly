import { KeyRound, Terminal } from "lucide-react";
import type { Agent } from "./lib/ai";
import { icons, iconSvg } from "./lib/icons";

const claude = `data:image/svg+xml;base64,${btoa(
  iconSvg(icons.find((icon) => icon.id === "claude")!),
)}`;
export function AgentLogo({
  agent,
  size = 26,
}: {
  agent: Agent;
  size?: number;
}) {
  if (agent === "claude")
    return <img src={claude} width={size} height={size} alt="" />;
  const Icon = agent === "codex" ? Terminal : KeyRound;
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />;
}
