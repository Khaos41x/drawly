import { memo, useMemo, useRef, useCallback } from "react";
import {
  Excalidraw,
  MainMenu,
  Footer,
  WelcomeScreen,
} from "@excalidraw/excalidraw";
import { BoardTools } from "./BoardTools";
import { Brand } from "./Brand";
import { ShareControls, ThemeToggle } from "./Sharing";
import { AskButton, StudioButtons } from "./Studio";
import { isKanbanLink, renderKanban } from "./BoardKanban";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { Collaboration } from "./lib/collaboration";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { Snapshot } from "./lib/model";

import { CloudMenu, CloudIndicator } from "./EditorChrome";

const renderSharing = () => (
  <div className="board-controls">
    <BoardTools />
    <ThemeToggle />
    <StudioButtons />
    <ShareControls />
    <AskButton />
  </div>
);
const nativeUIOptions = { canvasActions: { toggleTheme: true } };

// Persistence feedback never becomes an editor prop. The scene is supplied once
// on mount; confirmed cloud saves only advance the revision held by Editor.
export const NativeCanvas = memo(function NativeCanvas({
  snapshot,
  theme,
  title,
  onChange,
  onExport,
  onSave,
  onThemeChange,
  onReady,
  collaboration,
  initiallyReadOnly,
}: {
  onReady?: (api: ExcalidrawImperativeAPI | null) => void;
  collaboration?: Collaboration | null;
  initiallyReadOnly?: boolean;
  snapshot: Snapshot;
  theme: "light" | "dark";
  title: string;
  onChange: (
    elements: readonly ExcalidrawElement[],
    state: AppState,
    files: BinaryFiles,
  ) => void;
  onExport: () => void;
  onSave: () => Promise<boolean>;
  onThemeChange: (theme: "light" | "dark") => void;
}) {
  const initialData = useMemo(
    () => ({
      ...snapshot.scene,
      appState: {
        ...snapshot.scene.appState,
        ...(initiallyReadOnly ? { viewModeEnabled: true } : {}),
      },
      files: snapshot.files,
      scrollToContent: true,
    }),
    [snapshot, initiallyReadOnly],
  );
  const previousNativeTheme = useRef(theme);
  const change = useCallback(
    (
      elements: readonly ExcalidrawElement[],
      state: AppState,
      files: BinaryFiles,
    ) => {
      // A controlled prop is acknowledged after the native editor's update.
      // Only a new native transition (e.g. the keyboard shortcut) travels back up;
      // an old value reported during a parent update must not undo that update.
      const nativeThemeChanged = previousNativeTheme.current !== state.theme;
      previousNativeTheme.current = state.theme;
      if (nativeThemeChanged && state.theme !== theme)
        onThemeChange(state.theme);
      onChange(elements, state, files);
    },
    [onChange, onThemeChange, theme],
  );
  return (
    <Excalidraw
      initialData={initialData}
      onExcalidrawAPI={onReady}
      onPointerUpdate={collaboration?.pointer}
      isCollaborating={!!collaboration}
      renderTopRightUI={renderSharing}
      onChange={change}
      theme={theme}
      onThemeChange={(next) => {
        if (next !== "system") onThemeChange(next);
      }}
      langCode="pt-BR"
      name={title}
      UIOptions={nativeUIOptions}
      validateEmbeddable={isKanbanLink}
      renderEmbeddable={renderKanban}
    >
      <WelcomeScreen>
        <WelcomeScreen.Hints.MenuHint />
        <WelcomeScreen.Hints.ToolbarHint />
        <WelcomeScreen.Hints.HelpHint />
        <WelcomeScreen.Center>
          <WelcomeScreen.Center.Logo>
            <div className="drawly-welcome-brand">
              <Brand />
            </div>
          </WelcomeScreen.Center.Logo>
          <WelcomeScreen.Center.Heading>
            Um espaço para sua próxima ideia.
          </WelcomeScreen.Center.Heading>
          <WelcomeScreen.Center.Menu>
            <WelcomeScreen.Center.MenuItemLoadScene />
            <WelcomeScreen.Center.MenuItemHelp />
          </WelcomeScreen.Center.Menu>
        </WelcomeScreen.Center>
      </WelcomeScreen>
      <MainMenu>
        <CloudMenu />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.LoadScene />
        <MainMenu.Item onSelect={() => void onSave()}>
          Salvar na nuvem
        </MainMenu.Item>
        <MainMenu.Item onSelect={onExport}>
          Exportar quadro completo
        </MainMenu.Item>
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
        <MainMenu.DefaultItems.ToggleTheme allowSystemTheme={false} />
      </MainMenu>
      <Footer>
        <CloudIndicator />
      </Footer>
    </Excalidraw>
  );
});
