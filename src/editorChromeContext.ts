import { createContext } from "react";
export const EditorChromeContext = createContext({
  title: "",
  theme: "light",
  canRename: true,
  status: "synced",
  online: true,
  savedAt: "",
  label: "",
  message: "",
  onBack: () => {},
  onRename: () => {},
  onRetry: () => {},
  onToggleTheme: () => {},
});
