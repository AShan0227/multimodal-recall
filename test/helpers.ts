import { rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export function testDbPath(name: string): string {
  return join(tmpdir(), `${name}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
}

export function cleanupDb(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    // Best-effort cleanup for temporary databases.
  }
}
