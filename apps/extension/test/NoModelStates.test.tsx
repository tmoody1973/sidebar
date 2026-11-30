// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FootLine, noModelScreen, REQUIREMENTS_URL } from "../src/panel/NoModelStates";
import { StateCard } from "../src/panel/StateCard";

// The screen as the panel draws it: the card, then the foot line (App.tsx pins the line above its footer).
function NoModelStates(p: Parameters<typeof noModelScreen>[0]) {
  const { card, footLine } = noModelScreen(p);
  return (
    <>
      <StateCard {...card} />
      {footLine && <FootLine text={footLine} />}
    </>
  );
}

afterEach(cleanup);

const FOOT_CLOUD = "Using the cloud would send this article's text. Nothing is sent unless you choose it.";
const FOOT_UNSUPPORTED = "On-device needs Chrome 139 or later on a desktop or laptop.";
const props = { progress: 0, cloud: "offered" as const, waiting: false, nothingSent: true, onGetModel: vi.fn(), onWait: vi.fn(), onUseCloud: vi.fn() };
const buttons = () => screen.queryAllByRole("button").map((b) => b.textContent);

describe("NoModelStates: one row per state", () => {
  it("downloading", () => {
    render(<NoModelStates {...props} status="downloading" progress={0.62} />);
    expect(screen.getByRole("heading", { name: "The on-device model is downloading (62%)" })).toBeTruthy();
    expect(screen.getByText("This happens once and takes a few minutes. You can wait, or use the cloud for this article only.")).toBeTruthy();
    expect(buttons()).toEqual(["Wait for download", "Use cloud for this article"]);
    expect(screen.getByText(FOOT_CLOUD)).toBeTruthy();
    const bar = screen.getByRole("img", { name: "Download 62 percent complete" });
    expect(bar).toBeTruthy();
  });

  it("downloading at 0% drops the parentheses and keeps the bar", () => {
    render(<NoModelStates {...props} status="downloading" progress={0.001} />);
    expect(screen.getByRole("heading", { name: "The on-device model is downloading" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Download 0 percent complete" })).toBeTruthy();
  });

  it("preparing", () => {
    render(<NoModelStates {...props} status="preparing" />);
    expect(screen.getByRole("heading", { name: "Getting the model ready" })).toBeTruthy();
    expect(screen.getByText("This takes a minute or two after the download.")).toBeTruthy();
    expect(buttons()).toEqual(["Use cloud for this article"]);
    expect(screen.getByText(FOOT_CLOUD)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("downloadable", () => {
    const onGetModel = vi.fn();
    render(<NoModelStates {...props} status="downloadable" onGetModel={onGetModel} />);
    expect(screen.getByText("Sidebar reads articles with a model that runs on this computer. It downloads once (about 4 GB) and takes a few minutes.")).toBeTruthy();
    expect(buttons()).toEqual(["Get the on-device model", "Use cloud for this article"]);
    expect(screen.getByText(FOOT_CLOUD)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button")[0]!);
    expect(onGetModel).toHaveBeenCalledTimes(1);
  });

  it("unavailable", () => {
    const onUseCloud = vi.fn();
    render(<NoModelStates {...props} status="unavailable" onUseCloud={onUseCloud} />);
    expect(screen.getByRole("heading", { name: "This computer cannot run the on-device model" })).toBeTruthy();
    expect(screen.getByText("You can still use Sidebar with the cloud model. It will ask before sending any article text.")).toBeTruthy();
    expect(buttons()).toEqual(["Continue with cloud"]);
    const link = screen.getByRole("link", { name: "Learn what is needed" });
    expect(link.getAttribute("href")).toBe(REQUIREMENTS_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getByText(FOOT_UNSUPPORTED)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continue with cloud" }));
    expect(onUseCloud).toHaveBeenCalledTimes(1);
  });

  it("no-interface", () => {
    render(<NoModelStates {...props} status="no-interface" />);
    expect(screen.getByRole("heading", { name: "Sidebar needs Google Chrome" })).toBeTruthy();
    expect(screen.getByText("The on-device model is only available in Google Chrome on a desktop or laptop. You can still use Sidebar with the cloud model. It will ask before sending any article text.")).toBeTruthy();
    expect(buttons()).toEqual(["Continue with cloud"]);
    expect(screen.getByRole("link", { name: "Learn what is needed" })).toBeTruthy();
    expect(screen.getByText(FOOT_UNSUPPORTED)).toBeTruthy();
  });

  it("the foot line sits outside the card", () => {
    render(<NoModelStates {...props} status="downloadable" />);
    expect(screen.getByText(FOOT_CLOUD).closest("section")).toBeNull();
  });
});

describe("NoModelStates: no cloud button", () => {
  it.each([
    ["device-only mode", { cloud: "device-only" as const }],
    ["consentNever", { cloud: "never" as const }],
    ["settings not read", { cloud: "off" as const }],
  ])("%s hides both cloud buttons and says nothing has been sent", (_n, over) => {
    for (const status of ["downloading", "preparing", "downloadable", "unavailable", "no-interface"] as const) {
      render(<NoModelStates {...props} {...over} status={status} />);
      expect(screen.queryByText(/cloud for this article|Continue with cloud/)).toBeNull();
      expect(screen.getByText("Nothing has been sent.")).toBeTruthy();
      cleanup();
    }
  });

  // This panel sent something earlier (a bill number, search words, article text with an approval), or cannot tell.
  it.each([
    ["device-only mode", { cloud: "device-only" as const }],
    ["consentNever", { cloud: "never" as const }],
    ["settings not read", { cloud: "off" as const }],
  ])("%s, after the panel sent something: the card makes no claim", (_n, over) => {
    for (const status of ["downloading", "preparing", "downloadable", "unavailable", "no-interface"] as const) {
      render(<NoModelStates {...props} {...over} nothingSent={false} status={status} />);
      expect(screen.queryByText(/Nothing has been sent/)).toBeNull();
      expect(screen.getByRole("heading")).toBeTruthy(); // the card itself is unchanged
      cleanup();
    }
  });

  it("with the cloud offered the foot line is about the cloud either way", () => {
    render(<NoModelStates {...props} nothingSent={false} status="downloadable" />);
    expect(screen.getByText(FOOT_CLOUD)).toBeTruthy();
  });

  it("unavailable keeps Learn what is needed as the only action, in the primary position", () => {
    render(<NoModelStates {...props} cloud="device-only" status="unavailable" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    const link = screen.getByRole("link", { name: "Learn what is needed" });
    expect(link.className).toContain("button--primary");
    expect(screen.getByText(/Sidebar is set to On-device only, so it will not use the cloud\.$/)).toBeTruthy();
    expect(screen.queryByText(/ask before sending/)).toBeNull();
  });

  it("the consentNever body does not claim the mode is on-device only", () => {
    render(<NoModelStates {...props} cloud="never" status="no-interface" />);
    expect(screen.queryByText(/set to On-device only/)).toBeNull();
    expect(screen.getByRole("link", { name: "Learn what is needed" })).toBeTruthy();
  });

  it("with the cloud off, the downloading card keeps its own actions", () => {
    render(<NoModelStates {...props} cloud="off" status="downloading" progress={0.5} />);
    expect(buttons()).toEqual(["Wait for download"]);
    expect(screen.getByText("This happens once and takes a few minutes.")).toBeTruthy();
  });
});

describe("NoModelStates: waiting", () => {
  it("after Wait for download, the button is gone and the body says what happens next", () => {
    render(<NoModelStates {...props} status="downloading" progress={0.3} waiting />);
    expect(screen.getByText(/Sidebar will read this article when the download finishes\.$/)).toBeTruthy();
    expect(buttons()).toEqual(["Use cloud for this article"]);
  });

  it("Wait for download calls onWait", () => {
    const onWait = vi.fn();
    render(<NoModelStates {...props} status="downloading" progress={0.3} onWait={onWait} />);
    fireEvent.click(screen.getByRole("button", { name: "Wait for download" }));
    expect(onWait).toHaveBeenCalledTimes(1);
  });
});

describe("NoModelStates: progress is clamped", () => {
  it("above 100% shows 100", () => {
    render(<NoModelStates {...props} status="downloading" progress={1.3} />);
    expect(screen.getByRole("heading", { name: "The on-device model is downloading (100%)" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Download 100 percent complete" })).toBeTruthy();
  });

  it("NaN shows 0 and no parentheses", () => {
    render(<NoModelStates {...props} status="downloading" progress={Number.NaN} />);
    expect(screen.getByRole("heading", { name: "The on-device model is downloading" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Download 0 percent complete" })).toBeTruthy();
  });
});

describe("NoModelStates: exact bodies with no cloud button", () => {
  const UNAVAILABLE = "Sidebar reads articles on your device, so it cannot read them on this computer.";
  const NO_INTERFACE = "The on-device model is only available in Google Chrome on a desktop or laptop.";
  const ONLY = " Sidebar is set to On-device only, so it will not use the cloud.";
  // I2: a remembered "never" says why the cloud is gone and where to change it.
  const NEVER = " Cloud consent is set to Never, so Sidebar will not use the cloud. You can change this in Settings.";
  it.each([
    ["settings not read", { cloud: "off" as const }, ""],
    ["consentNever", { cloud: "never" as const }, NEVER],
    ["device-only", { cloud: "device-only" as const }, ONLY],
  ])("%s", (_n, over, tail) => {
    render(<NoModelStates {...props} {...over} status="unavailable" />);
    expect(screen.getByText(UNAVAILABLE + tail)).toBeTruthy();
    cleanup();
    render(<NoModelStates {...props} {...over} status="no-interface" />);
    expect(screen.getByText(NO_INTERFACE + tail)).toBeTruthy();
  });
});
