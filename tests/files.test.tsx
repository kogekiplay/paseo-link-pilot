import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { resolveLocalFileTarget } from "../server/files";
import {
  copyLocalFile,
  copyLocalFileAddress,
  localFileTargetSchema,
  revealLocalFile,
} from "../shared/files";

function workspace(t: TestContext): string {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "link-pilot-files-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
}

function addFile(root: string, path: string): string {
  const absolutePath = join(root, path);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, "");
  return absolutePath;
}

test("all file RPCs accept both the legacy URL and the enriched path target", () => {
  const legacy = { url: "file:///tmp/report%20file.txt#L10-L20" };
  const enriched = {
    path: "/workspace/settings.tsx",
    workspaceRoot: "/workspace",
    ambiguousQuery: "settings.tsx",
  };
  for (const [rpc, name] of [
    [revealLocalFile, "reveal-local-file"],
    [copyLocalFile, "copy-local-file"],
    [copyLocalFileAddress, "copy-local-file-address"],
  ] as const) {
    assert.equal(rpc.name, `link-pilot.${name}`);
    assert.deepEqual(rpc.input.parse(legacy), legacy);
    assert.deepEqual(rpc.input.parse(enriched), enriched);
    assert.deepEqual(rpc.output.parse({}), {});
  }
});

test("the schema rejects missing targets, empty fields and malformed URLs", () => {
  for (const invalid of [
    {},
    { workspaceRoot: "/workspace", ambiguousQuery: "file.txt" },
    { path: "" },
    { url: "" },
    { url: "client/web.ts" },
    { path: "/workspace/file.txt", workspaceRoot: "" },
    { path: "/workspace/file.txt", ambiguousQuery: "" },
  ]) {
    assert.equal(localFileTargetSchema.safeParse(invalid).success, false);
  }
});

test("legacy file URLs decode spaces and Unicode and ignore line fragments", async (t) => {
  const path = addFile(workspace(t), "中文 文件.ts");
  const url = pathToFileURL(path);
  url.hash = "#L10-L20";
  assert.equal(await resolveLocalFileTarget({ url: url.href }), path);
  assert.equal(
    await resolveLocalFileTarget({ url: url.href.replace("file:///", "file://localhost/") }),
    path,
  );
});

test("an existing workspace target takes priority over the URL and suffix lookup", async (t) => {
  const root = workspace(t);
  const path = addFile(root, "client/web.ts");
  const other = addFile(root, "web.ts");
  assert.equal(
    await resolveLocalFileTarget({
      url: pathToFileURL(other).href,
      path,
      workspaceRoot: root,
      ambiguousQuery: "web.ts",
    }),
    path,
  );
  assert.equal(await resolveLocalFileTarget({ path: dirname(path) }), dirname(path));
});

test("home paths expand with either separator", async () => {
  assert.equal(await resolveLocalFileTarget({ path: "~" }), homedir());
  const expected = join(homedir(), "folder", "中文 文件.ts");
  assert.equal(await resolveLocalFileTarget({ path: "~/folder/中文 文件.ts" }), expected);
  assert.equal(await resolveLocalFileTarget({ path: "~\\folder\\中文 文件.ts" }), expected);
});

test("missing explicit targets retain the normalized path for the platform action", async (t) => {
  const root = workspace(t);
  const path = join(root, "missing.ts");
  assert.equal(await resolveLocalFileTarget({ path: `${root}/client/../missing.ts` }), path);
  assert.equal(await resolveLocalFileTarget({ url: pathToFileURL(path).href }), path);
  assert.equal(
    await resolveLocalFileTarget({ path: "C:/source/client/../missing.ts" }),
    "C:\\source\\missing.ts",
  );
});

test("suffix lookup picks the shallowest match and sorts ties deterministically", async (t) => {
  const root = workspace(t);
  addFile(root, "a/deep/client/settings.tsx");
  addFile(root, "z/client/settings.tsx");
  const expected = addFile(root, "b/client/settings.tsx");
  addFile(root, "a/unrelated/myclient/settings.tsx");
  const path = join(root, "settings.tsx");
  assert.equal(
    await resolveLocalFileTarget({ path, workspaceRoot: root, ambiguousQuery: "settings.tsx" }),
    expected,
  );
  assert.equal(
    await resolveLocalFileTarget({
      path,
      workspaceRoot: root,
      ambiguousQuery: ".\\CLIENT\\Settings.tsx",
    }),
    expected,
  );
});

test("suffix lookup matches full path segments, not partial names", async (t) => {
  const root = workspace(t);
  addFile(root, "myclient/settings.tsx");
  const expected = addFile(root, "src/client/settings.tsx");
  assert.equal(
    await resolveLocalFileTarget({
      path: join(root, "client/settings.tsx"),
      workspaceRoot: root,
      ambiguousQuery: "client/settings.tsx",
    }),
    expected,
  );
});

test("suffix lookup skips generated directories and limits traversal depth", async (t) => {
  const root = workspace(t);
  for (const ignored of [".git", "node_modules", ".paseo", "dist", "build", ".next"]) {
    addFile(root, `${ignored}/settings.tsx`);
  }
  const deep = Array.from({ length: 25 }, () => "nested").join("/");
  addFile(root, `${deep}/settings.tsx`);
  await assert.rejects(
    resolveLocalFileTarget({
      path: join(root, "settings.tsx"),
      workspaceRoot: root,
      ambiguousQuery: "settings.tsx",
    }),
    /Local file not found: settings\.tsx/,
  );
});

test("suffix lookup stays within the workspace and skips symlinked directories", async (t) => {
  const root = workspace(t);
  const outside = workspace(t);
  addFile(outside, "settings.tsx");
  symlinkSync(outside, join(root, "linked"), "junction");
  await assert.rejects(
    resolveLocalFileTarget({
      path: join(root, "settings.tsx"),
      workspaceRoot: root,
      ambiguousQuery: "settings.tsx",
    }),
    /Local file not found: settings\.tsx/,
  );
});

test("missing and unsafe lookup queries produce clear errors", async (t) => {
  const root = workspace(t);
  const path = join(root, "missing.ts");
  await assert.rejects(
    resolveLocalFileTarget({ path, workspaceRoot: root, ambiguousQuery: "missing.ts" }),
    /Local file not found: missing\.ts/,
  );
  for (const query of [
    "../missing.ts",
    "client\\..\\missing.ts",
    "/missing.ts",
    "C:\\missing.ts",
  ]) {
    await assert.rejects(
      resolveLocalFileTarget({ path, workspaceRoot: root, ambiguousQuery: query }),
      /Expected a relative file lookup query/,
    );
  }
  await assert.rejects(
    resolveLocalFileTarget({ path, ambiguousQuery: "missing.ts" }),
    /A workspace root is required/,
  );
});

test("the resolver rejects non-local URLs and paths even when a second target is valid", async (t) => {
  const path = addFile(workspace(t), "valid.ts");
  const localUrl = pathToFileURL(path).href;
  for (const url of ["https://example.com/file.ts", "file://otherhost/file.ts"]) {
    await assert.rejects(resolveLocalFileTarget({ url }), /Only local file URLs/);
    await assert.rejects(resolveLocalFileTarget({ url, path }), /Only local file URLs/);
  }
  for (const path of ["http://example.com/file.ts", "javascript:void(0)", "client/web.ts"]) {
    await assert.rejects(
      resolveLocalFileTarget({ path, url: localUrl }),
      /Expected an absolute local file path/,
    );
  }
  await assert.rejects(resolveLocalFileTarget({}), /Either url or path is required/);
});
