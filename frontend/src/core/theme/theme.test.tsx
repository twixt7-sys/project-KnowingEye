import { AppearancePicker } from "@/shared/components/appearance-picker";
import { ThemeToggle } from "@/shared/components/common/theme-toggle";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyThemeToDocument } from "./apply-theme";
import { ThemeProvider } from "./theme-context";
import {
  DEFAULT_THEME_PREFERENCES,
  LEGACY_THEME_STORAGE_KEY,
  THEME_STORAGE_KEY,
  parseStoredTheme,
  readThemePreference,
} from "./theme-storage";

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.removeAttribute("data-color-theme");
});

describe("theme storage", () => {
  it("defaults to light + navy + solid", () => {
    expect(DEFAULT_THEME_PREFERENCES).toEqual({
      mode: "light",
      palette: "navy",
      background: "solid",
    });
    expect(readThemePreference()).toEqual(DEFAULT_THEME_PREFERENCES);
  });

  it("migrates the legacy next-themes value and ignores 'system'", () => {
    localStorage.setItem(LEGACY_THEME_STORAGE_KEY, "dark");
    expect(readThemePreference().mode).toBe("dark");
    expect(parseStoredTheme("system")).toEqual(DEFAULT_THEME_PREFERENCES);
  });

  it("falls back to defaults for garbage", () => {
    expect(parseStoredTheme("{not json")).toEqual(DEFAULT_THEME_PREFERENCES);
    expect(parseStoredTheme('{"palette":"nope","mode":"x"}')).toEqual(DEFAULT_THEME_PREFERENCES);
  });
});

describe("applyThemeToDocument", () => {
  it("sets the .dark class, palette attribute and token stylesheet", () => {
    applyThemeToDocument({ mode: "dark", palette: "violet", background: "mesh" });
    const root = document.documentElement;
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.dataset.colorTheme).toBe("violet");
    expect(root.style.getPropertyValue("--app-background-image")).toContain("radial-gradient");
    expect(document.getElementById("ke-theme-tokens")?.textContent).toContain(
      ':root[data-color-theme="violet"].dark',
    );
    applyThemeToDocument({ mode: "light", palette: "violet", background: "solid" });
    expect(root.classList.contains("dark")).toBe(false);
  });
});

describe("ThemeProvider", () => {
  it("ThemeToggle keeps its aria-label and flips the .dark class + storage", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    const toggle = screen.getByRole("button", { name: "Toggle theme" });
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? "{}").mode).toBe("dark");
  });

  it("AppearancePicker switches palette and background", () => {
    render(
      <ThemeProvider>
        <AppearancePicker />
      </ThemeProvider>,
    );
    expect(screen.getByText("Appearance")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Emerald/ }));
    fireEvent.click(screen.getByRole("radio", { name: /Mesh/ }));
    expect(document.documentElement.dataset.colorTheme).toBe("emerald");
    expect(document.documentElement.dataset.background).toBe("mesh");
  });
});
