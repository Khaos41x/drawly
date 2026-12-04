import { createContext } from "react";
export const EditorChromeContext = createContext({
  title: "",
  canRename: true,
  status: "synced",
  online: true,
  savedAt: "",
  label: "",
  message: "",
  onBack: () => {},
  onRename: () => {},
  onRetry: () => {},
});
