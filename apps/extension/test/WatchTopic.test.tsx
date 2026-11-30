// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WatchTopic } from "../src/panel/WatchTopic";

afterEach(cleanup);

const OK = { watchId: "w1", matches: 2, existing: false };
function setup(over: Partial<Parameters<typeof WatchTopic>[0]> = {}) {
  const create = vi.fn(async (_input: { keywords: string[]; where: "both" | "us" | "wi"; from: "typed" | "article" }) => OK);
  render(<WatchTopic keywords={["rent increases", "tenant notice"]} places={["wi", "us"]} create={create} watchesHref="watches.html" {...over} />);
  return create;
}
const open = () => fireEvent.click(screen.getByRole("button", { name: "Watch this topic" }));

describe("WatchTopic", () => {
  it("shows one full-width button of at least 44 px in the design's colours", () => {
    setup();
    const button = screen.getByRole("button", { name: "Watch this topic" });
    expect(button.className).toMatch(/min-h-11/);
    expect(button.className).toMatch(/w-full/);
    expect(button.className).toMatch(/border-\[#1F4FD8\]/);
    expect(button.className).toMatch(/text-\[#1F4FD8\]/);
  });

  it("asks first, naming the words and the places, and says the article is not saved", () => {
    const create = setup();
    open();
    expect(screen.getByText("Watch this topic?")).toBeTruthy();
    expect(
      screen.getByText("Sidebar will save these words to your account and check Wisconsin and Congress for new bills every night: rent increases, tenant notice. The article is not saved."),
    ).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("Cancel sends nothing and brings the button back", () => {
    const create = setup();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(create).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Watch this topic" })).toBeTruthy();
  });

  it("Create watch calls create once with the exact words, both places and from article", async () => {
    const create = setup();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith({ keywords: ["rent increases", "tenant notice"], where: "both", from: "article" });
    const done = await screen.findByRole("status");
    expect(done.textContent).toBe('Watching "Rent increases and tenant notice". See it in Topic watches.');
    expect(within(done).getByRole("link", { name: "Topic watches" }).getAttribute("href")).toBe("watches.html");
  });

  it("uses the single place that was searched", async () => {
    const create = setup({ places: ["us"] });
    open();
    expect(screen.getByText(/check Congress for new bills every night/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ keywords: ["rent increases", "tenant notice"], where: "us", from: "article" }));
  });

  it("says nothing was saved when it fails, and Retry tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(OK);
    setup({ create });
    open();
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    expect(await screen.findByText("Could not create the watch. Nothing was saved.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/^Watching /)).toBeTruthy();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("is not offered with no words or no place searched", () => {
    setup({ keywords: [] });
    expect(screen.queryByRole("button", { name: "Watch this topic" })).toBeNull();
    cleanup();
    setup({ places: [] });
    expect(screen.queryByRole("button", { name: "Watch this topic" })).toBeNull();
  });
});
