"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

const STORAGE_KEY = "orchestrix-dark";
const EVENT = "orchestrix-theme";

/**
 * Runs before hydration (inlined in <head>) so the correct theme is applied
 * on first paint. Dark ("the stage") is the default when nothing is saved.
 */
export const themeInitScript = `(function(){try{var s=localStorage.getItem("${STORAGE_KEY}");var d=s===null?true:s==="true";document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

type DarkModeContextType = {
  dark: boolean;
  toggle: () => void;
};

const DarkModeContext = createContext<DarkModeContextType>({ dark: false, toggle: () => {} });

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
const getSnapshot = () => document.documentElement.classList.contains("dark");
const getServerSnapshot = () => false;

function setTheme(next: boolean) {
  document.documentElement.classList.toggle("dark", next);
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function DarkModeProvider({ children }: { children: React.ReactNode }) {
  const dark = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const toggle = () => setTheme(!getSnapshot());

  return <DarkModeContext.Provider value={{ dark, toggle }}>{children}</DarkModeContext.Provider>;
}

export const useDarkMode = () => useContext(DarkModeContext);
