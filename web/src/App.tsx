import React from "react";
import { useStore } from "./store";
import { Window } from "./components/Window";
import { Manager } from "./screens/Manager";
import { Styles } from "./screens/Styles";
import { Cta } from "./screens/Cta";
import { Automation } from "./screens/Automation";
import { Insights } from "./screens/Insights";
import { Project } from "./screens/Project";
import { Settings } from "./components/Settings";

export function App() {
  const store = useStore();
  return (
    <Window onSettings={store.openSettings} onHome={() => store.go("manager")}>
      {store.view === "manager" && <Manager />}
      {store.view === "styles" && <Styles />}
      {store.view === "cta" && <Cta />}
      {store.view === "auto" && <Automation />}
      {store.view === "insights" && <Insights />}
      {store.view === "project" && <Project />}
      {store.showSettings && <Settings onClose={store.closeSettings} />}
    </Window>
  );
}
