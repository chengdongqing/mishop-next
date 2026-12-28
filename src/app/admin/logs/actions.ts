"use server";
import { readDiagnostics } from "@/modules/diagnostics/read";
import type { LogFilter } from "@/modules/diagnostics/contract";
export async function refreshDiagnostics(filter: Partial<LogFilter>) {
  return readDiagnostics(filter && typeof filter === "object" ? filter : {});
}
