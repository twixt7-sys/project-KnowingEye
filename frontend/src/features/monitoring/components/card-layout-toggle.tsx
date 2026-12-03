import { CARD_LAYOUTS, type CardLayout, isCardLayout } from "@/features/monitoring/lib/card-layout";
import { ToggleGroup, ToggleGroupItem } from "@/shared/components/ui/toggle-group";

type CardLayoutToggleProps = {
  value: CardLayout;
  onChange: (layout: CardLayout) => void;
};

/** Small / medium / large switch for the candidate tiles. */
export function CardLayoutToggle({ value, onChange }: CardLayoutToggleProps) {
  return (
    <ToggleGroup
      type="single"
      size="sm"
      aria-label="Card size"
      className="shrink-0 gap-0.5 rounded-full border border-border bg-muted/40 p-1 shadow-sm"
      value={value}
      // Radix reports "" when the active item is clicked again; keep the current size.
      onValueChange={(next) => isCardLayout(next) && onChange(next)}
    >
      {CARD_LAYOUTS.map(({ value: option, label, icon: Icon }) => (
        // ToggleGroupItem doesn't forward refs, so a Radix tooltip can't anchor to it.
        <ToggleGroupItem
          key={option}
          value={option}
          aria-label={label}
          title={label}
          className="h-7 min-w-9 rounded-full border-0 px-2 text-muted-foreground first:rounded-full last:rounded-full hover:bg-background/70 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
        >
          <Icon className="h-4 w-4" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
