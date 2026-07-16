import React from "react";
import { createRoot } from "react-dom/client";
import { Agentation } from "agentation";
import "./theme/global.css";
import { StoreProvider } from "./store";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
    {/* Agentation — click UI để annotate → context cho AI coding agent (chỉ khi dev) */}
    {import.meta.env.DEV && <Agentation />}
  </React.StrictMode>
);
