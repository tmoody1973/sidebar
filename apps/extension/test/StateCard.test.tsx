// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StateCard } from "../src/panel/StateCard";

afterEach(cleanup);

describe("StateCard", () => {
  it("renders title, body and a primary button that calls onPress", () => {
    const onPress = vi.fn();
    render(<StateCard title="You are offline" body="Body text." primary={{ label: "Show what was found", onPress }} />);
    expect(screen.getByRole("heading", { name: "You are offline" })).toBeTruthy();
    expect(screen.getByText("Body text.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show what was found" }));
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders a secondary link that opens in a new tab, and a progress bar when asked", () => {
    render(
      <StateCard
        title="t" body="b" progress={62}
        primary={{ label: "Retry", onPress: () => {} }}
        secondary={{ label: "Open Congress.gov", href: "https://www.congress.gov/bill/119th-congress/house-bill/5408" }}
      />,
    );
    const link = screen.getByRole("link", { name: "Open Congress.gov" });
    expect(link.getAttribute("href")).toBe("https://www.congress.gov/bill/119th-congress/house-bill/5408");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(screen.getByRole("img", { name: "Download 62 percent complete" })).toBeTruthy();
  });

  it("leaves the primary colours to HeroUI, so hover and pressed states work (button and link)", () => {
    render(<StateCard title="t" body="b" primary={{ label: "Retry", onPress: () => {} }} />);
    const button = screen.getByRole("button", { name: "Retry" });
    expect(button.className).toContain("button--primary");
    expect(button.className).not.toMatch(/bg-\[#|text-white/);
    cleanup();
    render(<StateCard title="t" body="b" primary={{ label: "Open", href: "https://example.org/" }} />);
    const link = screen.getByRole("link", { name: "Open" });
    expect(link.className).toContain("button--primary");
    expect(link.className).not.toMatch(/bg-\[#|text-white/);
  });
});
