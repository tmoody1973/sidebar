// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoNumberPrompt } from "../src/panel/NoNumberPrompt";

afterEach(cleanup);

describe("NoNumberPrompt", () => {
  it("says nothing was sent and searches only when the reader asks", () => {
    const onSearch = vi.fn();
    render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent />);
    expect(screen.getByText("No bill number found in this story")).toBeTruthy();
    expect(screen.getByText("Sidebar read this story on your device and found no bill cited by number. Nothing has left your device.")).toBeTruthy();
    expect(onSearch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("explains what the search would send before the reader presses it", () => {
    render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent />);
    expect(screen.getByText("Sidebar can look for related bills in the official records. It sends only a few search words and up to two policy-area names chosen on your device, plus member ID numbers for any lawmakers it recognizes \u2014 never the article.")).toBeTruthy();
  });

  it("when numbers were looked up but none matched, says so and does not claim nothing left the device", () => {
    const onSearch = vi.fn();
    render(<NoNumberPrompt onSearch={onSearch} lookedUp nothingSent={false} />);
    expect(screen.getByText("No bill number found in this story")).toBeTruthy();
    expect(screen.getByText("Sidebar found possible bill numbers but could not match any to an official record, so none is shown.")).toBeTruthy();
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
    expect(screen.queryByText(/found no bill cited by number/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Look for related bills" }));
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  // The article's rows say something was sent for it earlier (search words, or text with an approval), or are not known.
  it("when something was sent for this article before, or that is not known, it does not say nothing left the device", () => {
    render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent={false} />);
    expect(screen.getByText("Sidebar read this story on your device and found no bill cited by number. The privacy ledger shows what was sent.")).toBeTruthy();
    expect(screen.queryByText(/Nothing has left your device/)).toBeNull();
    expect(screen.getByRole("button", { name: "Look for related bills" })).toBeTruthy();
  });

  describe("where to search", () => {
    const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;
    const look = () => screen.getByRole("button", { name: "Look for related bills" });

    it('shows "Search in" with Wisconsin Legislature and Congress, both ticked', () => {
      const onSearch = vi.fn();
      render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent />);
      const group = screen.getByRole("group", { name: "Search in" });
      expect(within(group).getByRole("checkbox", { name: "Wisconsin Legislature" })).toBeTruthy();
      expect(within(group).getByRole("checkbox", { name: "Congress" })).toBeTruthy();
      expect(box("Wisconsin Legislature").checked).toBe(true);
      expect(box("Congress").checked).toBe(true);
      fireEvent.click(look());
      expect(onSearch).toHaveBeenCalledWith(["wi", "us"]);
    });

    it("unticking Congress searches Wisconsin only", () => {
      const onSearch = vi.fn();
      render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent />);
      fireEvent.click(box("Congress"));
      expect(box("Congress").checked).toBe(false);
      fireEvent.click(look());
      expect(onSearch).toHaveBeenCalledWith(["wi"]);
    });

    it("unticking Wisconsin searches Congress only", () => {
      const onSearch = vi.fn();
      render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent />);
      fireEvent.click(box("Wisconsin Legislature"));
      fireEvent.click(look());
      expect(onSearch).toHaveBeenCalledWith(["us"]);
    });

    it('with neither ticked the button is disabled and the prompt says "Choose at least one place to search."', () => {
      const onSearch = vi.fn();
      render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent />);
      expect(screen.queryByText("Choose at least one place to search.")).toBeNull();
      fireEvent.click(box("Wisconsin Legislature"));
      fireEvent.click(box("Congress"));
      expect(screen.getByText("Choose at least one place to search.")).toBeTruthy();
      expect(look().hasAttribute("disabled") || look().getAttribute("aria-disabled") === "true" || look().hasAttribute("data-disabled")).toBe(true);
      fireEvent.click(look());
      expect(onSearch).not.toHaveBeenCalled();
      fireEvent.click(box("Congress"));
      expect(screen.queryByText("Choose at least one place to search.")).toBeNull();
      fireEvent.click(look());
      expect(onSearch).toHaveBeenCalledWith(["us"]);
    });

    it("with neither ticked the hint is announced and describes the disabled button; with one ticked it does not", () => {
      render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent />);
      expect(look().getAttribute("aria-describedby")).toBeNull();
      fireEvent.click(box("Wisconsin Legislature"));
      fireEvent.click(box("Congress"));
      const id = look().getAttribute("aria-describedby");
      expect(id).toBeTruthy();
      const hint = document.getElementById(id!)!;
      expect(hint.textContent).toBe("Choose at least one place to search.");
      expect(hint.getAttribute("role")).toBe("status");
      fireEvent.click(box("Congress"));
      expect(look().getAttribute("aria-describedby")).toBeNull();
    });

    it("comes back with the places the reader had chosen (initialPlaces)", () => {
      const onSearch = vi.fn();
      render(<NoNumberPrompt onSearch={onSearch} lookedUp={false} nothingSent initialPlaces={["wi"]} />);
      expect(box("Wisconsin Legislature").checked).toBe(true);
      expect(box("Congress").checked).toBe(false);
      fireEvent.click(look());
      expect(onSearch).toHaveBeenCalledWith(["wi"]);
    });

    it("both checkboxes and the button are at least 44 px tall", () => {
      render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent />);
      for (const name of ["Wisconsin Legislature", "Congress"]) expect(box(name).closest("label")!.className).toMatch(/\bmin-h-11\b/);
      expect(look().className).toMatch(/\bmin-h-11\b/);
    });

    it("the boxes sit between the explanation and the button", () => {
      render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent />);
      const explain = screen.getByText(/Sidebar can look for related bills in the official records/);
      const group = screen.getByRole("group", { name: "Search in" });
      expect(explain.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(group.compareDocumentPosition(look()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("the cloud sentence still renders with the boxes", () => {
      render(<NoNumberPrompt onSearch={vi.fn()} lookedUp={false} nothingSent cloudSearch />);
      expect(screen.getByText(/finding the story's topic means sending part of the article to the cloud, so Sidebar will ask you first\./)).toBeTruthy();
      expect(screen.getByRole("group", { name: "Search in" })).toBeTruthy();
    });
  });
});
