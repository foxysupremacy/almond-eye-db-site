"use client";

import type { ReactNode } from "react";
import { Button } from "react-aria-components/Button";
import { Dialog } from "react-aria-components/Dialog";
import { DialogTrigger, Popover } from "react-aria-components/Popover";

export function ParentingPopover({ label, trigger, className, children, isOpen, onOpenChange }: { label: string; trigger: ReactNode; className?: string; children: ReactNode; isOpen?: boolean; onOpenChange?: (open: boolean) => void }) {
  return <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
    <Button aria-label={label} className={className}>{trigger}</Button>
    <Popover placement="bottom start" offset={4} containerPadding={12} className="z-[410] max-h-[min(80vh,36rem)] w-[min(20rem,calc(100vw-24px))] overflow-auto rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-3 text-[var(--ink-1)] shadow-[var(--float-shadow)] outline-none">
      <Dialog aria-label={label}>{children}</Dialog>
    </Popover>
  </DialogTrigger>;
}
