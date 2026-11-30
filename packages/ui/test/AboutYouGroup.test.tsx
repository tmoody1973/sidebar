// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AboutYouGroup, locationLabel } from "../src/settings/AboutYouGroup";
import { memorySettings } from "../src/settings/store";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const group = (name: string) => screen.getByRole("radiogroup", { name });
const radio = (g: string, name: string) => within(group(g)).getByRole("radio", { name });
const off = (el: HTMLElement) => el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";

describe("locationLabel", () => {
  it("says what is set, in the design's form", () => {
    expect(locationLabel(null)).toBe("Not set.");
    expect(locationLabel({ state: "WI", congressional: 4, stateSenate: null, assembly: null })).toBe("Wisconsin, WI-4");
    expect(locationLabel({ state: "WI", congressional: null, stateSenate: null, assembly: null })).toBe("Wisconsin");
    expect(locationLabel({ state: "WI", congressional: 4, stateSenate: 7, assembly: 21 })).toBe("Wisconsin, WI-4 · Senate 7 · Assembly 21");
    expect(locationLabel({ state: "WI", congressional: null, stateSenate: 7, assembly: null })).toBe("Wisconsin · Senate 7");
  });
});

describe("AboutYouGroup", () => {
  it("shows the design's rows, labels, help and options, PRD defaults pressed", async () => {
    render(<AboutYouGroup settings={memorySettings()} />);
    expect(screen.getByRole("heading", { name: "About you" })).toBeTruthy();
    expect(screen.getByText("Changes which panels show first.")).toBeTruthy();
    expect(screen.getByText("For summaries and explanations.")).toBeTruthy();
    expect(screen.getByText("Used to show your legislators. Not set.")).toBeTruthy();
    expect(within(group("View")).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Citizen", "Journalist", "Student"]);
    expect(within(group("Reading level")).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Plain", "Standard", "Detailed"]);
    await waitFor(() => expect(radio("View", "Citizen").getAttribute("aria-checked")).toBe("true"));
    expect(radio("Reading level", "Standard").getAttribute("aria-checked")).toBe("true");
  });

  it("options with no effect yet are off, with a note saying what will use them", () => {
    render(<AboutYouGroup settings={memorySettings()} />);
    expect(off(radio("View", "Journalist"))).toBe(true);
    expect(off(radio("View", "Student"))).toBe(true);
    expect(off(radio("Reading level", "Plain"))).toBe(true);
    expect(off(radio("Reading level", "Detailed"))).toBe(true);
    expect(off(radio("View", "Citizen"))).toBe(false);
    expect(screen.getByText("Not built yet. Panels will use this to choose what shows first.")).toBeTruthy();
    expect(screen.getByText("Not built yet. The bill page will use this for its summaries.")).toBeTruthy();
    expect(screen.getByText("Not used yet. Take action will use it to show your legislators.")).toBeTruthy();
  });

  it("the help line shows the stored location", async () => {
    render(<AboutYouGroup settings={memorySettings({ location: { state: "WI", congressional: 4, stateSenate: null, assembly: null } })} />);
    expect(await screen.findByText("Used to show your legislators. Wisconsin, WI-4.")).toBeTruthy();
  });

  it("an unreadable store presses nothing and says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<AboutYouGroup settings={{ ...memorySettings(), get: () => Promise.reject(new Error("blocked")) }} />);
    await waitFor(() => expect(screen.getAllByText("Could not read this setting.").length).toBe(3));
    expect(radio("View", "Citizen").getAttribute("aria-checked")).toBe("false");
  });

  it("Change opens the location dialog", async () => {
    render(<AboutYouGroup settings={memorySettings()} />);
    fireEvent.click(screen.getByRole("button", { name: /Change/ }));
    expect(await screen.findByRole("heading", { name: "Your location" })).toBeTruthy();
  });
});
