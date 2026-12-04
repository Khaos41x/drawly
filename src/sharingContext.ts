import { createContext } from "react";
import type { Collaboration } from "./lib/collaboration";
export const SharingContext = createContext<{
  id: string;
  userId: string;
  ownerId: string;
  controller: Collaboration | null;
  onEnabled: () => void;
  onPrepare: () => Promise<boolean>;
  onSettled: () => void;
}>({
  id: "",
  userId: "",
  ownerId: "",
  controller: null,
  onEnabled: () => {},
  onPrepare: async () => true,
  onSettled: () => {},
});
