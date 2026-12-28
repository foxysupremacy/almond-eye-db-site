// Minimal type shims for `bun:test` so `npx tsc --noEmit` stays clean without
// installing bun-types. The real runner is `bun test`; these only satisfy the
// typecheck gate (tsconfig has no "bun" in its types array).
declare module "bun:test" {
  export function describe(name: string, fn: () => void): void;
  /** `timeoutMs` overrides bun's default 5 s per-test limit; `skipIf` skips the test when the condition holds. */
  interface TestFunction {
    (name: string, fn: () => void, timeoutMs?: number): void;
    skipIf(condition: boolean): (name: string, fn: () => void, timeoutMs?: number) => void;
  }
  export const test: TestFunction;
  export const it: TestFunction;
  export function beforeEach(fn: () => void): void;
  export function afterEach(fn: () => void): void;
  export function beforeAll(fn: () => void): void;
  export function afterAll(fn: () => void): void;
  export function expect<T>(actual: T): {
    toBe(expected: unknown): void;
    toEqual(expected: unknown): void;
    toMatchObject(expected: object): void;
    toHaveLength(length: number): void;
    toBeGreaterThan(expected: number): void;
    toBeGreaterThanOrEqual(expected: number): void;
    toBeLessThan(expected: number): void;
    toBeLessThanOrEqual(expected: number): void;
    toBeCloseTo(expected: number, precision?: number): void;
    toContain(expected: unknown): void;
    toMatch(expected: RegExp | string): void;
    toBeDefined(): void;
    toBeNull(): void;
    not: {
      toThrow(): void;
      toBe(expected: unknown): void;
      toEqual(expected: unknown): void;
      toBeDefined(): void;
      toBeNull(): void;
      toContain(expected: unknown): void;
      toBeUndefined(): void;
      toHaveLength(length: number): void;
    };
    toBeUndefined(): void;
    toBeNull(): void;
    toThrow(): void;
    toBeTruthy(): void;
    toBeFalsy(): void;
    toHaveProperty(key: string): void;
  };
}
