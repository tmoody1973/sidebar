import "@sidebar/ui/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

function Panel() {
  return (
    <main className="p-4">
      <h1 className="text-lg font-semibold">Sidebar</h1>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Side panel root element missing");
createRoot(root).render(
  <StrictMode>
    <Panel />
  </StrictMode>,
);
