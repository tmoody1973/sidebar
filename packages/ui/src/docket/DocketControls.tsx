import { ListBox, Label, Select, SearchField, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import { STAGE_OPTIONS, type DocketFilter, type StageKey } from "./rows";

const CONTROL = "h-11 min-h-11 rounded-lg px-3.5 text-[13px]";
const TOGGLE = `${CONTROL} border border-[#D0D5DD] bg-white font-medium text-[#344054] aria-pressed:border-[#1F4FD8] aria-pressed:bg-[#E3ECFF] aria-pressed:font-semibold aria-pressed:text-[#163BA6] data-[selected=true]:border-[#1F4FD8] data-[selected=true]:bg-[#E3ECFF] data-[selected=true]:font-semibold data-[selected=true]:text-[#163BA6]`;

const PLACES = [
  { id: "all", label: "All" },
  { id: "us", label: "Federal" },
  { id: "wi", label: "Wisconsin" },
] as const;

interface DocketControlsProps {
  filter: DocketFilter;
  onChange(next: DocketFilter): void;
}

export function DocketControls({ filter, onChange }: DocketControlsProps) {
  const stage = STAGE_OPTIONS.find((o) => o.key === filter.stage) ?? STAGE_OPTIONS[0]!;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchField value={filter.query} onChange={(query) => onChange({ ...filter, query })} className="min-w-0 flex-[1_1_240px]">
        <Label className="sr-only">Search docket</Label>
        <SearchField.Group className="h-11 min-h-11 rounded-lg border border-[#D0D5DD] bg-white shadow-none">
          <SearchField.SearchIcon />
          <SearchField.Input placeholder="Search by number or title" className="text-sm" />
          <SearchField.ClearButton className="size-11 min-h-11 min-w-11" />
        </SearchField.Group>
      </SearchField>

      <ToggleButtonGroup
        aria-label="Jurisdiction"
        selectionMode="single"
        disallowEmptySelection
        isDetached
        selectedKeys={[filter.place]}
        onSelectionChange={(keys) => {
          const [id] = [...keys];
          if (id === "all" || id === "us" || id === "wi") onChange({ ...filter, place: id });
        }}
        className="flex-wrap gap-2"
      >
        {PLACES.map((p) => (
          <ToggleButton key={p.id} id={p.id} className={TOGGLE}>
            {p.label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      <Select
        aria-label="Stage"
        value={filter.stage}
        onChange={(key) => onChange({ ...filter, stage: String(key) as StageKey | "any" })}
        className="w-auto"
      >
        <Label className="sr-only">Stage</Label>
        <Select.Trigger className={`${CONTROL} min-w-[136px] justify-between gap-2 border border-[#D0D5DD] bg-white font-medium text-[#344054] shadow-none`}>
          <Select.Value className="text-[13px]">{() => (stage.key === "any" ? "Stage: any" : `Stage: ${stage.label}`)}</Select.Value>
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            {STAGE_OPTIONS.map((o) => (
              <ListBox.Item key={o.key} id={o.key} textValue={o.label} className="min-h-11">
                {o.label}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
    </div>
  );
}
