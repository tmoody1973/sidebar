// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const approve = vi.hoisted(() => vi.fn((step: string) => ({ id: `a-${step}`, step })));
vi.mock("@sidebar/ai", () => ({ approveCloudStep: approve }));
import { ArticleCloudConsent, CONSENT_COPY } from "../src/panel/ArticleCloudConsent";

afterEach(() => { cleanup(); approve.mockClear(); });

describe("ArticleCloudConsent", () => {
  it("read step: exact copy, no checkbox, nothing approved on render", () => {
    render(<ArticleCloudConsent step="read" onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByText("Use the cloud for this article?")).toBeTruthy();
    expect(screen.getByText("The on-device model is not ready on this computer. To find the bills in this story, Sidebar would send the sentences that mention a bill number, plus the headline and dateline, to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(approve).not.toHaveBeenCalled();
  });

  it("related step: exact copy", () => {
    render(<ArticleCloudConsent step="related" onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByText("Use the cloud to look for related bills?")).toBeTruthy();
    expect(screen.getByText("To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud. Your profile and notes stay here. Sidebar asks every time.")).toBeTruthy();
  });

  it("Send approves once with the step and the exact body shown, and passes the approval on", () => {
    const onSend = vi.fn();
    render(<ArticleCloudConsent step="related" onSend={onSend} onStay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send article text" }));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith("related", CONSENT_COPY.related.body);
    expect(onSend).toHaveBeenCalledWith({ id: "a-related", step: "related" });
  });

  it("Stay on-device calls onStay and approves nothing", () => {
    const onStay = vi.fn();
    render(<ArticleCloudConsent step="read" onSend={vi.fn()} onStay={onStay} />);
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(approve).not.toHaveBeenCalled();
  });

  it("a double click on Send approves and sends once, then Send is disabled and Stay does nothing", () => {
    const onSend = vi.fn();
    const onStay = vi.fn();
    render(<ArticleCloudConsent step="read" onSend={onSend} onStay={onStay} />);
    const send = screen.getByRole("button", { name: "Send article text" });
    fireEvent.click(send);
    fireEvent.click(send);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(send.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(onStay).not.toHaveBeenCalled();
  });

  it("a Send whose onSend throws releases the latch: the card stays usable and the error is logged", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const onSend = vi.fn(() => {
      throw new Error("boom");
    });
    const onStay = vi.fn();
    render(<ArticleCloudConsent step="read" onSend={onSend} onStay={onStay} />);
    const send = screen.getByRole("button", { name: "Send article text" });
    fireEvent.click(send);
    expect(error).toHaveBeenCalled();
    expect(send.hasAttribute("disabled")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(onStay).toHaveBeenCalledTimes(1);
    fireEvent.click(send);
    expect(approve).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it("a Send whose approval cannot be minted releases the latch", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    approve.mockImplementationOnce(() => {
      throw new Error("no crypto");
    });
    const onSend = vi.fn();
    render(<ArticleCloudConsent step="read" onSend={onSend} onStay={vi.fn()} />);
    const send = screen.getByRole("button", { name: "Send article text" });
    fireEvent.click(send);
    expect(onSend).not.toHaveBeenCalled();
    expect(send.hasAttribute("disabled")).toBe(false);
    fireEvent.click(send);
    expect(onSend).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("is a labelled region", () => {
    render(<ArticleCloudConsent step="read" onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Use the cloud for this article?" })).toBeTruthy();
  });
});
