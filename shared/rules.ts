import type { Destination, LinkPreferences, LinkRule } from "./preferences";

export interface ParsedRulePattern {
  readonly scheme: "http:" | "https:" | null;
  readonly hostPattern: string;
  readonly port: string | null;
  readonly pathPattern: string | null;
}

const HOST_LABEL_CHARS = /^[a-z0-9.*-]+$/i;
const IPV6_HOST_PATTERN = /^\[[0-9a-f:.]+\]$/i;

function matchGlob(value: string, pattern: string, caseInsensitive: boolean): boolean {
  const text = caseInsensitive ? value.toLowerCase() : value;
  const glob = caseInsensitive ? pattern.toLowerCase() : pattern;
  let textIndex = 0;
  let globIndex = 0;
  let starIndex = -1;
  let matchIndex = 0;
  while (textIndex < text.length) {
    if (globIndex < glob.length && glob[globIndex] === "*") {
      starIndex = globIndex++;
      matchIndex = textIndex;
    } else if (globIndex < glob.length && glob[globIndex] === text[textIndex]) {
      globIndex++;
      textIndex++;
    } else if (starIndex !== -1) {
      globIndex = starIndex + 1;
      textIndex = ++matchIndex;
    } else {
      return false;
    }
  }
  while (globIndex < glob.length && glob[globIndex] === "*") globIndex++;
  return globIndex === glob.length;
}

function defaultPortForProtocol(protocol: string): string {
  if (protocol === "http:") return "80";
  if (protocol === "https:") return "443";
  return "";
}

export function parseRulePattern(raw: string): ParsedRulePattern | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let rest = trimmed;
  let scheme: "http:" | "https:" | null = null;
  const schemeMatch = rest.match(/^([a-z][a-z0-9+.-]*):\/\//i);
  if (schemeMatch) {
    const candidate = schemeMatch[1].toLowerCase();
    if (candidate !== "http" && candidate !== "https") return null;
    scheme = `${candidate}:` as "http:" | "https:";
    rest = rest.slice(schemeMatch[0].length);
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(rest) && !/^[^/:]+:\d+(\/|$)/.test(rest)) {
    // Reject non-http schemes like javascript:, file:, mailto: while allowing host:port.
    return null;
  }

  if (!rest) return null;

  const slashIndex = rest.indexOf("/");
  const authority = slashIndex === -1 ? rest : rest.slice(0, slashIndex);
  const rawPath = slashIndex === -1 ? null : rest.slice(slashIndex);
  if (!authority) return null;

  let hostPart = authority;
  let port: string | null = null;

  if (authority.startsWith("[")) {
    const closeBracket = authority.indexOf("]");
    if (closeBracket === -1) return null;
    hostPart = authority.slice(0, closeBracket + 1).toLowerCase();
    if (!IPV6_HOST_PATTERN.test(hostPart)) return null;
    const remainder = authority.slice(closeBracket + 1);
    if (remainder) {
      if (!/^:\d+$/.test(remainder)) return null;
      const portNum = Number(remainder.slice(1));
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
      port = String(portNum);
    }
  } else {
    const colonIndex = authority.lastIndexOf(":");
    if (colonIndex !== -1) {
      const candidatePort = authority.slice(colonIndex + 1);
      if (!/^\d+$/.test(candidatePort)) return null;
      const portNum = Number(candidatePort);
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
      port = String(portNum);
      hostPart = authority.slice(0, colonIndex);
    }
    hostPart = hostPart.toLowerCase().replace(/\.+$/, "");
    if (!hostPart || hostPart.startsWith(".") || hostPart.includes("..")) return null;
    if (!HOST_LABEL_CHARS.test(hostPart)) return null;
  }

  let pathPattern: string | null = null;
  if (rawPath !== null && rawPath !== "/") {
    const stripped = rawPath.split(/[?#]/, 1)[0];
    if (stripped && stripped !== "/") pathPattern = stripped;
  }

  return {
    scheme,
    hostPattern: hostPart,
    port,
    pathPattern,
  };
}

export function isValidRulePattern(raw: string): boolean {
  return parseRulePattern(raw) !== null;
}

export function normalizeRulePattern(raw: string): string {
  const parsed = parseRulePattern(raw);
  if (!parsed) return raw.trim();
  const schemePrefix = parsed.scheme ? `${parsed.scheme}//` : "";
  const portSuffix = parsed.port ? `:${parsed.port}` : "";
  const pathSuffix = parsed.pathPattern ?? "";
  return `${schemePrefix}${parsed.hostPattern}${portSuffix}${pathSuffix}`;
}

function matchesHost(hostname: string, hostPattern: string): boolean {
  const normalizedHost = hostname.toLowerCase().replace(/\.+$/, "");
  if (hostPattern.includes("*")) {
    return matchGlob(normalizedHost, hostPattern, true);
  }
  return normalizedHost === hostPattern || normalizedHost.endsWith(`.${hostPattern}`);
}

function matchesPath(pathname: string, pathPattern: string): boolean {
  if (pathPattern.includes("*")) {
    return matchGlob(pathname, pathPattern, false);
  }
  const cleanPattern = pathPattern.replace(/\/+$/, "");
  const cleanPath = pathname.replace(/\/+$/, "");
  return cleanPath === cleanPattern || pathname.startsWith(`${cleanPattern}/`);
}

export function matchesRulePattern(url: string, pattern: string): boolean {
  const parsedPattern = parseRulePattern(pattern);
  if (!parsedPattern) return false;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return false;
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") return false;
  if (parsedPattern.scheme && parsedUrl.protocol !== parsedPattern.scheme) return false;

  if (parsedPattern.port !== null) {
    const effectivePort = parsedUrl.port || defaultPortForProtocol(parsedUrl.protocol);
    if (effectivePort !== parsedPattern.port) return false;
  }

  if (!matchesHost(parsedUrl.hostname, parsedPattern.hostPattern)) return false;

  if (parsedPattern.pathPattern !== null) {
    if (!matchesPath(parsedUrl.pathname, parsedPattern.pathPattern)) return false;
  }

  return true;
}

export function matchLinkRule(url: string, rules: readonly LinkRule[]): LinkRule | null {
  for (const rule of rules) {
    if (matchesRulePattern(url, rule.pattern)) return rule;
  }
  return null;
}

export function resolveDestination(
  url: string,
  modified: boolean,
  preferences: LinkPreferences,
): Destination {
  const matched = matchLinkRule(url, preferences.rules);
  if (matched) return matched.destination;
  return preferences[modified ? "modifiedClick" : "click"];
}
