import { ChevronDown } from "lucide-react";
import { ActionMenu } from "./ActionMenu";

export type Option<T extends string> = {
  value: T;
  label: string;
  lead?: React.ReactNode;
};
/** One value among a few, drawn like every other menu here. */
export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  className = "",
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const current = options.find((option) => option.value === value);
  return (
    <ActionMenu
      className={`select ${className}`}
      label={`${label}: ${current?.label ?? "escolher"}`}
      align="start"
      disabled={disabled}
      items={options.map((option) => ({
        label: option.label,
        lead: option.lead,
        checked: option.value === value,
        onSelect: () => option.value !== value && onChange(option.value),
      }))}
    >
      {current?.lead}
      <span className="truncate">{current?.label ?? "Escolher"}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </ActionMenu>
  );
}
