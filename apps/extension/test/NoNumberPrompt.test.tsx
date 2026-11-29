// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoNumberPrompt } from "../src/panel/NoNumberPrompt";

afterEach(cleanup);

describe("NoNumberPrompt", () => {
  it("says nothing was sent and searches only when the reader asks", () => {
    const onSearch = vi.fn();
    render(<NoNumberPrompt onSearch={onSearch} />);
    expect(screen.getByText("No bill number found in this story")).toBeTruthy();
    expect(screen.getByText(/Nothing has left your device\./)).toBeTruthy();
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("explains what the search would send before the reader presses it", () => {
    render(<NoNumberPrompt onSearch={vi.fn()} />);
    expect(screen.getByText(/search words chosen on your device/)).toBeTruthy();
    expect(screen.getByText(/never the article/)).toBeTruthy();
  });
});
