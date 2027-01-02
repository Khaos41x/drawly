import {
  Building2,
  CircuitBoard,
  Eye,
  FileText,
  GitBranch,
  Globe,
  ImagePlus,
  Search,
  Shapes,
  SquareKanban,
  Table2,
  type LucideIcon,
} from "lucide-react";
import type { Idea } from "./lib/ideas";

const icons: Record<Idea["icon"], LucideIcon> = {
  imagem: ImagePlus,
  sistema: Shapes,
  circuito: CircuitBoard,
  planta: Building2,
  tabela: Table2,
  web: Globe,
  olho: Eye,
  texto: FileText,
  tarefas: SquareKanban,
  codigo: GitBranch,
  falhas: Search,
};
export function AiIdeas({
  ideas,
  short,
  onPick,
  onPhoto,
}: {
  ideas: Idea[];
  short?: boolean;
  onPick: (ask: string) => void;
  onPhoto: () => void;
}) {
  return (
    <ul className="ai-ideas">
      {ideas.map(({ icon, label, short: brief, ask, photo }) => {
        const Icon = icons[icon];
        return (
          <li key={label}>
            <button
              type="button"
              onClick={() => (photo ? onPhoto() : onPick(ask ?? label))}
            >
              <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              <span>{short ? brief : label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
