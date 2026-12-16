"use client";

import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components/Modal";
import { Text } from "react-aria-components/Text";
import { useEffect, type ReactNode, type Ref } from "react";

export interface AppDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  headerAction?: ReactNode;
  header?: ReactNode;
  className?: string;
  bodyClassName?: string;
  overlayClassName?: string;
  overlayLayer?: "mobile" | "picker" | "share" | "inspection" | "inspector";
  titleClassName?: string;
  isDismissable?: boolean;
  ariaLabel?: string;
  /** `phone-full` covers the whole viewport edge to edge (phone-only surfaces). */
  size?: "sheet" | "side" | "sm" | "md" | "lg" | "full" | "phone-full";
  dialogRef?: Ref<HTMLDivElement>;
}

const sizes = {
  sheet: "max-h-[90dvh] w-full rounded-t-3xl md:max-w-xl md:rounded-xl",
  side: "max-h-[90dvh] w-full rounded-t-3xl md:h-dvh md:max-h-dvh md:rounded-none md:border-y-0 md:border-r-0",
  sm: "max-h-[90dvh] w-full max-w-md rounded-xl",
  md: "max-h-[90dvh] w-full max-w-xl rounded-xl",
  lg: "max-h-[92dvh] w-full max-w-3xl rounded-xl",
  full: "h-[88dvh] max-h-[92dvh] w-full sm:h-[90vh] sm:max-h-[860px] sm:max-w-2xl rounded-t-xl sm:rounded-xl",
  "phone-full": "h-dvh max-h-dvh w-full rounded-none",
} as const;

const modalWidths = {
  sheet: "max-w-full md:max-w-xl",
  side: "max-w-full md:ml-auto md:mr-0 md:h-dvh md:max-w-md",
  sm: "max-w-md",
  md: "max-w-xl",
  lg: "max-w-3xl",
  full: "max-w-full sm:max-w-2xl",
  "phone-full": "h-dvh max-w-full",
} as const;

const overlayLayers = {
  mobile: "z-[90]",
  picker: "z-[300]",
  share: "z-[250]",
  inspection: "z-[350]",
  inspector: "z-[400]",
} as const;

/** Controlled modal shell with focus containment, dismissal, and Turf Craft surface tokens. */
export function AppDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  footer,
  headerAction,
  header,
  className = "",
  bodyClassName = "",
  overlayClassName = "",
  overlayLayer = "picker",
  titleClassName = "",
  isDismissable = true,
  ariaLabel,
  size = "md",
  dialogRef,
}: AppDialogProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable={isDismissable}
      className={`fixed inset-0 ${overlayLayers[overlayLayer]} flex items-end justify-center bg-[#171319]/45 p-0 backdrop-blur-xs outline-none data-[entering]:animate-in data-[entering]:fade-in data-[entering]:duration-200 data-[exiting]:animate-out data-[exiting]:fade-out ${size === "phone-full" ? "" : "sm:items-center sm:p-4"} ${overlayClassName}`}
    >
      <Modal className={`mx-auto w-full ${modalWidths[size]} outline-none`}>
        <Dialog
          ref={dialogRef}
          aria-label={ariaLabel}
          className={`flex min-w-0 flex-col overflow-hidden ${size === "phone-full" ? "" : "border border-[var(--line)]"} bg-[var(--bg-panel)] text-[var(--ink-1)] shadow-[var(--float-shadow)] outline-none ${sizes[size]} ${className}`}
        >
          {header ?? (
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--divider)] px-5 py-3">
              <div className="min-w-0 flex-1">
                <Heading slot="title" className={`text-base font-semibold text-[var(--ink-1)] ${titleClassName}`}>
                  {title}
                </Heading>
                {description && (
                  <Text slot="description" className="mt-1 text-sm text-[var(--ink-2)]">
                    {description}
                  </Text>
                )}
              </div>
              {headerAction}
            </header>
          )}
          <div className={bodyClassName || "min-h-0 flex-1 overflow-y-auto overscroll-contain"}>{children}</div>
          {footer && <footer className="shrink-0 border-t border-[var(--divider)] px-5 py-3">{footer}</footer>}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}


export interface SpatialInspectorDrawerProps {
  open: boolean;
  pinned: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  /** Drawer contents (defaults to `<SpatialSkillInspector />` when mounted by `AppShellFrame`). */
  children?: ReactNode;
}

/**
 * On-Demand Right Spatial Skill Inspector Drawer (`416px`).
 * - Closed by default so the workspace occupies 100% of `max-w-[1440px]`.
 * - Symmetric `260ms cubic-bezier(0.32, 0.72, 0, 1)` slide transform (`--ease-hig`).
 * - Supports `Pin` mode (non-blocking backdrop) and `Esc` / backdrop / `✕` dismiss.
 */
export function SpatialInspectorDrawer({
  open,
  pinned,
  onClose,
  children,
}: SpatialInspectorDrawerProps) {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Yield Escape to higher-layer modals/selects (e.g. SkillEffectDetailsModal or AppSelect)
      if (document.querySelector('[data-app-select-layer], [role="dialog"]')) return;
      event.preventDefault();
      onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  return (
    <>
      {/* Non-blocking when pinned; clickable scrim when unpinned */}
      {!pinned && (
        <div
          aria-hidden="true"
          data-testid="spatial-drawer-backdrop"
          data-open={open ? "true" : "false"}
          onClick={open ? onClose : undefined}
          className={`fixed inset-x-0 bottom-0 top-14 z-50 hidden bg-[#171319]/25 transition-opacity duration-[260ms] [transition-timing-function:var(--ease-hig)] xl:block ${
            open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
      )}

      <aside
        id="spatial-inspector-drawer"
        aria-label="Spatial skill inspector drawer"
        aria-hidden={!open}
        data-open={open ? "true" : "false"}
        data-pinned={pinned ? "true" : "false"}
        className={`fixed bottom-0 right-0 top-14 z-[60] hidden w-[416px] max-w-[100vw] flex-col border-l border-[var(--line)] bg-[var(--bg-panel)] shadow-[var(--float-shadow)] transition-transform duration-[260ms] [transition-timing-function:var(--ease-hig)] xl:flex ${
          open ? "translate-x-0" : "translate-x-[102%] pointer-events-none"
        }`}
      >
        {children}
      </aside>
    </>
  );
}
