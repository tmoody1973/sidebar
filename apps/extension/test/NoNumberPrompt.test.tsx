// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoNumberPrompt } from "../src/panel/NoNumberPrompt";

afterEach(cleanup);

describe("NoNumberPrompt", () => {
  it("says nothing was sent and searches only when the reader asks", () => {
    const onSearch = vi.fn();
    render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} />);
    expect(screen.getByText("No bill number found in this story")).toBeTruthy();
    expect(screen.getByText(/Nothing has left your device\./)).toBeTruthy();
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("explains what the search would send before the reader presses it", () => {
    render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} />);
    expect(screen.getByText(/search words chosen on your device/)).toBeTruthy();
    expect(screen.getByText(/never the article/)).toBeTruthy();
  });

  it("when numbers were looked up but none matched, says so and does not claim nothing left the device", () => {
    const onSearch = vi.fn();
    render(<NoNumberPrompt onSearch={onSearch} lookedUp />);
    expect(screen.getByText("No bill number found in this story")).toBeTruthy();
    expect(screen.getByText("Sidebar found possible bill numbers but could not match any to an official record, so none is shown.")).toBeTruthy();
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
    expect(screen.queryByText(/found no bill cited by number/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});
