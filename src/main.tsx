import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { TimerNotice } from "./TimerNotice";
import { UpdateNotice } from "./UpdateNotice";
import "./styles.css";
import "./kanban.css";

// The editor and the board previews load their fonts from the same folder.
(window as Window & { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
  `${import.meta.env.BASE_URL}excalidraw-assets/`;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
    <TimerNotice />
    <UpdateNotice />
  </React.StrictMode>,
);
