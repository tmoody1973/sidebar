// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BehaviorGroup } from "../src/settings/BehaviorGroup";
import { memorySettings } from "../src/settings/store";

afterEach(cleanup);

const group = (name: string) => screen.getByRole("radiogroup", { name });
const radios = (name: string) => within(group(name)).getAllByRole("radio");
const off = (el: HTMLElement) => el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";

describe("BehaviorGroup", () => {
  it("shows the design's two rows and options with the defaults pressed", async () => {
    render(<BehaviorGroup settings={memorySettings()} scope="extension" />);
    expect(screen.getByRole("heading", { name: "Behavior" })).toBeTruthy();
    expect(screen.getByText("Sidebar reads a page only when this allows it.")).toBeTruthy();
    expect(screen.getByText("When a watched bill or topic changes.")).toBeTruthy();
    expect(radios("When to run").map((r) => r.textContent)).toEqual(["Only when clicked", "Automatically on approved sites"]);
    expect(radios("Alerts").map((r) => r.textContent)).toEqual(["Off", "Weekly digest", "When a bill moves"]);
    await waitFor(() => expect(radios("When to run")[0]!.getAttribute("aria-checked")).toBe("true"));
    expect(radios("Alerts")[0]!.getAttribute("aria-checked")).toBe("true");
  });

  it("extension: Automatically is off with its note; the alert options are off with theirs", () => {
    render(<BehaviorGroup settings={memorySettings()} scope="extension" />);
    expect(off(radios("When to run")[1]!)).toBe(true);
    expect(off(radios("When to run")[0]!)).toBe(false);
    expect(screen.getByText("Automatic reading is not built yet.")).toBeTruthy();
    expect(off(radios("Alerts")[1]!)).toBe(true);
    expect(off(radios("Alerts")[2]!)).toBe(true);
    expect(screen.getByText("Not built yet.")).toBeTruthy();
  });

  it("website: When to run is set in the extension, so both options are off", () => {
    render(<BehaviorGroup settings={memorySettings()} scope="website" />);
    expect(screen.getByText("Set in the Sidebar extension.")).toBeTruthy();
    for (const r of radios("When to run")) expect(off(r)).toBe(true);
  });
});
