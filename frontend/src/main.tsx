import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles/index.css";

async function bootstrap() {
  // Demo builds serve sample data from the page itself. The dynamic import keeps
  // all of that code out of normal builds' entry bundle.
  if (import.meta.env.VITE_DEMO_MODE === "true") await (await import("@/core/demo")).installDemo();

  createRoot(document.getElementById("root")!).render(<App />);
}

void bootstrap();
