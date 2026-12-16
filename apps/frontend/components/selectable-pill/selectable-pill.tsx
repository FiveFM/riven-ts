import { useFormContext, useWatch } from "react-hook-form";

import { Checkbox } from "#components/_ui/checkbox.tsx";
import { Label } from "#components/_ui/label.tsx";
import { toggleVariants } from "#components/_ui/toggle.tsx";

export interface SelectablePillProps {
  label: string;
  value: string | number;
  name: string;
  onChange?: (checked: boolean) => void;
}

/**
 * Pill-shaped checkbox toggle bound to a react-hook-form field, used for multi-
 * select filters.
 */
export function SelectablePill({
  value,
  label,
  name,
  onChange,
}: SelectablePillProps) {
  const { setValue } = useFormContext();
  const isChecked = useWatch<Record<string, boolean>>({
    name: `${name}.${value.toString()}`,
  });

  return (
    <Label
      data-state={isChecked ? "on" : "off"}
      className={toggleVariants({
        size: "sm",
        variant: "outline",
        className:
          "h-7 px-2 text-xs has-focus-visible:ring-2 has-focus-visible:ring-ring",
      })}
    >
      <div className="sr-only">
        <Checkbox
          checked={isChecked}
          value={value}
          onCheckedChange={(checked) => {
            if (checked === "indeterminate") {
              return;
            }

            setValue(`${name}.${value.toString()}`, checked, {
              shouldDirty: true,
            });

            onChange?.(checked);
          }}
        />
      </div>
      {label}
    </Label>
  );
}
