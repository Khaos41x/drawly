import { createContext } from "react";
export const EditorChromeContext = createContext({
  title: "",
  status: "synced",
  online: true,
  savedAt: "",
  label: "",
  message: "",
  onBack: () => {},
  onRename: () => {},
  onRetry: () => {},
});
