"use client";

// Shared search bar for every entity picker (skill/veteran/character modals,
// card popover, ...). Unified `8px` (`rounded-lg`) Turf Craft input + inline clear button.

import { useEffect, useRef } from "react";
import { Button, Input, SearchField } from "react-aria-components/SearchField";
import { XIcon } from "@/app/common/ui/primitives/icons";

const DEFAULT_INPUT_CLASS =
  "min-h-11 md:min-h-8 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--ink-1)] placeholder:text-[var(--ink-3)] outline-none focus:border-[var(--sakura)] transition-colors duration-150";

export function PickerSearchBar({
  value,
  onChange,
  placeholder,
  autoFocus = false,
  inputRef,
  inputClassName,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  inputRef?: React.Ref<HTMLInputElement>;
  /** Override for pickers that need a different density (e.g. compact rows). */
  inputClassName?: string;
  /** Accessible name; falls back to the visible placeholder. */
  label?: string;
}) {
  const localInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus && typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches) {
      localInputRef.current?.focus();
    }
  }, [autoFocus, inputRef]);

  const setInputRef = (node: HTMLInputElement | null) => {
    localInputRef.current = node;
    if (typeof inputRef === "function") inputRef(node);
    else if (inputRef) inputRef.current = node;
  };

  return (
    <SearchField value={value} onChange={onChange} aria-label={label ?? placeholder} className="relative flex-1">
      <Input
        ref={setInputRef}
        placeholder={placeholder}
        className={`picker-search-input ${inputClassName ?? DEFAULT_INPUT_CLASS}`}
      />
      {value && (
        <Button
          aria-label="Clear search"
          className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-[var(--ink-3)] outline-none transition-colors hover:text-[var(--ink-1)] focus-visible:ring-2 focus-visible:ring-[var(--turf-fill)] md:h-7 md:w-7"
        >
          <XIcon className="h-3.5 w-3.5" />
        </Button>
      )}
    </SearchField>
  );
}
