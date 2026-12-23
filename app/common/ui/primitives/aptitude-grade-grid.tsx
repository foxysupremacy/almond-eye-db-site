import React from "react";

export interface AptitudeGradeItem {
  readonly label: string;
  readonly shortLabel?: string;
  readonly grade: string;
}

export interface AptitudeGradeGridProps {
  /** Canonical 10-slot Character aptitude array: [Turf, Dirt, Short, Mile, Medium, Long, Front, Pace, Late, End]. */
  aptitude?: readonly string[];
  /** Custom aptitude subset when rendering partial groups (e.g., Parenting rows). */
  items?: readonly AptitudeGradeItem[];
  mode?: "compact" | "expanded";
  columns?: 2 | 4 | 5 | 6;
  className?: string;
}

const CANONICAL_APTITUDES: readonly { label: string; shortLabel: string; group: "surface" | "distance" | "strategy" }[] = [
  { label: "Turf", shortLabel: "Turf", group: "surface" },
  { label: "Dirt", shortLabel: "Dirt", group: "surface" },
  { label: "Sprint", shortLabel: "Sht", group: "distance" },
  { label: "Mile", shortLabel: "Mil", group: "distance" },
  { label: "Medium", shortLabel: "Med", group: "distance" },
  { label: "Long", shortLabel: "Lng", group: "distance" },
  { label: "Front", shortLabel: "Frt", group: "strategy" },
  { label: "Pace", shortLabel: "Pac", group: "strategy" },
  { label: "Late", shortLabel: "Lat", group: "strategy" },
  { label: "End", shortLabel: "End", group: "strategy" },
];

export interface AptitudeGradeStyle {
  readonly bgVar: string;
  readonly textClass: string;
}

/** Maps an Uma Musume aptitude letter (`S`–`G`) to Turf Craft CSS variable + accessible text class. */
export function getAptitudeGradeStyle(grade: string): AptitudeGradeStyle {
  switch (grade.trim().toUpperCase()) {
    case "S":
      return { bgVar: "var(--gS)", textClass: "text-white" };
    case "A":
      return { bgVar: "var(--gA)", textClass: "text-white" };
    case "B":
      return { bgVar: "var(--gB)", textClass: "text-white" };
    case "C":
      return { bgVar: "var(--gC)", textClass: "text-[#2E1F08]" };
    case "D":
      return { bgVar: "var(--gD)", textClass: "text-white" };
    case "E":
      return { bgVar: "var(--gE)", textClass: "text-white" };
    case "F":
      return { bgVar: "var(--gF)", textClass: "text-white" };
    case "G":
      return { bgVar: "var(--gG)", textClass: "text-[#2A2029] dark:text-[#F5EFE7]" };
    default:
      return { bgVar: "var(--bg-subtle)", textClass: "text-[var(--ink-3)]" };
  }
}

export function AptitudeGradeTile({
  label,
  shortLabel,
  grade,
  compact = false,
  className = "",
}: {
  label: string;
  shortLabel?: string;
  grade: string;
  compact?: boolean;
  className?: string;
}) {
  const normalized = grade ? grade.trim().toUpperCase() : "-";
  const style = getAptitudeGradeStyle(normalized);
  const displayLabel = compact && shortLabel ? shortLabel : label;

  return (
    <div
      title={`${label}: ${normalized}`}
      style={{ backgroundColor: style.bgVar }}
      className={`flex flex-col items-center justify-center rounded-md px-1 text-center select-none ${
        compact ? "py-1 gap-0.5" : "py-1.5 gap-0.5"
      } ${style.textClass} ${className}`}
    >
      <span className={`font-bold leading-none tabular-nums ${compact ? "text-xs" : "text-[13px]"}`}>
        {normalized}
      </span>
      <span className="truncate max-w-full text-[10px] font-medium leading-none opacity-92">
        {displayLabel}
      </span>
    </div>
  );
}

const COLUMN_CLASSES: Record<2 | 4 | 5 | 6, string> = {
  2: "grid-cols-2",
  4: "grid-cols-4",
  5: "grid-cols-5",
  6: "grid-cols-6",
};

/**
 * Shared Pakadb-harmonized S–G aptitude grade tile display (`rounded-md` / 6px tiles).
 * Supports both compact card view (6-col Surface+Distance + 4-col Strategy) and expanded labeled groups.
 */
export function AptitudeGradeGrid({
  aptitude,
  items,
  mode = "compact",
  columns,
  className = "",
}: AptitudeGradeGridProps) {
  if (items && items.length > 0) {
    const colClass = COLUMN_CLASSES[columns ?? (items.length <= 2 ? 2 : items.length === 4 ? 4 : items.length === 5 ? 5 : 6)];
    return (
      <div className={`grid gap-1.5 ${colClass} ${className}`}>
        {items.map((item) => (
          <AptitudeGradeTile
            key={item.label}
            label={item.label}
            shortLabel={item.shortLabel}
            grade={item.grade}
            compact={mode === "compact"}
          />
        ))}
      </div>
    );
  }

  const values = aptitude ?? [];
  const mapped = CANONICAL_APTITUDES.map((meta, idx) => ({
    ...meta,
    grade: values[idx] || "-",
  }));

  if (mode === "expanded") {
    const groups = [
      { title: "Surface", entries: mapped.slice(0, 2), cols: "grid-cols-2 sm:grid-cols-4" },
      { title: "Distance", entries: mapped.slice(2, 6), cols: "grid-cols-4" },
      { title: "Strategy", entries: mapped.slice(6, 10), cols: "grid-cols-4" },
    ] as const;

    return (
      <div className={`space-y-2.5 ${className}`}>
        {groups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="text-[11px] font-medium text-[var(--ink-3)]">{group.title}</p>
            <div className={`grid gap-1.5 ${group.cols}`}>
              {group.entries.map((entry) => (
                <AptitudeGradeTile
                  key={entry.label}
                  label={entry.label}
                  grade={entry.grade}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Compact mode: Row 1 = Surface + Distance (6 cols), Row 2 = Strategy (4 cols)
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="grid grid-cols-6 gap-1.5">
        {mapped.slice(0, 6).map((entry) => (
          <AptitudeGradeTile
            key={entry.label}
            label={entry.label}
            shortLabel={entry.shortLabel}
            grade={entry.grade}
            compact
          />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {mapped.slice(6, 10).map((entry) => (
          <AptitudeGradeTile
            key={entry.label}
            label={entry.label}
            shortLabel={entry.shortLabel}
            grade={entry.grade}
            compact
          />
        ))}
      </div>
    </div>
  );
}
