import { z } from "zod";
import { localFileTargetSchema, type LocalFileTarget } from "../shared/files";

const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === "function");
const nonempty = z.string().min(1);
const serverId = nonempty.brand<"ServerId">();
const workspaceKey = nonempty.brand<"WorkspaceKey">();
const paneId = nonempty.brand<"PaneId">();
const agentId = nonempty.brand<"AgentId">();

const externalIntentSchema = z.object({
  kind: z.literal("external"),
  url: nonempty,
  serverId,
  workspaceKey,
  paneId,
  agentId,
});
const fileIntentSchema = z.object({
  kind: z.literal("file"),
  target: localFileTargetSchema,
  serverId,
  workspaceKey,
  paneId,
  agentId,
});
const intentSchema = z.discriminatedUnion("kind", [externalIntentSchema, fileIntentSchema]);
export type ChatLinkIntent = z.infer<typeof intentSchema>;
export type ChatBrowserIntent = Extract<ChatLinkIntent, { kind: "external" }>;

export type ChatLinkSourceType = "inline-code" | "text" | "markdown";
export interface ChatLink {
  href: string;
  text: string;
  sourceType?: ChatLinkSourceType;
  unwrap: boolean;
  paneId: string;
  agentId: string;
}
export interface BrowserHost {
  modifierKey: "meta" | "ctrl";
  prepare(link: ChatLink, pathname: string): ChatLinkIntent | null;
  open(intent: ChatBrowserIntent): void;
}
export class BrowserOpenError extends Error {
  constructor(
    readonly browserId: string | null,
    options: ErrorOptions,
  ) {
    super("Workspace browser opening was not confirmed", options);
  }
}

const store = z.preprocess(
  (value) => {
    if ((typeof value === "object" && value !== null) || typeof value === "function") {
      return { getState: Reflect.get(value, "getState"), persist: Reflect.get(value, "persist") };
    }
    return value;
  },
  z.object({ getState: callable, persist: z.unknown().optional() }),
);
const sessionState = z.object({ sessions: z.record(z.string(), z.unknown()) });
const session = z.object({ workspaces: z.map(z.string(), z.unknown()) });
const workspace = z.object({ id: nonempty, workspaceDirectory: nonempty });
const route = z.object({ serverId, workspaceId: nonempty });
const layoutState = z.object({ layoutByWorkspace: z.record(z.string(), z.unknown()) });
const layout = z.object({ root: z.unknown() });
const target = z.union([
  z.object({ kind: z.literal("agent"), agentId }),
  z.object({ kind: z.literal("browser"), browserId: nonempty }),
  z.object({ kind: z.string() }),
]);
const pane = z.object({
  id: paneId,
  hidden: z.boolean().optional(),
  focusedTabId: nonempty.nullable(),
  tabs: z.array(z.object({ tabId: nonempty, target })),
});
const browser = z.object({ browserId: nonempty, url: nonempty });
const fileTarget = z.object({ raw: nonempty, path: nonempty });
const external = z.object({
  kind: z.literal("resolved"),
  value: z.object({ kind: z.literal("external"), url: nonempty }),
});
const file = z.object({
  kind: z.literal("resolved"),
  value: z.object({
    kind: z.literal("file"),
    target: fileTarget,
  }),
});
const needsLookup = z.object({
  kind: z.literal("needsLookup"),
  ambiguousQuery: nonempty,
  token: nonempty,
  target: fileTarget,
});

function fileUrlFromPath(path: string): string | undefined {
  if (!path.startsWith("/") || path.startsWith("//")) return undefined;
  const encoded = path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `file://${encoded}`;
}

function buildLocalFileTarget(
  path: string,
  workspaceRoot: string,
  ambiguousQuery?: string,
): LocalFileTarget {
  const url = fileUrlFromPath(path);
  return localFileTargetSchema.parse({
    path,
    ...(url ? { url } : {}),
    workspaceRoot,
    ...(ambiguousQuery ? { ambiguousQuery } : {}),
  });
}

function classificationSource(link: ChatLink) {
  if (link.sourceType === "inline-code") {
    return { href: link.href, text: link.text, sourceType: "inline-code" as const };
  }
  if (link.sourceType === "text" || link.unwrap) {
    return { href: link.href, text: link.text, markup: "linkify" as const };
  }
  return { href: link.href, text: link.text };
}

export const signatures = {
  browser: ["createWorkspaceBrowser", "getBrowserRecord", "useBrowserStore"],
  navigation: ["navigateToWorkspace", "useActiveWorkspaceSelection", "getLastWorkspaceSelection"],
  identity: ["normalizeWorkspaceOpaqueId", "resolveWorkspaceMapKeyByIdentity"],
  route: [
    "parseHostWorkspaceRouteFromPathname",
    "decodeWorkspaceIdFromPathSegment",
    "buildHostWorkspaceRoute",
  ],
  keys: ["buildWorkspaceTabPersistenceKey"],
  layout: ["useWorkspaceLayoutStore", "findPaneById", "collectAllTabs"],
  sessions: ["useSessionStore", "normalizeWorkspaceDescriptor"],
  files: ["classifyForResolution", "getAssistantFileLinkToken"],
  platform: ["getIsElectron", "getIsElectronMac"],
} satisfies Record<string, string[]>;
export type ModuleIds = Record<keyof typeof signatures, number>;
const idsSchema = z.object(
  Object.fromEntries(Object.keys(signatures).map((key) => [key, z.number().int().nonnegative()])),
);

export function resolveModuleIds(source: string): ModuleIds {
  const chunks = source.split(/(?=__d\(function\()/);
  const entries = Object.entries(signatures).map(([name, names]) => {
    const matches = chunks.flatMap((chunk) => {
      if (
        !chunk.startsWith("__d(function(") ||
        !names.every((entry) =>
          new RegExp(`(?:Object\\.defineProperty\\([^,]+,["']${entry}["']|\\.${entry}\\s*=)`).test(
            chunk,
          ),
        )
      )
        return [];
      const match = chunk.match(/\},(\d+),\[[\d,]*\]\);/);
      return match ? [Number(match[1])] : [];
    });
    if (matches.length !== 1) throw new Error(`Ambiguous Paseo exports: ${name}`);
    return [name, matches[0]];
  });
  return idsSchema.parse(Object.fromEntries(entries)) as ModuleIds;
}

export function createHost(requireModule: (id: number) => unknown, ids: ModuleIds): BrowserHost {
  const browsers = z
    .object({ createWorkspaceBrowser: callable, getBrowserRecord: callable })
    .parse(requireModule(ids.browser));
  const navigation = z
    .object({ navigateToWorkspace: callable })
    .parse(requireModule(ids.navigation));
  const identity = z
    .object({ resolveWorkspaceMapKeyByIdentity: callable })
    .parse(requireModule(ids.identity));
  const routes = z
    .object({ parseHostWorkspaceRouteFromPathname: callable })
    .parse(requireModule(ids.route));
  const keys = z
    .object({ buildWorkspaceTabPersistenceKey: callable })
    .parse(requireModule(ids.keys));
  const layouts = z
    .object({ useWorkspaceLayoutStore: store, findPaneById: callable })
    .parse(requireModule(ids.layout));
  const persistence = z
    .object({ hasHydrated: callable })
    .parse(layouts.useWorkspaceLayoutStore.persist);
  const sessions = z.object({ useSessionStore: store }).parse(requireModule(ids.sessions));
  const files = z.object({ classifyForResolution: callable }).parse(requireModule(ids.files));
  const platform = z
    .object({ getIsElectron: callable, getIsElectronMac: callable })
    .parse(requireModule(ids.platform));
  if (platform.getIsElectron() !== true) throw new Error("Desktop browser is unavailable");
  sessionState.parse(sessions.useSessionStore.getState());
  layoutState.parse(layouts.useWorkspaceLayoutStore.getState());
  function readPane(server: string, key: string, id: string) {
    const persistenceKey = nonempty.parse(
      keys.buildWorkspaceTabPersistenceKey({ serverId: server, workspaceId: key }),
    );
    const current = layout.parse(
      layoutState.parse(layouts.useWorkspaceLayoutStore.getState()).layoutByWorkspace[
        persistenceKey
      ],
    );
    const selected = pane.parse(layouts.findPaneById(current.root, id));
    if (selected.id !== id || selected.hidden) throw new Error("Source pane unavailable");
    return selected;
  }
  return {
    modifierKey: platform.getIsElectronMac() === true ? "meta" : "ctrl",
    prepare(link, pathname) {
      try {
        if (platform.getIsElectron() !== true || persistence.hasHydrated() !== true) return null;
        const current = route.parse(routes.parseHostWorkspaceRouteFromPathname(pathname));
        const directory = session.parse(
          sessionState.parse(sessions.useSessionStore.getState()).sessions[current.serverId],
        );
        const key = workspaceKey.parse(
          identity.resolveWorkspaceMapKeyByIdentity({
            workspaces: directory.workspaces,
            workspaceId: current.workspaceId,
          }),
        );
        const workspaceRecord = workspace.parse(directory.workspaces.get(key));
        const selected = readPane(current.serverId, key, link.paneId);
        const active = selected.tabs.find((tab) => tab.tabId === selected.focusedTabId)?.target;
        if (active?.kind !== "agent" || !("agentId" in active) || active.agentId !== link.agentId)
          return null;
        const resolution = files.classifyForResolution(classificationSource(link), {
          workspaceRoot: workspaceRecord.workspaceDirectory,
        });

        const externalClassification = external.safeParse(resolution);
        if (externalClassification.success) {
          const parsedUrl = new URL(externalClassification.data.value.url);
          if (!parsedUrl.hostname || !["http:", "https:"].includes(parsedUrl.protocol)) return null;
          try {
            const hrefUrl = new URL(link.href);
            if (["http:", "https:"].includes(hrefUrl.protocol) && hrefUrl.href !== parsedUrl.href) {
              return null;
            }
          } catch {
            // Allow non-URL hrefs that Paseo explicitly classified as external HTTP(S).
          }
          return externalIntentSchema.parse({
            kind: "external",
            url: parsedUrl.href,
            serverId: current.serverId,
            workspaceKey: key,
            paneId: link.paneId,
            agentId: link.agentId,
          });
        }

        const fileClassification = file.safeParse(resolution);
        if (fileClassification.success) {
          return fileIntentSchema.parse({
            kind: "file",
            target: buildLocalFileTarget(
              fileClassification.data.value.target.path,
              workspaceRecord.workspaceDirectory,
            ),
            serverId: current.serverId,
            workspaceKey: key,
            paneId: link.paneId,
            agentId: link.agentId,
          });
        }

        const lookupClassification = needsLookup.safeParse(resolution);
        if (lookupClassification.success) {
          return fileIntentSchema.parse({
            kind: "file",
            target: buildLocalFileTarget(
              lookupClassification.data.target.path,
              workspaceRecord.workspaceDirectory,
              lookupClassification.data.ambiguousQuery,
            ),
            serverId: current.serverId,
            workspaceKey: key,
            paneId: link.paneId,
            agentId: link.agentId,
          });
        }

        return null;
      } catch {
        return null;
      }
    },
    open(intent) {
      let browserId: string | null = null;
      try {
        const created = browser.parse(browsers.createWorkspaceBrowser({ initialUrl: intent.url }));
        browserId = created.browserId;
        if (new URL(created.url).href !== new URL(intent.url).href)
          throw new Error("Created browser URL differs");
        navigation.navigateToWorkspace({
          serverId: intent.serverId,
          workspaceId: intent.workspaceKey,
          target: { kind: "browser", browserId },
          placement: { mode: "pane", paneId: intent.paneId },
        });
        const record = browser.parse(browsers.getBrowserRecord(browserId));
        const selected = readPane(intent.serverId, intent.workspaceKey, intent.paneId);
        const active = selected.tabs.find((tab) => tab.tabId === selected.focusedTabId)?.target;
        if (
          record.browserId !== browserId ||
          new URL(record.url).href !== new URL(intent.url).href ||
          active?.kind !== "browser" ||
          !("browserId" in active) ||
          active.browserId !== browserId
        )
          throw new Error("Browser placement was not confirmed");
      } catch (cause) {
        throw new BrowserOpenError(browserId, { cause });
      }
    },
  };
}
