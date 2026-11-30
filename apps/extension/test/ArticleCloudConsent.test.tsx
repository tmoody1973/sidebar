// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { approve, finish } = vi.hoisted(() => ({ approve: vi.fn((step: string) => ({ id: `a-${step}`, step })), finish: vi.fn() }));
vi.mock("@sidebar/ai", () => ({ approveCloudStep: approve, finishCloudStep: finish }));
import { ArticleCloudConsent, CONSENT_COPY } from "../src/panel/ArticleCloudConsent";

afterEach(() => { cleanup(); approve.mockClear(); finish.mockClear(); });

const STORY = { title: "House passes budget bill", url: "https://news.example.com/a" };
const READ_SENT = "With your approval, Sidebar sent the sentences around each bill number in this article (the one before, the one that names it and the one after), plus its headline and dateline, to Google's Gemini model in the cloud.";
const RELATED_SENT = "With your approval, Sidebar sent the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud.";

describe("ArticleCloudConsent", () => {
  it("read step: exact copy, no checkbox, nothing approved on render", () => {
    render(<ArticleCloudConsent step="read" article={STORY} onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByText("Use the cloud for this article?")).toBeTruthy();
    expect(screen.getByText("The on-device model is not ready on this computer. To find the bills in this story, Sidebar would send the sentences around each bill number (the one before, the one that names it and the one after), plus the headline and dateline, to Google's Gemini model in the cloud. If a number matches an official record, those sentences are sent again, in up to six requests, with that record's official titles and the start of its summary, so the model can check it is the same bill. Your profile and notes stay here. Sidebar asks every time.")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(approve).not.toHaveBeenCalled();
  });

  it("related step: exact copy", () => {
    render(<ArticleCloudConsent step="related" article={STORY} onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByText("Use the cloud to look for related bills?")).toBeTruthy();
    expect(screen.getByText("To find this story's topic, Sidebar would send the headline and the first 6,000 characters of this article to Google's Gemini model in the cloud. A few search words, up to two policy-area names, and the ID numbers of any lawmakers it recognizes, would then go to Sidebar's server to search the official records. If that search finds bills, the headline and the first 2,500 characters are sent to the cloud model again, in up to six requests, with those bills' official titles and descriptions, so it can judge which are related. Your profile and notes stay here. Sidebar asks every time.")).toBeTruthy();
  });

  it("Send approves once with the step and the past-tense ledger text (not the card's conditional body), and passes the approval on", () => {
    const onSend = vi.fn();
    render(<ArticleCloudConsent step="related" article={STORY} onSend={onSend} onStay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send article text" }));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith("related", RELATED_SENT);
    expect(onSend).toHaveBeenCalledWith({ id: "a-related", step: "related" });
  });

  it("the read step's ledger text says what was sent, in the past tense", () => {
    render(<ArticleCloudConsent step="read" article={STORY} onSend={vi.fn()} onStay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Send article text" }));
    expect(approve).toHaveBeenCalledWith("read", READ_SENT);
    expect(CONSENT_COPY.read.body).toContain("Sidebar would send"); // the card itself is unchanged
  });

  it("I1: the read card and its ledger text describe the same send, from one shared phrase", () => {
    const shared = "the sentences around each bill number";
    const window = "(the one before, the one that names it and the one after)";
    for (const text of [CONSENT_COPY.read.body, CONSENT_COPY.read.sent]) {
      expect(text).toContain(shared);
      expect(text).toContain(window);
    }
  });

  describe("the article line", () => {
    it("names the article being approved", () => {
      render(<ArticleCloudConsent step="read" article={{ title: "House passes budget bill", url: "https://news.example.com/a" }} onSend={vi.fn()} onStay={vi.fn()} />);
      expect(screen.getByText("Article: House passes budget bill")).toBeTruthy();
    });
    it("cuts a long title to 90 characters with an ellipsis", () => {
      const title = "A".repeat(120);
      render(<ArticleCloudConsent step="read" article={{ title }} onSend={vi.fn()} onStay={vi.fn()} />);
      const line = screen.getByText(/^Article: /).textContent!;
      expect(line).toBe(`Article: ${"A".repeat(89)}…`);
      expect(line.length - "Article: ".length).toBe(90);
    });
    it("a title of exactly 90 characters is not cut", () => {
      render(<ArticleCloudConsent step="read" article={{ title: "B".repeat(90) }} onSend={vi.fn()} onStay={vi.fn()} />);
      expect(screen.getByText(`Article: ${"B".repeat(90)}`)).toBeTruthy();
    });
    it("an empty title shows the page's host", () => {
      render(<ArticleCloudConsent step="read" article={{ title: "  ", url: "https://www.jsonline.com/story/news/1" }} onSend={vi.fn()} onStay={vi.fn()} />);
      expect(screen.getByText("Article: www.jsonline.com")).toBeTruthy();
    });
  });

  it("Stay on-device calls onStay and approves nothing", () => {
    const onStay = vi.fn();
    render(<ArticleCloudConsent step="read" article={STORY} onSend={vi.fn()} onStay={onStay} />);
    fireEvent.click(screen.getByRole("button", { name: "Stay on-device" }));
    expect(onStay).toHaveBeenCalledTimes(1);
    expect(approve).not.toHaveBeenCalled();
  });

  it("a double click on Send approves and sends once, then Send is disabled and Stay does nothing", () => {
    const onSend = vi.fn();
    const onStay = vi.fn();
    render(<ArticleCloudConsent step="read" article={STORY} onSend={onSend} onStay={onStay} />);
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
    render(<ArticleCloudConsent step="read" article={STORY} onSend={onSend} onStay={onStay} />);
    const send = screen.getByRole("button", { name: "Send article text" });
    fireEvent.click(send);
    expect(error).toHaveBeenCalled();
    expect(finish).toHaveBeenCalledTimes(1); // the approval it minted is finished before the latch is released
    expect(finish).toHaveBeenCalledWith({ id: "a-read", step: "read" });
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
    render(<ArticleCloudConsent step="read" article={STORY} onSend={onSend} onStay={vi.fn()} />);
    const send = screen.getByRole("button", { name: "Send article text" });
    fireEvent.click(send);
    expect(onSend).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled(); // nothing was minted
    expect(send.hasAttribute("disabled")).toBe(false);
    fireEvent.click(send);
    expect(onSend).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("I4: takes focus when it opens, on its heading, so a keyboard or screen reader user lands in it", () => {
    render(<ArticleCloudConsent step="read" article={{ title: "A story" }} onSend={vi.fn()} onStay={vi.fn()} />);
    const heading = screen.getByRole("heading", { name: "Use the cloud for this article?" });
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute("tabindex")).toBe("-1");
  });

  it("is a labelled region", () => {
    render(<ArticleCloudConsent step="read" article={STORY} onSend={vi.fn()} onStay={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Use the cloud for this article?" })).toBeTruthy();
  });
});
