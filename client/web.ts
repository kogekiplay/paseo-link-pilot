import { z } from "zod";
import type { LocalFileTarget } from "../shared/files";
import type { LinkPreferences } from "../shared/preferences";
import { resolveDestination } from "../shared/rules";
import {
  BrowserOpenError,
  createHost,
  resolveModuleIds,
  type BrowserHost,
  type ChatLink,
  type ChatLinkSourceType,
} from "./host";

// DOM types stay local so native compilation never needs lib.dom.
declare class URL {
  constructor(url: string, base?: string | URL);
  href: string;
  hostname: string;
  host: string;
  pathname: string;
  protocol: string;
}
declare class Node {
  parentElement: Element | null;
}
declare class Element extends Node {
  isConnected: boolean;
  textContent: string | null;
  closest(selector: string): Element | null;
  contains(node: Node): boolean;
  getClientRects(): ArrayLike<unknown>;
  querySelector(selector: string): Element | null;
  querySelectorAll(selector: string): ArrayLike<Element>;
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
}
declare class HTMLAnchorElement extends Element {}
interface OverlayRect {
  width: number;
  height: number;
}
interface OverlayElement extends Element {
  style: Record<string, string>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: () => void, options?: { once?: boolean }): void;
  append(...children: OverlayElement[]): void;
  remove(): void;
  focus(): void;
  getBoundingClientRect?: () => OverlayRect;
}
interface MouseEvent {
  button: number;
  clientX: number;
  clientY: number;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  target: unknown;
  preventDefault(): void;
  stopImmediatePropagation(): void;
}
interface KeyboardEvent {
  key: string;
  defaultPrevented: boolean;
  preventDefault(): void;
  stopImmediatePropagation(): void;
}
type DocumentListenerMap = {
  click: (event: MouseEvent) => void;
  contextmenu: (event: MouseEvent) => void;
  keydown: (event: KeyboardEvent) => void;
};
declare const document: {
  scripts: ArrayLike<{ src: string }>;
  documentElement?: Element | null;
  body: Element & { append(child: OverlayElement): void };
  createElement(tag: "div" | "button" | "span"): OverlayElement;
  createElementNS?(namespace: string, tag: string): OverlayElement;
  addEventListener<K extends keyof DocumentListenerMap>(
    type: K,
    listener: DocumentListenerMap[K],
    capture: boolean,
  ): void;
  removeEventListener<K extends keyof DocumentListenerMap>(
    type: K,
    listener: DocumentListenerMap[K],
    capture: boolean,
  ): void;
};
declare const window:
  | {
      innerWidth?: number;
      innerHeight?: number;
      getComputedStyle?: (element: Element) => { backgroundColor?: string };
      matchMedia?: (query: string) => { matches: boolean };
      addEventListener?: (type: string, listener: () => void, capture?: boolean) => void;
      removeEventListener?: (type: string, listener: () => void, capture?: boolean) => void;
    }
  | undefined;
declare const location: { href: string; pathname: string };
const callable = z.custom<(...args: unknown[]) => unknown>((value) => typeof value === "function");

const PANE = '[data-testid^="workspace-pane-"]';
const CHAT = '[data-testid="agent-chat-scroll"]';
const ASSISTANT = '[data-testid="assistant-message"]';
const OWNER = Symbol.for("paseo.plugin.in-app-links.owner");
const SVG_NS = "http://www.w3.org/2000/svg";
const MENU_VIEWPORT_MARGIN = 8;
const MENU_FALLBACK_WIDTH = 224;
const MENU_FALLBACK_HEIGHT = 108;

interface OverlayPalette {
  readonly appearance: "light" | "dark";
  readonly menuBg: string;
  readonly menuBorder: string;
  readonly menuShadow: string;
  readonly text: string;
  readonly icon: string;
  readonly activeBg: string;
  readonly activeText: string;
  readonly activeIcon: string;
  readonly alertBg: string;
  readonly alertBorder: string;
  readonly alertShadow: string;
  readonly alertIconBg: string;
  readonly alertIcon: string;
  readonly dismissBg: string;
  readonly dismissHoverBg: string;
  readonly dismissText: string;
  readonly dismissBorder: string;
}

const LIGHT_PALETTE: OverlayPalette = {
  appearance: "light",
  menuBg: "rgba(255, 255, 255, 0.96)",
  menuBorder: "rgba(15, 23, 42, 0.12)",
  menuShadow: "0 12px 32px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.06)",
  text: "#18181b",
  icon: "#52525b",
  activeBg: "#2563eb",
  activeText: "#ffffff",
  activeIcon: "#ffffff",
  alertBg: "rgba(255, 255, 255, 0.98)",
  alertBorder: "rgba(220, 38, 38, 0.28)",
  alertShadow: "0 12px 32px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.06)",
  alertIconBg: "rgba(220, 38, 38, 0.10)",
  alertIcon: "#dc2626",
  dismissBg: "rgba(15, 23, 42, 0.05)",
  dismissHoverBg: "rgba(15, 23, 42, 0.11)",
  dismissText: "#18181b",
  dismissBorder: "rgba(15, 23, 42, 0.10)",
};

const DARK_PALETTE: OverlayPalette = {
  appearance: "dark",
  menuBg: "rgba(30, 30, 34, 0.96)",
  menuBorder: "rgba(255, 255, 255, 0.13)",
  menuShadow: "0 14px 36px rgba(0, 0, 0, 0.50), 0 2px 8px rgba(0, 0, 0, 0.28)",
  text: "#f4f4f5",
  icon: "#a1a1aa",
  activeBg: "#3b82f6",
  activeText: "#ffffff",
  activeIcon: "#ffffff",
  alertBg: "rgba(28, 28, 32, 0.98)",
  alertBorder: "rgba(248, 113, 113, 0.34)",
  alertShadow: "0 14px 36px rgba(0, 0, 0, 0.52), 0 2px 8px rgba(0, 0, 0, 0.30)",
  alertIconBg: "rgba(248, 113, 113, 0.14)",
  alertIcon: "#f87171",
  dismissBg: "rgba(255, 255, 255, 0.08)",
  dismissHoverBg: "rgba(255, 255, 255, 0.15)",
  dismissText: "#f4f4f5",
  dismissBorder: "rgba(255, 255, 255, 0.12)",
};

function parseRgbLuminance(color: string | undefined): number | null {
  if (!color) return null;
  const match = color.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d*(?:\.\d+)?))?\s*\)$/i,
  );
  if (!match) return null;
  const alpha = match[4] !== undefined ? Number(match[4]) : 1;
  if (!Number.isFinite(alpha) || alpha <= 0.05) return null;
  const r = Number(match[1]) / 255;
  const g = Number(match[2]) / 255;
  const b = Number(match[3]) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function resolveSurfacePalette(): OverlayPalette {
  const hostWindow = typeof window !== "undefined" ? window : undefined;
  const getStyle = hostWindow?.getComputedStyle;
  if (typeof getStyle === "function") {
    for (const candidate of [document.body, document.documentElement]) {
      if (!candidate) continue;
      try {
        const luminance = parseRgbLuminance(getStyle(candidate).backgroundColor);
        if (luminance !== null) return luminance < 0.45 ? DARK_PALETTE : LIGHT_PALETTE;
      } catch {
        // Ignore host style inspection failures and fall back to media query.
      }
    }
  }
  try {
    if (hostWindow?.matchMedia?.("(prefers-color-scheme: dark)").matches) return DARK_PALETTE;
  } catch {
    // Ignore unsupported matchMedia implementations.
  }
  return LIGHT_PALETTE;
}

type OverlayIconKind = "copyFile" | "copyAddress" | "openFile" | "alert";

function createOverlayIcon(kind: OverlayIconKind, color: string): OverlayElement | null {
  if (typeof document.createElementNS !== "function") return null;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", color);
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  Object.assign(svg.style, {
    flexShrink: "0",
    display: "block",
  });

  const addShape = (tag: string, attrs: Record<string, string>) => {
    const node = document.createElementNS!(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    svg.append(node);
  };

  if (kind === "copyFile") {
    addShape("rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" });
    addShape("path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" });
  } else if (kind === "copyAddress") {
    addShape("path", { d: "M9 17H7A5 5 0 0 1 7 7h2" });
    addShape("path", { d: "M15 7h2a5 5 0 1 1 0 10h-2" });
    addShape("line", { x1: "8", x2: "16", y1: "12", y2: "12" });
  } else if (kind === "openFile") {
    addShape("path", {
      d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",
    });
  } else {
    addShape("circle", { cx: "12", cy: "12", r: "10" });
    addShape("line", { x1: "12", x2: "12", y1: "8", y2: "12" });
    addShape("line", { x1: "12", x2: "12.01", y1: "16", y2: "16" });
  }
  return svg;
}

function clampMenuPosition(
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): { left: number; top: number } {
  const hostWindow = typeof window !== "undefined" ? window : undefined;
  const viewportWidth =
    typeof hostWindow?.innerWidth === "number" && hostWindow.innerWidth > 0
      ? hostWindow.innerWidth
      : 0;
  const viewportHeight =
    typeof hostWindow?.innerHeight === "number" && hostWindow.innerHeight > 0
      ? hostWindow.innerHeight
      : 0;
  let left = clientX;
  let top = clientY;
  if (viewportWidth > 0) {
    if (left + width + MENU_VIEWPORT_MARGIN > viewportWidth) {
      left = viewportWidth - width - MENU_VIEWPORT_MARGIN;
    }
    left = Math.max(MENU_VIEWPORT_MARGIN, left);
  }
  if (viewportHeight > 0) {
    if (top + height + MENU_VIEWPORT_MARGIN > viewportHeight) {
      top = viewportHeight - height - MENU_VIEWPORT_MARGIN;
    }
    top = Math.max(MENU_VIEWPORT_MARGIN, top);
  }
  return { left: Math.round(left), top: Math.round(top) };
}

function visible(element: Element): boolean {
  return (
    element.isConnected &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    element.getClientRects().length > 0
  );
}

function isSyntheticHttpTextLink(href: string, text: string): boolean {
  const trimmedText = text.trim();
  if (!trimmedText) return false;
  const match = href.match(/^https?:\/\/(.+)$/i);
  if (!match) return false;
  return match[1].replace(/\/+$/, "") === trimmedText.replace(/\/+$/, "");
}

function detectSourceType(anchor: Element, href: string, text: string): ChatLinkSourceType {
  const recognized =
    anchor.getAttribute("data-paseo-markdown-recognized-link") === "true" ||
    anchor.getAttribute("data-paseo-markdown-unwrap") === "true";
  const hasCode = anchor.querySelector("code") !== null;
  if (recognized && hasCode) return "inline-code";
  if (recognized) return "text";
  if (hasCode && isSyntheticHttpTextLink(href, text)) return "text";
  return "markdown";
}

function clickedLink(event: MouseEvent, allowDownloads = false): ChatLink | null {
  const target =
    event.target instanceof Element
      ? event.target
      : event.target instanceof Node
        ? event.target.parentElement
        : null;
  const anchor = target?.closest("a[href]");
  if (
    !(anchor instanceof HTMLAnchorElement) ||
    (!allowDownloads && anchor.hasAttribute("download"))
  )
    return null;
  const assistant = anchor.closest(ASSISTANT);
  const chat = anchor.closest(CHAT);
  const pane = anchor.closest(PANE);
  if (
    !assistant ||
    !chat ||
    !pane ||
    !chat.contains(assistant) ||
    !pane.contains(chat) ||
    !visible(assistant) ||
    !visible(chat) ||
    !visible(pane)
  )
    return null;
  const raw = anchor.getAttribute("href")?.trim() ?? "";
  if (!raw) return null;
  const tabs = Array.from(
    pane.querySelectorAll('[data-testid^="workspace-tab-agent_"][aria-selected="true"]'),
  ).filter(visible);
  if (tabs.length !== 1) return null;
  const paneId = pane.getAttribute("data-testid")?.slice("workspace-pane-".length);
  const agentId = tabs[0].getAttribute("data-testid")?.slice("workspace-tab-agent_".length);
  if (!paneId || !agentId) return null;
  const text = anchor.textContent ?? "";
  const sourceType = detectSourceType(anchor, raw, text);
  return {
    href: raw,
    text,
    sourceType,
    unwrap: sourceType !== "markdown",
    paneId,
    agentId,
  };
}

interface LinkControllerOptions {
  isWeb: boolean;
  readPreferences(): Promise<LinkPreferences>;
  openExternal(url: string): Promise<void>;
  revealFile(target: LocalFileTarget): Promise<void>;
  copyFile(target: LocalFileTarget): Promise<void>;
  copyFileAddress(target: LocalFileTarget): Promise<void>;
  errorText(): {
    failure: string;
    dismiss: string;
    openFile: string;
    copyFile: string;
    copyAddress: string;
  };
  discover?: (signal: AbortSignal) => Promise<BrowserHost>;
}

export function install(options: LinkControllerOptions) {
  if (!options.isWeb || typeof document === "undefined") return () => {};
  const previous: unknown = Reflect.get(document, OWNER);
  if (typeof previous === "function") previous();
  const lifetime = new AbortController();
  let host: BrowserHost | null = null;
  let alert: OverlayElement | null = null;
  let fileMenu: OverlayElement | null = null;
  let fileMenuCleanup: (() => void)[] = [];

  function clearAlert() {
    alert?.remove();
    alert = null;
  }

  function clearFileMenu() {
    const cleanups = fileMenuCleanup;
    fileMenuCleanup = [];
    for (const cleanup of cleanups) cleanup();
    fileMenu?.remove();
    fileMenu = null;
  }

  function showError(error: unknown) {
    if (lifetime.signal.aborted) return;
    console.error("[link-pilot] Link opening failed", {
      browserId: error instanceof BrowserOpenError ? error.browserId : null,
      error,
    });
    clearAlert();
    const copy = options.errorText();
    const palette = resolveSurfacePalette();
    alert = document.createElement("div");
    alert.setAttribute("role", "alert");
    alert.setAttribute("aria-live", "assertive");
    alert.setAttribute("data-link-pilot-alert", "true");
    alert.setAttribute("data-appearance", palette.appearance);
    Object.assign(alert.style, {
      position: "fixed",
      bottom: "20px",
      right: "20px",
      maxWidth: "380px",
      zIndex: "2147483647",
      display: "flex",
      alignItems: "flex-start",
      gap: "10px",
      background: palette.alertBg,
      color: palette.text,
      border: `1px solid ${palette.alertBorder}`,
      padding: "12px 14px",
      borderRadius: "12px",
      boxShadow: palette.alertShadow,
      backdropFilter: "blur(14px)",
      webkitBackdropFilter: "blur(14px)",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      fontSize: "13px",
      lineHeight: "18px",
    });

    const iconBadge = document.createElement("span");
    iconBadge.setAttribute("aria-hidden", "true");
    Object.assign(iconBadge.style, {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "24px",
      height: "24px",
      borderRadius: "7px",
      background: palette.alertIconBg,
      flexShrink: "0",
      marginTop: "1px",
    });
    const alertIcon = createOverlayIcon("alert", palette.alertIcon);
    if (alertIcon) iconBadge.append(alertIcon);

    const message = document.createElement("span");
    message.textContent = copy.failure;
    Object.assign(message.style, {
      flex: "1",
      color: palette.text,
      wordBreak: "break-word",
    });

    const dismiss = document.createElement("button");
    dismiss.setAttribute("type", "button");
    dismiss.textContent = copy.dismiss;
    Object.assign(dismiss.style, {
      flexShrink: "0",
      minHeight: "26px",
      padding: "4px 10px",
      border: `1px solid ${palette.dismissBorder}`,
      borderRadius: "7px",
      background: palette.dismissBg,
      color: palette.dismissText,
      fontFamily: "inherit",
      fontSize: "12px",
      fontWeight: "500",
      lineHeight: "16px",
      cursor: "pointer",
    });
    dismiss.addEventListener("mouseenter", () => {
      dismiss.style.background = palette.dismissHoverBg;
    });
    dismiss.addEventListener("mouseleave", () => {
      dismiss.style.background = palette.dismissBg;
    });
    dismiss.addEventListener("click", clearAlert, { once: true });

    alert.append(iconBadge, message, dismiss);
    document.body.append(alert);
  }

  function showFileMenu(event: MouseEvent, target: LocalFileTarget) {
    clearFileMenu();
    const copy = options.errorText();
    const palette = resolveSurfacePalette();
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    menu.setAttribute("tabindex", "-1");
    menu.setAttribute("data-link-pilot-menu", "true");
    menu.setAttribute("data-appearance", palette.appearance);
    Object.assign(menu.style, {
      position: "fixed",
      left: `${event.clientX}px`,
      top: `${event.clientY}px`,
      zIndex: "2147483647",
      minWidth: "224px",
      padding: "5px",
      background: palette.menuBg,
      color: palette.text,
      border: `1px solid ${palette.menuBorder}`,
      borderRadius: "10px",
      boxShadow: palette.menuShadow,
      backdropFilter: "blur(16px)",
      webkitBackdropFilter: "blur(16px)",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      fontSize: "13px",
      outline: "none",
    });

    interface MenuEntry {
      button: OverlayElement;
      icon: OverlayElement | null;
      run: () => void;
    }

    const entries: MenuEntry[] = [];
    let activeIndex = -1;

    const applyActive = (nextIndex: number) => {
      activeIndex = nextIndex;
      entries.forEach((entry, index) => {
        const active = index === activeIndex;
        entry.button.style.background = active ? palette.activeBg : "transparent";
        entry.button.style.color = active ? palette.activeText : palette.text;
        if (entry.icon)
          entry.icon.setAttribute("stroke", active ? palette.activeIcon : palette.icon);
        if (active) entry.button.setAttribute("data-active", "true");
        else entry.button.removeAttribute("data-active");
      });
    };

    const addItem = (
      iconKind: Exclude<OverlayIconKind, "alert">,
      label: string,
      action: () => Promise<void>,
    ) => {
      const index = entries.length;
      const button = document.createElement("button");
      button.setAttribute("type", "button");
      button.setAttribute("role", "menuitem");
      button.setAttribute("tabindex", "-1");
      Object.assign(button.style, {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        width: "100%",
        minHeight: "30px",
        padding: "5px 10px",
        border: "0",
        borderRadius: "6px",
        background: "transparent",
        color: palette.text,
        fontFamily: "inherit",
        fontSize: "13px",
        fontWeight: "450",
        lineHeight: "18px",
        textAlign: "left",
        cursor: "default",
        outline: "none",
      });

      const icon = createOverlayIcon(iconKind, palette.icon);
      if (icon) button.append(icon);
      const labelEl = document.createElement("span");
      labelEl.textContent = label;
      Object.assign(labelEl.style, {
        flex: "1",
        whiteSpace: "nowrap",
      });
      button.append(labelEl);

      let invoked = false;
      const run = () => {
        if (invoked) return;
        invoked = true;
        clearFileMenu();
        void action().catch(showError);
      };

      button.addEventListener("mouseenter", () => applyActive(index));
      button.addEventListener("mouseleave", () => {
        if (activeIndex === index) applyActive(-1);
      });
      button.addEventListener("focus", () => applyActive(index));
      button.addEventListener("blur", () => {
        if (activeIndex === index) applyActive(-1);
      });
      button.addEventListener("click", run, { once: true });

      entries.push({ button, icon, run });
      menu.append(button);
    };

    // Strict menu order: copyFile -> copyAddress -> revealFile.
    addItem("copyFile", copy.copyFile, () => options.copyFile(target));
    addItem("copyAddress", copy.copyAddress, () => options.copyFileAddress(target));
    addItem("openFile", copy.openFile, () => options.revealFile(target));

    document.body.append(menu);
    const rect = menu.getBoundingClientRect?.();
    const width = rect && rect.width > 0 ? rect.width : MENU_FALLBACK_WIDTH;
    const height = rect && rect.height > 0 ? rect.height : MENU_FALLBACK_HEIGHT;
    const clamped = clampMenuPosition(event.clientX, event.clientY, width, height);
    menu.style.left = `${clamped.left}px`;
    menu.style.top = `${clamped.top}px`;

    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (!fileMenu) return;
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        clearFileMenu();
        return;
      }
      if (keyEvent.key === "ArrowDown") {
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        const next = activeIndex < 0 ? 0 : (activeIndex + 1) % entries.length;
        applyActive(next);
        entries[next]?.button.focus();
        return;
      }
      if (keyEvent.key === "ArrowUp") {
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        const next = activeIndex <= 0 ? entries.length - 1 : activeIndex - 1;
        applyActive(next);
        entries[next]?.button.focus();
        return;
      }
      if (keyEvent.key === "Home") {
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        applyActive(0);
        entries[0]?.button.focus();
        return;
      }
      if (keyEvent.key === "End") {
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        const last = entries.length - 1;
        applyActive(last);
        entries[last]?.button.focus();
        return;
      }
      if (keyEvent.key === "Enter" || keyEvent.key === " ") {
        if (activeIndex < 0) return;
        keyEvent.preventDefault();
        keyEvent.stopImmediatePropagation();
        entries[activeIndex]?.run();
        return;
      }
      if (keyEvent.key === "Tab") {
        clearFileMenu();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    fileMenuCleanup.push(() => document.removeEventListener("keydown", onKeyDown, true));

    const hostWindow = typeof window !== "undefined" ? window : undefined;
    if (hostWindow?.addEventListener && hostWindow.removeEventListener) {
      hostWindow.addEventListener("blur", clearFileMenu);
      hostWindow.addEventListener("resize", clearFileMenu);
      hostWindow.addEventListener("scroll", clearFileMenu, true);
      fileMenuCleanup.push(() => {
        hostWindow.removeEventListener?.("blur", clearFileMenu);
        hostWindow.removeEventListener?.("resize", clearFileMenu);
        hostWindow.removeEventListener?.("scroll", clearFileMenu, true);
      });
    }

    fileMenu = menu;
  }

  function onDocumentClick(event: MouseEvent) {
    if (!fileMenu) return;
    if (event.target instanceof Node && fileMenu.contains(event.target)) return;
    clearFileMenu();
  }

  function onClick(event: MouseEvent) {
    if (!host || event.defaultPrevented || event.button !== 0 || event.shiftKey || event.altKey)
      return;
    // macOS Ctrl-click opens a context menu; only the platform's primary modifier is ours.
    if (host.modifierKey === "meta" ? event.ctrlKey : event.metaKey) return;
    const modified = host.modifierKey === "meta" ? event.metaKey : event.ctrlKey;
    const link = clickedLink(event);
    if (!link) return;
    const pathname = location.pathname;
    const intent = host.prepare(link, pathname);
    if (!intent) return;
    // Paseo's native handler owns ordinary local-file clicks and its file preview.
    if (intent.kind === "file" && !modified) return;
    const openingHost = host;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (intent.kind === "file") {
      // A local file cannot render in Paseo's workspace browser. Command/Ctrl-click
      // therefore always reveals it via the system file manager after verifying context.
      void Promise.resolve()
        .then(async () => {
          if (lifetime.signal.aborted) return;
          const current = openingHost.prepare(link, location.pathname);
          if (
            pathname !== location.pathname ||
            !current ||
            current.kind !== "file" ||
            current.serverId !== intent.serverId ||
            current.workspaceKey !== intent.workspaceKey
          )
            throw new Error("Source chat changed while opening file");
          await options.revealFile(current.target);
          if (!lifetime.signal.aborted) clearAlert();
        })
        .catch(showError);
      return;
    }
    void options
      .readPreferences()
      .then(async (values) => {
        if (lifetime.signal.aborted) return;
        const current = openingHost.prepare(link, location.pathname);
        if (
          pathname !== location.pathname ||
          !current ||
          current.kind !== "external" ||
          current.serverId !== intent.serverId ||
          current.workspaceKey !== intent.workspaceKey
        )
          throw new Error("Source chat changed while reading settings");
        if (resolveDestination(current.url, modified, values) === "external")
          await options.openExternal(current.url);
        else openingHost.open(current);
        if (!lifetime.signal.aborted) clearAlert();
      })
      .catch(showError);
  }

  function onContextMenu(event: MouseEvent) {
    const macCtrlClick = host?.modifierKey === "meta" && event.ctrlKey && event.button === 0;
    if (!host || event.defaultPrevented || (event.button !== 2 && !macCtrlClick)) return;
    const link = clickedLink(event, true);
    if (!link) {
      clearFileMenu();
      return;
    }
    const pathname = location.pathname;
    const intent = host.prepare(link, pathname);
    if (!intent || intent.kind !== "file") {
      clearFileMenu();
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    showFileMenu(event, intent.target);
  }

  function dispose() {
    lifetime.abort();
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("click", onDocumentClick, true);
    document.removeEventListener("contextmenu", onContextMenu, true);
    host = null;
    clearAlert();
    clearFileMenu();
    if (Reflect.get(document, OWNER) === dispose) Reflect.deleteProperty(document, OWNER);
  }
  Reflect.set(document, OWNER, dispose);
  void (options.discover ?? discoverHost)(lifetime.signal)
    .then((ready) => {
      if (lifetime.signal.aborted) return;
      host = ready;
      document.addEventListener("click", onDocumentClick, true);
      document.addEventListener("click", onClick, true);
      document.addEventListener("contextmenu", onContextMenu, true);
    })
    .catch((error: unknown) => {
      if (!lifetime.signal.aborted)
        console.warn("[link-pilot] Native link handling retained", error);
    });
  return dispose;
}

async function discoverHost(signal: AbortSignal): Promise<BrowserHost> {
  const runtime = z.object({ __r: callable }).parse(globalThis);
  const base = new URL(location.href);
  const urls = new Set(
    Array.from(document.scripts).flatMap((script) => {
      if (!script.src) return [];
      const url = new URL(script.src, base);
      return url.protocol === base.protocol && url.host === base.host ? [url.href] : [];
    }),
  );
  for (const url of urls) {
    const response = await fetch(url, { signal });
    if (!response.ok) continue;
    const source = await response.text();
    if (signal.aborted) throw new Error("Plugin stopped");
    if (!source.includes("createWorkspaceBrowser")) continue;
    return createHost((id) => runtime.__r(id), resolveModuleIds(source));
  }
  throw new Error("Paseo browser exports unavailable");
}
