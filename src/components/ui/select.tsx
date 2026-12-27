import { ChevronDownIcon } from "@heroicons/react/24/outline";

interface Props {
  name?: string;
  label: string;
  value: string;
  required?: boolean;
  options?: { key: string; label: string }[];
  onChange?: (key: string) => void;
}

export default function Select({ name, label, value, required, options = [], onChange }: Props) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        name={name}
        value={value}
        required={required}
        onChange={(event) => onChange?.(event.target.value)}
        className="h-[60px] w-full cursor-pointer appearance-none rounded-sm border border-transparent bg-[#f9f9f9] px-5 pr-12 text-[17px] text-[#333] focus:border-[var(--color-primary)] focus:bg-[var(--color-bg)] dark:bg-[#333] dark:text-[#ddd]"
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-1/2 w-5 -translate-y-1/2"
      />
    </div>
  );
}
