// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiModeControl } from "../src/AiModeControl";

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
