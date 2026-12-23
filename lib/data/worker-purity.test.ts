import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FORBIDDEN = [
  /lib[\\/]data[\\/]registry/,
  /lib[\\/]data[\\/]shard-loader/,
  /lib[\\/]api[\\/]/,
  /\.json$/,
];

function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? path.join(ROOT, spec.slice(2))
    : spec.startsWith(".")
      ? path.resolve(path.dirname(from), spec)
      : null;
  if (!base) return null;
  for (const ext of ["", ".ts", ".tsx", "/index.ts"]) {
    if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
  }
  return null;
}

function walkRuntimeImports(entryRelative: string): Set<string> {
  const seen = new Set<string>();
  const stack = [path.join(ROOT, entryRelative)];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^"']*["']([^"']+)["']/gm)) {
      const target = resolveImport(file, m[1]);
      if (!target) {
        if (/\.json$/.test(m[1])) {
          throw new Error(`${path.relative(ROOT, file)} imports JSON: ${m[1]}`);
        }
        continue;
      }
      const from = path.relative(ROOT, file);
      const to = path.relative(ROOT, target);
      for (const bad of FORBIDDEN) {
        expect({ from, to, bad: bad.test(target) }).toEqual({ from, to, bad: false });
      }
      stack.push(target);
    }
  }
  return seen;
}

test("all 3 refactored Web Workers never reach registry.ts, shard-loader.ts, api/, or JSON", () => {
  const workers = [
    "features/deck/workers/parent-auto-pick.worker.ts",
    "features/parenting/workers/slot-recommendations.worker.ts",
    "features/veterans/pickers/veteran-picker-evaluation.worker.ts",
  ];
  for (const worker of workers) {
    const reached = walkRuntimeImports(worker);
    expect(reached.size).toBeGreaterThan(2);
  }
});
