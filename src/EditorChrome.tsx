import { useContext, useState } from "react";
import { useStudio } from "./studioContext";
import { EditorChromeContext } from "./editorChromeContext";
import { MainMenu } from "@excalidraw/excalidraw";
import {
  ArrowLeft,
  Pencil,
  Cloud,
  GitBranch,
  CloudOff,
  Check,
  LoaderCircle,
  AlertTriangle,
} from "lucide-react";

function SyncDetails() {
  const cloud = useContext(EditorChromeContext);
  return (
    <div className="cloud-details">
      <strong>{cloud.label}</strong>
      {cloud.savedAt && <p>Última confirmação da nuvem: {cloud.savedAt}.</p>}
      <p>
        {cloud.message ||
          "As alterações são salvas automaticamente. Quadros sincronizados ficam disponíveis em outros dispositivos."}
      </p>
      {cloud.status === "error" && cloud.online && (
        <button onClick={cloud.onRetry}>Tentar novamente</button>
      )}
    </div>
  );
}

export function CloudMenu() {
  const cloud = useContext(EditorChromeContext);
  const { setPanel } = useStudio();
  return (
    <>
      <div className="cloud-board-name" title={cloud.title}>
        {cloud.title}
      </div>
      <MainMenu.Item icon={<ArrowLeft size={16} />} onSelect={cloud.onBack}>
        Voltar aos quadros
      </MainMenu.Item>
      {cloud.canRename && (
        <MainMenu.Item icon={<Pencil size={16} />} onSelect={cloud.onRename}>
          Renomear quadro
        </MainMenu.Item>
      )}
      <MainMenu.Item
        icon={<GitBranch size={16} />}
        onSelect={() => setPanel("github")}
      >
        Ligar ao GitHub
      </MainMenu.Item>
      <details className="cloud-menu-sync">
        <summary>Sincronização</summary>
        <SyncDetails />
      </details>
    </>
  );
}

export function CloudIndicator() {
  const cloud = useContext(EditorChromeContext);
  const [expanded, setExpanded] = useState(false);
  const quiet = cloud.online && cloud.status === "synced";
  const Icon = !cloud.online
    ? CloudOff
    : cloud.status === "saving"
      ? LoaderCircle
      : quiet
        ? Check
        : cloud.status === "conflict"
          ? AlertTriangle
          : Cloud;
  return (
    <div className={`cloud-sync ${quiet ? "quiet" : cloud.status}`}>
      {expanded && (
        <div className="cloud-sync-popover">
          <SyncDetails />
        </div>
      )}
      <button
        className="cloud-sync-toggle secondary"
        aria-label={`Sincronização: ${cloud.label}`}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        title={cloud.label}
      >
        <Icon
          size={14}
          className={cloud.status === "saving" ? "spin" : undefined}
        />
        <span role="status" className={quiet ? "sr-only" : undefined}>
          {cloud.label}
        </span>
      </button>
    </div>
  );
}
