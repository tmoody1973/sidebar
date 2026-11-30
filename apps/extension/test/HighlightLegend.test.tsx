// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HighlightLegend } from "../src/panel/HighlightLegend";
import { ZERO_COUNTS } from "../src/page/types";

const BLUE = "Blue underline: a bill number or lawmaker Sidebar found in this article";
const GREEN = "Green underline: a policy idea Sidebar found on your device";
const AMBER = "Amber underline: a policy idea found in the cloud, with your permission";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const hex = (rgb: string) => "#" + (rgb.match(/\d+/g) ?? []).map((n) => Number(n).toString(16).padStart(2, "0")).join("").toUpperCase();

afterEach(cleanup);

describe("HighlightLegend", () => {
  it("all zero renders nothing", () => {
    const { container } = render(<HighlightLegend counts={ZERO_COUNTS} />);
    expect(container.innerHTML).toBe("");
  });

  it("bills or lawmakers painted: the blue line", () => {
    render(<HighlightLegend counts={{ ...ZERO_COUNTS, bill: 1 }} />);
    expect(screen.getByText(BLUE)).toBeTruthy();
    expect(screen.queryByText(GREEN)).toBeNull();
    render(<HighlightLegend counts={{ ...ZERO_COUNTS, person: 2 }} />);
    expect(screen.getAllByText(BLUE)).toHaveLength(2);
  });

  it("policy ideas found on the device: the green line, verbatim from the design", () => {
    render(<HighlightLegend counts={{ ...ZERO_COUNTS, "idea-device": 1 }} />);
    expect(screen.getByText(GREEN)).toBeTruthy();
  });

  it("policy ideas found in the cloud: the amber line", () => {
    render(<HighlightLegend counts={{ ...ZERO_COUNTS, "idea-cloud": 1 }} />);
    expect(screen.getByText(AMBER)).toBeTruthy();
  });

  it("is text only: the swatch is aria-hidden and there is no button or link", () => {
    const { container } = render(<HighlightLegend counts={{ bill: 1, person: 1, "idea-device": 1, "idea-cloud": 1 }} />);
    expect(container.querySelectorAll("[aria-hidden='true']")).toHaveLength(3);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("each line's text is at least 4.5:1 on its background", () => {
    const { container } = render(<HighlightLegend counts={{ bill: 1, person: 0, "idea-device": 1, "idea-cloud": 1 }} />);
    const lines = [...container.querySelectorAll<HTMLElement>("[data-legend]")];
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(ratio(hex(line.style.color), hex(line.style.backgroundColor))).toBeGreaterThanOrEqual(4.5);
  });
});
