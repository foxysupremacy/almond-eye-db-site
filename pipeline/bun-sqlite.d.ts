declare module "bun:sqlite" {
  export interface Statement<ReturnType = unknown> {
    all(...params: unknown[]): ReturnType[];
    get(...params: unknown[]): ReturnType | null;
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
  }

  export class Database {
    constructor(filename: string, options?: { readonly?: boolean; create?: boolean; readwrite?: boolean });
    query<ReturnType = unknown>(sql: string): Statement<ReturnType>;
    prepare<ReturnType = unknown>(sql: string): Statement<ReturnType>;
    close(): void;
  }
}
