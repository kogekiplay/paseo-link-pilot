import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { isValidRulePattern, normalizeRulePattern } from "./rules";

export const destinationSchema = z.enum(["in-app", "external"]);
export const linkRuleSchema = z
  .object({
    pattern: z
      .string()
      .trim()
      .min(1)
      .refine(isValidRulePattern, "Invalid URL or domain pattern")
      .transform(normalizeRulePattern),
    destination: destinationSchema,
  })
  .strict();
export const valuesSchema = z
  .object({
    click: destinationSchema.default("in-app"),
    modifiedClick: destinationSchema.default("external"),
    rules: z.array(linkRuleSchema).default([]),
  })
  .strict();
export type LinkRule = z.infer<typeof linkRuleSchema>;
export type LinkPreferences = z.infer<typeof valuesSchema>;
export type Destination = z.infer<typeof destinationSchema>;
export const preferences = defineSettings({
  id: "link-behavior",
  scope: "host",
  version: 1,
  schema: valuesSchema,
});
