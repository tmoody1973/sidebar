import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { entryPath } from "./routes";
import { services } from "./services";

const root = document.getElementById("root");
if (!root) throw new Error("Root element missing");
const pathname = entryPath(location.pathname, location.hash);
if (pathname !== location.pathname) history.replaceState(null, "", `${pathname}${location.search}${location.hash}`);
createRoot(root).render(
  <StrictMode>
    <App services={services} pathname={pathname} />
  </StrictMode>,
);
