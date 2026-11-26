import { execFile, spawn } from "node:child_process";
import { existsSync, type Dirent } from "node:fs";
import { opendir, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, posix, relative, sep, win32 } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import type { LocalFileTarget } from "../shared/files";

const execFileAsync = promisify(execFile);
const windowsDrivePath = /^[a-z]:[/\\]/i;
const ignoredDirectories = new Set([
  ".git",
  ".next",
  ".paseo",
  "__pycache__",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
  "target",
  "vendor",
]);
const maxSearchEntries = 20_000;
const maxSearchDepth = 24;

function pathFromFileUrl(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "file:" || (parsed.hostname && parsed.hostname !== "localhost"))
    throw new Error("Only local file URLs can be revealed");
  return fileURLToPath(parsed);
}

function normalizeLocalPath(path: string): string {
  if (path.includes("\0")) throw new Error("Invalid local file path");
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return join(homedir(), path.slice(2));
  if (path.startsWith("~\\")) return join(homedir(), path.slice(2).replaceAll("\\", "/"));
  if (windowsDrivePath.test(path)) return win32.normalize(path);
  if (path.startsWith("/") && !(process.platform === "win32" && path.startsWith("//")))
    return posix.normalize(path);
  throw new Error("Expected an absolute local file path");
}

function normalizeSuffix(query: string): string {
  const normalized = query.trim().replaceAll("\\", "/");
  const parts = normalized.split("/").filter((part) => part && part !== ".");
  if (
    !parts.length ||
    parts.includes("..") ||
    normalized.startsWith("/") ||
    normalized.includes("\0") ||
    parts[0] === "~" ||
    /^[a-z][a-z\d+.-]*:/i.test(parts[0])
  ) {
    throw new Error("Expected a relative file lookup query without '..' segments");
  }
  return parts.join("/").toLowerCase();
}

async function findFileBySuffix(workspaceRoot: string, query: string): Promise<string> {
  const suffix = normalizeSuffix(query);
  const rootPath = normalizeLocalPath(workspaceRoot);
  if (!isAbsolute(rootPath)) throw new Error("Expected a workspace root on the daemon host");
  const root = await realpath(rootPath).catch(() => null);
  const queue = root ? [{ path: root, depth: 0 }] : [];
  let scannedEntries = 0;

  for (let index = 0; root && index < queue.length; index++) {
    const { path, depth } = queue[index];
    const directory = await opendir(path).catch(() => null);
    if (!directory) continue;
    const entries: Dirent[] = [];
    for await (const entry of directory) {
      if (++scannedEntries > maxSearchEntries) {
        throw new Error(`Local file lookup exceeded ${maxSearchEntries} entries: ${query}`);
      }
      // Include ordinary files and directories only. In particular, never traverse symlinks.
      if (entry.isFile() || (entry.isDirectory() && !ignoredDirectories.has(entry.name)))
        entries.push(entry);
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const candidate = join(path, entry.name);
      if (entry.isDirectory()) {
        if (depth < maxSearchDepth) queue.push({ path: candidate, depth: depth + 1 });
        continue;
      }
      const name = relative(root, candidate).split(sep).join("/").toLowerCase();
      if (name !== suffix && !name.endsWith(`/${suffix}`)) continue;
      const resolved = await realpath(candidate).catch(() => null);
      const fromRoot = resolved && relative(root, resolved);
      if (
        resolved &&
        fromRoot &&
        fromRoot !== ".." &&
        !fromRoot.startsWith(`..${sep}`) &&
        !isAbsolute(fromRoot)
      ) {
        return resolved;
      }
    }
  }
  throw new Error(`Local file not found: ${query}`);
}

export async function resolveLocalFileTarget(input: LocalFileTarget): Promise<string> {
  const urlPath = input.url === undefined ? undefined : pathFromFileUrl(input.url);
  const path = input.path ?? urlPath;
  if (path === undefined) throw new Error("Either url or path is required");

  const candidate = normalizeLocalPath(path);
  if (isAbsolute(candidate) && existsSync(candidate)) return candidate;
  if (input.ambiguousQuery === undefined) return candidate;
  if (input.workspaceRoot === undefined)
    throw new Error("A workspace root is required for local file lookup");
  return findFileBySuffix(input.workspaceRoot, input.ambiguousQuery);
}

function run(command: string, args: string[], input?: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `${command} exited with code ${code ?? "unknown"}`));
    });
    child.stdin.end(input);
  });
}

function appleScriptString(value: string) {
  return `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

export async function revealFile(input: LocalFileTarget) {
  const path = await resolveLocalFileTarget(input);
  if (process.platform === "darwin") {
    await execFileAsync("open", ["-R", path]);
  } else if (process.platform === "win32") {
    await execFileAsync("explorer.exe", [`/select,${path}`]);
  } else {
    await execFileAsync("xdg-open", [path]);
  }
  return {};
}

export async function copyFile(input: LocalFileTarget) {
  const path = await resolveLocalFileTarget(input);
  if (process.platform === "darwin") {
    await execFileAsync("osascript", [
      "-e",
      `set the clipboard to POSIX file ${appleScriptString(path)}`,
    ]);
  } else {
    await copyPathToClipboard(path);
  }
  return {};
}

async function copyPathToClipboard(path: string) {
  if (process.platform === "darwin") await run("pbcopy", [], path);
  else if (process.platform === "win32") await run("clip", [], path);
  else await run("xclip", ["-selection", "clipboard"], path);
}

export async function copyAddress(input: LocalFileTarget) {
  const path = await resolveLocalFileTarget(input);
  await copyPathToClipboard(path);
  return {};
}
