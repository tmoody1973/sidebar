// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationDialog } from "../src/settings/LocationDialog";
import type { Location } from "../src/settings/store";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (props: { current?: Location | null; onSave?: (l: Location) => void; onCancel?: () => void } = {}) =>
  render(<LocationDialog isOpen current={props.current ?? null} onSave={props.onSave ?? vi.fn()} onCancel={props.onCancel ?? vi.fn()} />);

async function pick(label: string, option: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(label) }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

describe("LocationDialog", () => {
  it("has the four fields, each optional, and Cancel and Save", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "Your location" })).toBeTruthy();
    for (const l of ["State", "U.S. House district", "State Senate district", "Assembly district"]) expect(screen.getByText(l)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("Save with nothing chosen keeps Wisconsin and no districts", async () => {
    const onSave = vi.fn();
    open({ onSave });
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ state: "WI", congressional: null, stateSenate: null, assembly: null });
  });

  it("saves the districts the reader picks, and sends nothing over the network", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const onSave = vi.fn();
    open({ onSave });
    await screen.findByRole("heading", { name: "Your location" });
    await pick("U.S. House district", "4");
    await pick("State Senate district", "7");
    await pick("Assembly district", "21");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({ state: "WI", congressional: 4, stateSenate: 7, assembly: 21 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("starts from the stored location, and Cancel changes nothing", async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    open({ current: { state: "WI", congressional: 2, stateSenate: null, assembly: null }, onSave, onCancel });
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("button", { name: /U.S. House district/ }).textContent).toContain("2"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("the District lists are 1 to 8, 1 to 33 and 1 to 99, plus Not set", async () => {
    open();
    await screen.findByRole("heading", { name: "Your location" });
    for (const [label, max] of [["U.S. House district", 8], ["State Senate district", 33], ["Assembly district", 99]] as const) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(label) }));
      const options = await screen.findAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual(["Not set", ...Array.from({ length: max }, (_, i) => String(i + 1))]);
      fireEvent.keyDown(options[0]!, { key: "Escape" });
      await waitFor(() => expect(screen.queryAllByRole("option")).toHaveLength(0));
    }
  });
});
