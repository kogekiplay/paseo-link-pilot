import assert from "node:assert/strict";
import { test } from "node:test";
import { linkRuleSchema, valuesSchema } from "../shared/preferences";
import {
  isValidRulePattern,
  matchesRulePattern,
  matchLinkRule,
  normalizeRulePattern,
  parseRulePattern,
  resolveDestination,
} from "../shared/rules";

test("valuesSchema stays backward-compatible with legacy preferences without rules", () => {
  const parsed = valuesSchema.parse({ click: "in-app", modifiedClick: "external" });
  assert.deepEqual(parsed, {
    click: "in-app",
    modifiedClick: "external",
    rules: [],
  });
});

test("linkRuleSchema trims, normalizes, and rejects invalid patterns", () => {
  const parsed = linkRuleSchema.parse({
    pattern: "  HTTPS://Slack.COM/archives/*  ",
    destination: "external",
  });
  assert.deepEqual(parsed, {
    pattern: "https://slack.com/archives/*",
    destination: "external",
  });

  for (const bad of ["", "   ", "slack .com", "javascript:alert(1)", "file:///tmp/a", "http://"]) {
    assert.equal(isValidRulePattern(bad), false, bad);
    assert.throws(() => linkRuleSchema.parse({ pattern: bad, destination: "external" }));
  }
});

test("bare domains match apex and subdomains on dot boundaries only", () => {
  assert.equal(matchesRulePattern("https://slack.com/", "slack.com"), true);
  assert.equal(matchesRulePattern("https://app.slack.com/client/T1/C2", "slack.com"), true);
  assert.equal(matchesRulePattern("https://applied.slack.com/archives/C1/p123", "slack.com"), true);
  assert.equal(matchesRulePattern("https://notslack.com/", "slack.com"), false);
  assert.equal(matchesRulePattern("https://evil-slack.com/", "slack.com"), false);
});

test("wildcard host patterns match subdomains strictly", () => {
  assert.equal(matchesRulePattern("https://app.slack.com/client", "*.slack.com"), true);
  assert.equal(matchesRulePattern("https://a.b.slack.com/client", "*.slack.com"), true);
  assert.equal(matchesRulePattern("https://slack.com/", "*.slack.com"), false);
});

test("scheme, port, and path patterns match accurately", () => {
  assert.equal(matchesRulePattern("http://localhost:3000/app", "localhost:3000"), true);
  assert.equal(matchesRulePattern("http://localhost:5173/app", "localhost:3000"), false);
  assert.equal(matchesRulePattern("https://example.com/", "example.com:443"), true);
  assert.equal(matchesRulePattern("http://example.com/", "example.com:443"), false);

  assert.equal(
    matchesRulePattern("https://github.com/getpaseo/paseo/pull/1", "github.com/getpaseo/*"),
    true,
  );
  assert.equal(matchesRulePattern("https://github.com/other/repo", "github.com/getpaseo/*"), false);
  assert.equal(
    matchesRulePattern(
      "https://docs.google.com/spreadsheets/d/1",
      "https://docs.google.com/spreadsheets",
    ),
    true,
  );
  assert.equal(
    matchesRulePattern(
      "http://docs.google.com/spreadsheets/d/1",
      "https://docs.google.com/spreadsheets",
    ),
    false,
  );
  assert.equal(
    matchesRulePattern(
      "https://docs.google.com/spreadsheets-extra",
      "docs.google.com/spreadsheets",
    ),
    false,
  );
  assert.equal(matchesRulePattern("file:///tmp/test.txt", "localhost"), false);
});

test("parseRulePattern and normalizeRulePattern handle IPv6 hosts and trailing dots", () => {
  assert.deepEqual(parseRulePattern("[::1]:5173/dev"), {
    scheme: null,
    hostPattern: "[::1]",
    port: "5173",
    pathPattern: "/dev",
  });
  assert.equal(normalizeRulePattern("Slack.COM."), "slack.com");
  assert.equal(matchesRulePattern("http://[::1]:5173/dev/home", "[::1]:5173/dev"), true);
});

test("resolveDestination evaluates rules in order before falling back to click preferences", () => {
  const prefs = valuesSchema.parse({
    click: "in-app",
    modifiedClick: "in-app",
    rules: [
      { pattern: "api.slack.com", destination: "in-app" },
      { pattern: "slack.com", destination: "external" },
    ],
  });

  assert.equal(
    matchLinkRule("https://api.slack.com/methods", prefs.rules)?.pattern,
    "api.slack.com",
  );
  assert.equal(resolveDestination("https://api.slack.com/methods", false, prefs), "in-app");
  assert.equal(
    resolveDestination("https://team.slack.com/archives/C123", false, prefs),
    "external",
  );
  assert.equal(resolveDestination("https://team.slack.com/archives/C123", true, prefs), "external");
  assert.equal(resolveDestination("https://github.com/getpaseo/paseo", false, prefs), "in-app");
});

test("repeated wildcards match in linear time without regex backtracking", () => {
  const repeated = "a".repeat(60) + "b";
  assert.equal(
    matchesRulePattern(`https://example.com/${repeated}`, "example.com/*******a*a*a*a*a*c"),
    false,
  );
  assert.equal(matchesRulePattern(`https://example.com/${repeated}`, "example.com/****a*b"), true);
});
