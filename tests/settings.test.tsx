import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { after, beforeEach, test } from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import type { PluginSurfaceProps, SettingsState } from "@getpaseo/plugin/client";
import { resources } from "../client/locales";
import type { valuesSchema } from "../shared/preferences";

type LinkSettingsState = SettingsState<typeof valuesSchema>;

const LIGHT_THEME: PluginSurfaceProps["theme"] = {
  colors: {
    surface0: "#ffffff",
    surface1: "#fafafa",
    surface2: "#f4f4f5",
    border: "#e4e4e7",
    foreground: "#18181b",
    foregroundMuted: "#71717a",
    accent: "#2563eb",
    accentForeground: "#ffffff",
    statusSuccess: "#16a34a",
    statusWarning: "#d97706",
    statusDanger: "#dc2626",
  },
};

const DARK_THEME: PluginSurfaceProps["theme"] = {
  colors: {
    surface0: "#141416",
    surface1: "#1c1c20",
    surface2: "#27272c",
    border: "#34343b",
    foreground: "#f4f4f5",
    foregroundMuted: "#a1a1aa",
    accent: "#3b82f6",
    accentForeground: "#ffffff",
    statusSuccess: "#4ade80",
    statusWarning: "#fbbf24",
    statusDanger: "#f87171",
  },
};

const HARNESS = Symbol.for("link-pilot.test.settings-harness");

interface TestHarness {
  settings: LinkSettingsState;
  locale: keyof typeof resources;
}

function makeReadyState(
  overrides: Partial<Extract<LinkSettingsState, { status: "ready" }>> = {},
): LinkSettingsState {
  return {
    status: "ready",
    values: { click: "in-app", modifiedClick: "external", rules: [] },
    revision: "rev-1",
    saving: false,
    saveError: null,
    save: async () => true,
    reset: async () => true,
    reload: async () => {},
    ...overrides,
  };
}

const harness: TestHarness = {
  settings: makeReadyState(),
  locale: "en",
};
Reflect.set(globalThis, HARNESS, harness);

const MOCK_URLS = {
  "react-native": new URL("./__mock__/react-native.mjs", import.meta.url).href,
  "@getpaseo/plugin/client": new URL("./__mock__/paseo-client.mjs", import.meta.url).href,
  "@getpaseo/plugin/client/ui": new URL("./__mock__/paseo-client-ui.mjs", import.meta.url).href,
} as const;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in MOCK_URLS) {
      return {
        url: MOCK_URLS[specifier as keyof typeof MOCK_URLS],
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === MOCK_URLS["react-native"]) {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          import React from "react";
          function flattenStyle(style) {
            if (!style) return {};
            if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
            return typeof style === "object" ? style : {};
          }
          export function View({ children, testID, accessibilityRole, accessibilityLabel, style }) {
            const flat = flattenStyle(style);
            return React.createElement(
              "div",
              {
                "data-rn": "View",
                "data-testid": testID,
                role: accessibilityRole,
                "aria-label": accessibilityLabel,
                "data-flex-direction": flat.flexDirection ?? "",
                "data-width": flat.width ?? "",
                style: flat,
              },
              children,
            );
          }
          export function Text({ children, testID, style }) {
            const flat = flattenStyle(style);
            return React.createElement(
              "span",
              {
                "data-rn": "Text",
                "data-testid": testID,
                "data-color": flat.color ?? "",
                style: flat,
              },
              children,
            );
          }
          
          export function TextInput({
            testID,
            accessibilityLabel,
            value,
            placeholder,
            editable,
            onChangeText,
            onSubmitEditing,
            style,
          }) {
            const flat = flattenStyle(style);
            return React.createElement("input", {
              type: "text",
              "data-rn": "TextInput",
              "data-testid": testID,
              "aria-label": accessibilityLabel,
              value: value ?? "",
              placeholder,
              disabled: editable === false,
              onInput: (event) => {
                if (onChangeText) onChangeText(event.currentTarget.value);
              },
              onChange: () => {},
              onKeyDown: (event) => {
                if (event.key === "Enter" && onSubmitEditing) onSubmitEditing();
              },
              style: flat,
            });
          }

          export function Pressable({
            children,
            testID,
            accessibilityRole,
            accessibilityLabel,
            accessibilityState,
            disabled,
            onPress,
            style,
          }) {
            const resolved = typeof style === "function" ? style({ pressed: false }) : style;
            const flat = flattenStyle(resolved);
            return React.createElement(
              "button",
              {
                type: "button",
                "data-rn": "Pressable",
                "data-testid": testID,
                role: accessibilityRole,
                "aria-label": accessibilityLabel,
                "aria-checked":
                  accessibilityState && typeof accessibilityState.checked === "boolean"
                    ? String(accessibilityState.checked)
                    : undefined,
                disabled: Boolean(disabled),
                onClick: () => {
                  if (!disabled && onPress) onPress();
                },
                style: flat,
              },
              children,
            );
          }
        `,
      };
    }
    if (url === MOCK_URLS["@getpaseo/plugin/client"]) {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          const HARNESS = Symbol.for("link-pilot.test.settings-harness");
          export function defineTranslations(config) {
            return {
              resources: config.resources,
              message(key) {
                return { key };
              },
            };
          }
          export function useSettings() {
            return Reflect.get(globalThis, HARNESS).settings;
          }
          export function useTranslation(messages) {
            const locale = Reflect.get(globalThis, HARNESS).locale;
            const table = messages.resources[locale] ?? messages.resources.en;
            return {
              locale,
              t(key) {
                return table[key] ?? messages.resources.en[key];
              },
            };
          }
        `,
      };
    }
    if (url === MOCK_URLS["@getpaseo/plugin/client/ui"]) {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          import React from "react";
          export function Icon({ name, size, color }) {
            return React.createElement("span", {
              "data-icon": name ?? "",
              "data-size": String(size ?? ""),
              "data-color": color ?? "",
              "aria-hidden": "true",
            });
          }
          export function SettingsSection({ title, children, testID }) {
            return React.createElement(
              "section",
              { "data-testid": testID },
              React.createElement("h2", null, title),
              children,
            );
          }
          export function SettingsCard({ children, testID }) {
            const directChildren = React.Children.toArray(children);
            return React.createElement(
              "div",
              {
                "data-card": "true",
                "data-testid": testID,
                "data-direct-children": String(directChildren.length),
              },
              directChildren,
            );
          }
          export function SettingsRow({ label, hint, error, children, testID }) {
            return React.createElement(
              "div",
              { "data-row": "true", "data-testid": testID },
              label,
              hint,
              error,
              children,
            );
          }
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const { LinkSettings } = await import("../client/settings");

const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>');
for (const key of [
  "window",
  "document",
  "HTMLElement",
  "HTMLInputElement",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
] as const)
  Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true });
Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const root = createRoot(document.getElementById("root")!);

function renderSettings(overrides: Partial<PluginSurfaceProps> = {}) {
  const props: PluginSurfaceProps = {
    theme: LIGHT_THEME,
    host: { id: "host-1", label: "Mac Studio" },
    layout: { compact: false, platform: "web" },
    ...overrides,
  };
  act(() => {
    root.render(<LinkSettings {...props} />);
  });
  return props;
}

beforeEach(() => {
  harness.settings = makeReadyState();
  harness.locale = "en";
});

after(() => {
  act(() => root.unmount());
  dom.window.close();
});

test("renders overview, segmented controls, host badge, and local file rules in light and dark themes", () => {
  for (const theme of [LIGHT_THEME, DARK_THEME]) {
    renderSettings({ theme });
    assert.equal(
      document.querySelector('[data-testid="link-pilot-host"]')?.textContent,
      "Mac Studio",
    );
    assert.equal(
      document.querySelector('[data-testid="link-pilot-save-status"]')?.textContent,
      resources.en.statusSaved,
    );
    assert.equal(
      document
        .querySelector('[data-testid="link-pilot-web-card"]')
        ?.getAttribute("data-direct-children"),
      "2",
    );

    // Every React Native Text must explicitly use a theme color.
    const allowedColors = new Set(Object.values(theme.colors));
    const texts = [...document.querySelectorAll('[data-rn="Text"]')];
    assert.ok(texts.length > 10);
    for (const node of texts) {
      const color = node.getAttribute("data-color");
      assert.ok(
        color && allowedColors.has(color),
        `Unexpected text color: ${color} for "${node.textContent}"`,
      );
    }

    // Strict local file menu chip order inside local files section.
    const localContext =
      document.querySelector('[data-testid="link-pilot-local-context"]')?.textContent ?? "";
    const copyFilePos = localContext.indexOf(resources.en.copyFile);
    const copyAddressPos = localContext.indexOf(resources.en.copyAddress);
    const openFilePos = localContext.indexOf(resources.en.openFile);
    assert.ok(copyFilePos >= 0 && copyAddressPos > copyFilePos && openFilePos > copyAddressPos);
  }
});

test("adapts layout between wide desktop and compact mobile surfaces", () => {
  renderSettings({ layout: { compact: false, platform: "web" } });
  const wideGroup = document.querySelector('[data-testid="link-pilot-click"]')!;
  assert.equal(wideGroup.getAttribute("role"), "radiogroup");
  assert.equal(wideGroup.getAttribute("data-width"), "");
  assert.equal(wideGroup.parentElement?.getAttribute("data-flex-direction"), "row");

  renderSettings({ layout: { compact: true, platform: "ios" } });
  const compactGroup = document.querySelector('[data-testid="link-pilot-click"]')!;
  assert.equal(compactGroup.getAttribute("data-width"), "100%");
  assert.equal(compactGroup.parentElement?.getAttribute("data-flex-direction"), "column");
});

test("segmented controls update preferences with accessibility states and dynamic hints", () => {
  const saved: Array<{
    values: { click: string; modifiedClick: string; rules: unknown[] };
    revision: string;
  }> = [];
  harness.settings = makeReadyState({
    values: { click: "in-app", modifiedClick: "external", rules: [] },
    revision: "rev-42",
    save: async (values, revision) => {
      saved.push({ values, revision });
      return true;
    },
  });

  renderSettings();
  const clickInApp = document.querySelector<HTMLButtonElement>(
    '[data-testid="link-pilot-click-in-app"]',
  )!;
  const clickExternal = document.querySelector<HTMLButtonElement>(
    '[data-testid="link-pilot-click-external"]',
  )!;
  assert.equal(clickInApp.getAttribute("role"), "radio");
  assert.equal(clickInApp.getAttribute("aria-checked"), "true");
  assert.equal(clickExternal.getAttribute("aria-checked"), "false");
  assert.ok(document.body.textContent?.includes(resources.en.inAppHint));
  assert.ok(document.body.textContent?.includes(resources.en.externalHint));
  assert.ok(document.body.textContent?.includes(resources.en.modifiedHint));

  // Pressing the already-selected option is a no-op.
  act(() => {
    clickInApp.click();
  });
  assert.equal(saved.length, 0);

  // Switching click to external saves the updated document with current revision.
  act(() => {
    clickExternal.click();
  });
  assert.deepEqual(saved, [
    { values: { click: "external", modifiedClick: "external", rules: [] }, revision: "rev-42" },
  ]);
});

test("quick actions swap when asymmetric and reset defaults when non-default", () => {
  const saved: Array<{
    click: string;
    modifiedClick: string;
    rules: Array<{ pattern: string; destination: string }>;
  }> = [];
  harness.settings = makeReadyState({
    values: { click: "in-app", modifiedClick: "external", rules: [] },
    save: async (values) => {
      saved.push(values);
      return true;
    },
  });
  renderSettings();
  assert.ok(document.querySelector('[data-testid="link-pilot-swap"]'));
  assert.equal(document.querySelector('[data-testid="link-pilot-reset"]'), null);

  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-swap"]')!.click();
  });
  assert.deepEqual(saved as unknown, [{ click: "external", modifiedClick: "in-app", rules: [] }]);

  // When both gestures share the same destination, swap hides and reset appears.
  saved.length = 0;
  harness.settings = makeReadyState({
    values: { click: "external", modifiedClick: "external", rules: [] },
    save: async (values) => {
      saved.push(values);
      return true;
    },
  });
  renderSettings();
  assert.equal(document.querySelector('[data-testid="link-pilot-swap"]'), null);
  const reset = document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-reset"]')!;
  assert.ok(reset);
  act(() => {
    reset.click();
  });
  assert.deepEqual(saved, [{ click: "in-app", modifiedClick: "external", rules: [] }]);
});

test("handles saving, loading, unavailable + retry, and saveError states gracefully", () => {
  harness.settings = makeReadyState({ saving: true });
  renderSettings();
  assert.equal(
    document.querySelector('[data-testid="link-pilot-save-status"]')?.textContent,
    resources.en.statusSaving,
  );
  assert.equal(
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-click-external"]')
      ?.disabled,
    true,
  );

  harness.settings = {
    status: "loading",
    saving: false,
    saveError: null,
    save: async () => false,
    reset: async () => false,
    reload: async () => {},
  };
  renderSettings();
  assert.ok(document.querySelector('[data-testid="link-pilot-loading"]'));
  assert.equal(document.querySelector('[data-testid="link-pilot-click"]'), null);

  let reloads = 0;
  harness.settings = {
    status: "error",
    error: "Daemon offline",
    saving: false,
    saveError: null,
    save: async () => false,
    reset: async () => false,
    reload: async () => {
      reloads++;
    },
  };
  renderSettings();
  const unavailable = document.querySelector('[data-testid="link-pilot-unavailable"]')!;
  assert.ok(unavailable.textContent?.includes("Daemon offline"));
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-retry"]')!.click();
  });
  assert.equal(reloads, 1);

  harness.settings = makeReadyState({ saveError: "Revision conflict" });
  renderSettings();
  const banner = document.querySelector('[data-testid="link-pilot-save-error"]')!;
  assert.ok(banner.textContent?.includes(resources.en.unsaved));
  assert.ok(banner.textContent?.includes("Revision conflict"));
  assert.equal(
    document.querySelector('[data-testid="link-pilot-save-status"]')?.textContent,
    resources.en.unsaved,
  );
});

test("renders localized copy when locale changes to zh-CN", () => {
  harness.locale = "zh-CN";
  renderSettings();
  assert.ok(document.body.textContent?.includes(resources["zh-CN"].webLinksSection));
  assert.ok(document.body.textContent?.includes(resources["zh-CN"].localFilesSection));
  assert.ok(document.body.textContent?.includes(resources["zh-CN"].swapActions));
  assert.ok(document.body.textContent?.includes(resources["zh-CN"].statusSaved));
});

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    dom.window.HTMLInputElement.prototype,
    "value",
  )?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
}

test("URL rules section adds, validates, toggles, reorders, and removes rules", async () => {
  const saved: Array<{
    click: string;
    modifiedClick: string;
    rules: Array<{ pattern: string; destination: string }>;
  }> = [];
  harness.settings = makeReadyState({
    values: { click: "in-app", modifiedClick: "external", rules: [] },
    save: async (values) => {
      saved.push(values);
      return true;
    },
  });

  renderSettings();
  assert.ok(document.querySelector('[data-testid="link-pilot-rules-empty"]'));
  // Default new-rule destination opposes click ("in-app" -> "external").
  assert.equal(
    document
      .querySelector('[data-testid="link-pilot-rule-destination-external"]')
      ?.getAttribute("aria-checked"),
    "true",
  );

  const input = document.querySelector<HTMLInputElement>('[data-testid="link-pilot-rule-input"]')!;
  const addButton = document.querySelector<HTMLButtonElement>(
    '[data-testid="link-pilot-rule-add"]',
  )!;

  // Invalid pattern shows error and does not save.
  setInputValue(input, "javascript:alert(1)");
  act(() => {
    addButton.click();
  });
  assert.equal(
    document.querySelector('[data-testid="link-pilot-rule-error"]')?.textContent,
    resources.en.ruleInvalid,
  );
  assert.equal(saved.length, 0);

  // Valid pattern normalizes and saves.
  setInputValue(input, "  Slack.COM  ");
  await act(async () => {
    addButton.click();
    await Promise.resolve();
  });
  assert.equal(document.querySelector('[data-testid="link-pilot-rule-error"]'), null);
  assert.deepEqual(saved, [
    {
      click: "in-app",
      modifiedClick: "external",
      rules: [{ pattern: "slack.com", destination: "external" }],
    },
  ]);

  // Duplicate pattern is rejected against existing rules.
  saved.length = 0;
  harness.settings = makeReadyState({
    values: {
      click: "in-app",
      modifiedClick: "external",
      rules: [
        { pattern: "slack.com", destination: "external" },
        { pattern: "github.com/org/*", destination: "in-app" },
      ],
    },
    save: async (values) => {
      saved.push(values);
      return true;
    },
  });
  renderSettings();
  assert.equal(
    document.querySelector('[data-testid="link-pilot-rules-count"]')?.textContent?.includes("2"),
    true,
  );

  const input2 = document.querySelector<HTMLInputElement>('[data-testid="link-pilot-rule-input"]')!;
  setInputValue(input2, "SLACK.COM");
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-rule-add"]')!.click();
  });
  assert.equal(
    document.querySelector('[data-testid="link-pilot-rule-error"]')?.textContent,
    resources.en.ruleDuplicate,
  );
  assert.equal(saved.length, 0);

  // Toggle destination on rule 0.
  act(() => {
    document
      .querySelector<HTMLButtonElement>('[data-testid="link-pilot-rule-destination-0-in-app"]')!
      .click();
  });
  assert.deepEqual(saved[0].rules, [
    { pattern: "slack.com", destination: "in-app" },
    { pattern: "github.com/org/*", destination: "in-app" },
  ]);

  // Reorder rule 1 up.
  saved.length = 0;
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-rule-up-1"]')!.click();
  });
  assert.deepEqual(saved[0].rules, [
    { pattern: "github.com/org/*", destination: "in-app" },
    { pattern: "slack.com", destination: "external" },
  ]);

  // Remove rule 0.
  saved.length = 0;
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-rule-remove-0"]')!.click();
  });
  assert.deepEqual(saved[0].rules, [{ pattern: "github.com/org/*", destination: "in-app" }]);

  // Swap preserves rules, while Reset clears them.
  saved.length = 0;
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-swap"]')!.click();
  });
  assert.deepEqual(saved[0], {
    click: "external",
    modifiedClick: "in-app",
    rules: [
      { pattern: "slack.com", destination: "external" },
      { pattern: "github.com/org/*", destination: "in-app" },
    ],
  });

  saved.length = 0;
  act(() => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-reset"]')!.click();
  });
  assert.deepEqual(saved[0], {
    click: "in-app",
    modifiedClick: "external",
    rules: [],
  });
});

test("adding a URL rule preserves the typed pattern if saving fails", async () => {
  harness.settings = makeReadyState({
    values: { click: "in-app", modifiedClick: "external", rules: [] },
    save: async () => false,
  });
  renderSettings();
  const input = document.querySelector<HTMLInputElement>('[data-testid="link-pilot-rule-input"]')!;
  setInputValue(input, "slack.com");
  await act(async () => {
    document.querySelector<HTMLButtonElement>('[data-testid="link-pilot-rule-add"]')!.click();
    await Promise.resolve();
  });
  assert.equal(input.value, "slack.com");
});
