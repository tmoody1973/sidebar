// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WatchTopic } from "../src/panel/WatchTopic";

afterEach(cleanup);

type Input = { keywords: string[]; where: "both" | "us" | "wi"; from: "typed" | "article" };
const OK = { watchId: "w1", matches: 2, existing: false };
function setup(over: Partial<Parameters<typeof WatchTopic>[0]> = {}) {
  const create = vi.fn(async (_input: Input, _chosenBy: "device" | "cloud") => OK);
  const onClose = vi.fn();
  render(<WatchTopic keywords={["rent increases", "tenant notice"]} places={["wi", "us"]} chosenBy="device" create={create} watchesHref="watches.html" onClose={onClose} {...over} />);
  return { create, onClose };
}

describe("WatchTopic (the confirm after pressing Watch this topic)", () => {
  it("asks first, naming the words and the places, and says the article is not saved", () => {
    const { create } = setup();
    expect(screen.getByText("Watch this topic?")).toBeTruthy();
    expect(
      screen.getByText("Sidebar will save these words to your account and check Wisconsin and Congress for new bills every night: rent increases, tenant notice. The article is not saved."),
    ).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("says when the cloud model chose the words", () => {
    setup({ chosenBy: "cloud" });
    expect(
      screen.getByText("Keywords chosen by the cloud model from the story will be saved to your account and checked in Wisconsin and Congress for new bills every night: rent increases, tenant notice. The article is not saved."),
    ).toBeTruthy();
  });

  it("Cancel sends nothing and closes", () => {
    const { create, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(create).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(["device", "cloud"] as const)("Create watch calls create once with the exact words, both places, from article and chosenBy %s", async (chosenBy) => {
    const { create } = setup({ chosenBy });
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith({ keywords: ["rent increases", "tenant notice"], where: "both", from: "article" }, chosenBy);
    const done = await screen.findByRole("status");
    expect(done.textContent).toBe('Watching "Rent increases and tenant notice". See it in Topic watches.');
    expect(within(done).getByRole("link", { name: "Topic watches" }).getAttribute("href")).toBe("watches.html");
  });

  it("uses the single place that was searched", async () => {
    const { create } = setup({ places: ["us"] });
    expect(screen.getByText(/check Congress for new bills every night/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ keywords: ["rent increases", "tenant notice"], where: "us", from: "article" }, "device"));
  });

  it("says nothing was saved when it fails, and Retry tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const create = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue(OK);
    setup({ create });
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    expect(await screen.findByText("Could not create the watch. Nothing was saved.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText(/^Watching /)).toBeTruthy();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("shows the server's own words for a refused watch, with no Retry that could not help", async () => {
    const refusal = Object.assign(new Error('"Tammy Baldwin" looks like a lawmaker\'s name. Topic watches follow issues, not people.'), { code: "functions/invalid-argument" });
    setup({ create: vi.fn().mockRejectedValue(refusal) });
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    expect(await screen.findByText(refusal.message)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("shows the cap message the same way", async () => {
    const refusal = Object.assign(new Error("You have 10 topic watches. Delete one to add another."), { code: "functions/resource-exhausted" });
    setup({ create: vi.fn().mockRejectedValue(refusal) });
    fireEvent.click(screen.getByRole("button", { name: "Create watch" }));
    expect(await screen.findByText("You have 10 topic watches. Delete one to add another.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("draws nothing with no words or no place searched", () => {
    const { container } = render(<WatchTopic keywords={[]} places={["us"]} chosenBy="device" create={vi.fn()} watchesHref="w" onClose={() => {}} />);
    expect(container.textContent).toBe("");
    cleanup();
    const second = render(<WatchTopic keywords={["rent"]} places={[]} chosenBy="device" create={vi.fn()} watchesHref="w" onClose={() => {}} />);
    expect(second.container.textContent).toBe("");
  });
});
