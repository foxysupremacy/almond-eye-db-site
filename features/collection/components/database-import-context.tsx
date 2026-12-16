"use client";

import { createContext, useContext } from "react";

export interface DatabaseImportContextValue {
  openImport: () => void;
}

export const DatabaseImportContext = createContext<DatabaseImportContextValue | null>(null);

export function useDatabaseImport(): DatabaseImportContextValue | null {
  return useContext(DatabaseImportContext);
}
