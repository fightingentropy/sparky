import { createRoot } from "react-dom/client";
import "../theme.css";
import { Practice } from "./Practice";

// The host web view follows the appearance selected in Sparky settings.
const lightMode = window.matchMedia("(prefers-color-scheme: light)");
function syncTheme() {
  document.documentElement.dataset.theme = lightMode.matches ? "light" : "dark";
}
syncTheme();
lightMode.addEventListener("change", syncTheme);

createRoot(document.getElementById("root")!).render(<Practice />);
