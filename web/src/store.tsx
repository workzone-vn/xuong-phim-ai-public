import React, { createContext, useContext, useState, useCallback } from "react";

export type View = "manager" | "styles" | "cta" | "auto" | "project" | "insights";

export type Tab = { id: string };

type StoreState = {
  view: View;
  tabs: Tab[]; // open project tabs
  activeTab: string | null;
  showSettings: boolean;
};

type Store = StoreState & {
  go: (v: View) => void;
  openProject: (id: string) => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  openSettings: () => void;
  closeSettings: () => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<StoreState>({ view: "manager", tabs: [], activeTab: null, showSettings: false });

  const go = useCallback((view: View) => setS((p) => ({ ...p, view })), []);
  const openProject = useCallback((id: string) => setS((p) => ({
    ...p,
    view: "project",
    activeTab: id,
    tabs: p.tabs.some((t) => t.id === id) ? p.tabs : [...p.tabs, { id }],
  })), []);
  const closeTab = useCallback((id: string) => setS((p) => {
    const tabs = p.tabs.filter((t) => t.id !== id);
    const activeTab = p.activeTab === id ? (tabs[tabs.length - 1]?.id ?? null) : p.activeTab;
    return { ...p, tabs, activeTab, view: activeTab ? p.view : "manager" };
  }), []);
  const setActiveTab = useCallback((id: string) => setS((p) => ({ ...p, activeTab: id, view: "project" })), []);
  const openSettings = useCallback(() => setS((p) => ({ ...p, showSettings: true })), []);
  const closeSettings = useCallback(() => setS((p) => ({ ...p, showSettings: false })), []);

  return <Ctx.Provider value={{ ...s, go, openProject, closeTab, setActiveTab, openSettings, closeSettings }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}
