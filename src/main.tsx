import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { Waiting } from "./Art";
import { TimerNotice } from "./TimerNotice";
import { UpdateNotice } from "./UpdateNotice";
import { pageCode } from "./lib/page";
import "./styles.css";
import "./kanban.css";

// The editor and the board previews load their fonts from the same folder.
(window as Window & { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH =
  `${import.meta.env.BASE_URL}excalidraw-assets/`;

const PublicPage = React.lazy(() => import("./PublicPage"));
const GuidePage = React.lazy(() => import("./GuidePage"));
const code = pageCode();
const help = /^\/ajuda(\.html|\/)?$/.test(location.pathname);

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {code || help ? (
      <React.Suspense
        fallback={
          <main className="center-state">
            <Waiting>Abrindo…</Waiting>
          </main>
        }
      >
        {code ? <PublicPage code={code} /> : <GuidePage />}
      </React.Suspense>
    ) : (
      <>
        <App />
        <TimerNotice />
      </>
    )}
    <UpdateNotice />
  </React.StrictMode>,
);
