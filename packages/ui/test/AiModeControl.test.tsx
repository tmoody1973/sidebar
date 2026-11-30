// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiModeControl, CloudConsentControl } from "../src/AiModeControl";

afterEach(cleanup);

describe("AiModeControl", () => {
  it("shows the label, the help line, and which mode is pressed", () => {
    render(<AiModeControl value="device-first" onChange={vi.fn()} />);
    expect(screen.getByText("AI mode")).toBeTruthy();
    expect(screen.getByText("On-device only turns off every cloud feature.")).toBeTruthy();
    expect(screen.getByRole("group", { name: "AI mode" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "On-device first" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "On-device only" }).getAttribute("aria-pressed")).toBe("false");
  });
  it("calls onChange with the clicked mode", () => {
    const onChange = vi.fn();
    render(<AiModeControl value="device-first" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "On-device only" }));
    expect(onChange).toHaveBeenCalledWith("device-only");
  });
  it("uses the mockup's selected and unselected styles", () => {
    render(<AiModeControl value="device-only" onChange={vi.fn()} />);
    const on = screen.getByRole("button", { name: "On-device only" }).className;
    const off = screen.getByRole("button", { name: "On-device first" }).className;
    for (const c of ["border-[#1F4FD8]", "bg-[#E3ECFF]", "text-[#163BA6]", "font-semibold", "min-h-11"]) expect(on).toContain(c);
    for (const c of ["border-[#D0D5DD]", "bg-white", "text-[#344054]", "font-medium", "min-h-11"]) expect(off).toContain(c);
  });
});

// I2: the Cloud consent row of mockups/Settings.dc.html (line 85), the same row as AI mode.
describe("CloudConsentControl", () => {
  it("shows the mockup's label, help line and three options, with the stored one pressed", () => {
    render(<CloudConsentControl value="never" onChange={vi.fn()} />);
    expect(screen.getByText("Cloud consent")).toBeTruthy();
    expect(screen.getByText("When a bill is too long for the on-device model.")).toBeTruthy();
    const group = screen.getByRole("group", { name: "Cloud consent" });
    expect([...group.querySelectorAll("button")].map((b) => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([
      ["Ask every time", "false"],
      ["Always allow", "false"],
      ["Never", "true"],
    ]);
  });
  it("maps the options to the consent store's values", () => {
    const onChange = vi.fn();
    render(<CloudConsentControl value="never" onChange={onChange} />);
    for (const name of ["Ask every time", "Always allow", "Never"]) fireEvent.click(screen.getByRole("button", { name }));
    expect(onChange.mock.calls).toEqual([["ask"], ["always"], ["never"]]);
  });
  it("looks like the AI mode row: the same classes on the same kind of button", () => {
    render(<><AiModeControl value="device-first" onChange={vi.fn()} /><CloudConsentControl value="ask" onChange={vi.fn()} /></>);
    expect(screen.getByRole("button", { name: "Ask every time" }).className).toBe(screen.getByRole("button", { name: "On-device first" }).className);
    expect(screen.getByRole("button", { name: "Never" }).className).toBe(screen.getByRole("button", { name: "On-device only" }).className);
  });
});

describe("a row whose value is not known", () => {
  it("presses neither option and shows the row's note", () => {
    render(<AiModeControl value={null} note="Could not read this setting." onChange={vi.fn()} />);
    for (const name of ["On-device only", "On-device first"]) expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("alert").textContent).toBe("Could not read this setting.");
  });
});
