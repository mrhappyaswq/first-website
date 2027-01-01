// Light and dark.
import { settings } from "./store.js";

const dark = matchMedia("(prefers-color-scheme: dark)");
export function applyTheme() {
  const on = settings.theme === "dark" || (settings.theme === "auto" && dark.matches);
  document.documentElement.dataset.theme = on ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = on ? "#121a24" : "#f1f5f2";
}
dark.addEventListener("change", applyTheme);
