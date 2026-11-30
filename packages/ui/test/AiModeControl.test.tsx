// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiModeControl, CloudConsentControl, SettingRow } from "../src/AiModeControl";

afterEach(cleanup);

const checked = (name: string) => screen.getByRole("radio", { name }).getAttribute("aria-checked");

describe("AiModeControl", () => {
  it("shows the label, the help line, and which mode is pressed", () => {
    render(<AiModeControl value="device-first" onChange={vi.fn()} />);
    expect(screen.getByText("AI mode")).toBeTruthy();
    expect(screen.getByText("On-device only turns off every cloud feature.")).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "AI mode" })).toBeTruthy();
    expect(checked("On-device first")).toBe("true");
    expect(checked("On-device only")).toBe("false");
  });
  it("calls onChange with the clicked mode", () => {
    const onChange = vi.fn();
    render(<AiModeControl value="device-first" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "On-device only" }));
    expect(onChange).toHaveBeenCalledWith("device-only");
  });
  it("keeps the design's option measurements and colours", () => {
    render(<AiModeControl value="device-only" onChange={vi.fn()} />);
    const cls = screen.getByRole("radio", { name: "On-device only" }).className;
    for (const c of ["min-h-11", "rounded-lg", "px-[14px]", "text-[13px]", "border-[#D0D5DD]", "bg-white", "text-[#344054]", "data-[selected=true]:border-[#1F4FD8]", "data-[selected=true]:bg-[#E3ECFF]", "data-[selected=true]:text-[#163BA6]"]) {
      expect(cls).toContain(c);
    }
  });
});

// I2: the Cloud consent row of mockups/Settings.dc.html (line 85), the same row as AI mode.
describe("CloudConsentControl", () => {
  it("shows the mockup's label, help line and three options, with the stored one pressed", () => {
    render(<CloudConsentControl value="never" onChange={vi.fn()} />);
    expect(screen.getByText("Cloud consent")).toBeTruthy();
    expect(screen.getByText("When a bill is too long for the on-device model.")).toBeTruthy();
    const group = screen.getByRole("radiogroup", { name: "Cloud consent" });
    expect([...group.querySelectorAll("[role=radio]")].map((b) => [b.textContent, b.getAttribute("aria-checked")])).toEqual([
      ["Ask every time", "false"],
      ["Always allow", "false"],
      ["Never", "true"],
    ]);
  });
  it("maps the options to the consent store's values", () => {
    const onChange = vi.fn();
    render(<CloudConsentControl value="never" onChange={onChange} />);
    for (const name of ["Ask every time", "Always allow", "Never"]) fireEvent.click(screen.getByRole("radio", { name }));
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(["ask", "always", "never"]);
  });
  it("looks like the AI mode row: the same classes on the same kind of button", () => {
    render(<><AiModeControl value="device-first" onChange={vi.fn()} /><CloudConsentControl value="ask" onChange={vi.fn()} /></>);
    expect(screen.getByRole("radio", { name: "Ask every time" }).className).toBe(screen.getByRole("radio", { name: "On-device first" }).className);
  });
});

describe("a row whose value is not known", () => {
  it("presses neither option and shows the row's note", () => {
    render(<AiModeControl value={null} note="Could not read this setting." onChange={vi.fn()} />);
    for (const name of ["On-device only", "On-device first"]) expect(checked(name)).toBe("false");
    expect(screen.getByRole("alert").textContent).toBe("Could not read this setting.");
  });
});

describe("SettingRow options that are not built yet", () => {
  const options = [{ value: "a", text: "A" }, { value: "b", text: "B" }] as const;
  it("a disabled value cannot be chosen, and the detail line is shown", () => {
    const onChange = vi.fn();
    render(<SettingRow label="View" help="h" options={options} value="a" disabledValues={["b"]} detail="Not built yet." onChange={onChange} />);
    const b = screen.getByRole("radio", { name: "B" });
    expect(b.hasAttribute("disabled") || b.getAttribute("aria-disabled") === "true").toBe(true);
    fireEvent.click(b);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Not built yet.")).toBeTruthy();
  });
  it("a one-option row is an action button", () => {
    const onChange = vi.fn();
    render(<SettingRow label="Location" help="h" options={[{ value: "change", text: "Change" }]} value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Change/ }));
    expect(onChange).toHaveBeenCalledWith("change");
  });
});
