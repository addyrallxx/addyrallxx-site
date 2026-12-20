/**
 * Dev-only Next.js App Router GET handler listing recently edited files.
 * Copy to app/api/swarm/route.ts; polled every 2 s by SwarmOverlay.
 */
import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);
const RECENT_WINDOW_MS = 120_000;

/** Parses one `git status --porcelain` line into a normalized relative path. */
function parseLine(line: string): string | null {
  if (line.length < 4) return null;
  let raw = line.slice(3).trim();
  const arrow = raw.indexOf(" -> ");
  if (arrow !== -1) raw = raw.slice(arrow + 4).trim();
  if (raw.startsWith("\"") && raw.endsWith("\"")) raw = raw.slice(1, -1);
  const rel = raw.replaceAll("\\", "/");
  if (!rel || rel.startsWith("..") || /^(\.next|node_modules)(\/|$)/.test(rel)) return null;
  return rel;
}

/** Returns files reported by git status modified in the last 120 s. */
export async function GET() {
  if (process.env.NODE_ENV !== "development") return new NextResponse(null, { status: 404 });
  const now = Date.now();
  const root = process.cwd();
  let stdout = "";
  try {
    ({ stdout } = await execFileAsync("git", ["status", "--porcelain"], { cwd: root, maxBuffer: 1024 * 1024 }));
  } catch {
    return NextResponse.json({ now, edits: [] });
  }
  const files = stdout.split(/\r?\n/).map(parseLine).filter((f): f is string => f !== null);
  const edits: { file: string; mtimeMs: number }[] = [];
  await Promise.all(
    files.map(async (file) => {
      try {
        const info = await stat(path.resolve(root, file));
        if (now - info.mtimeMs <= RECENT_WINDOW_MS) edits.push({ file, mtimeMs: info.mtimeMs });
      } catch {
        // Deleted or unreadable path; skip it.
      }
    }),
  );
  edits.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return NextResponse.json({ now, edits });
}
