import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const localFileTargetSchema = z
  .object({
    url: z.string().url().optional(),
    path: z.string().min(1).optional(),
    workspaceRoot: z.string().min(1).optional(),
    ambiguousQuery: z.string().min(1).optional(),
  })
  .refine((value) => Boolean(value.url || value.path), {
    message: "Either url or path is required",
  });

export type LocalFileTarget = z.infer<typeof localFileTargetSchema>;

export const revealLocalFile = defineRpc({
  name: "link-pilot.reveal-local-file",
  input: localFileTargetSchema,
  output: z.object({}),
});

export const copyLocalFile = defineRpc({
  name: "link-pilot.copy-local-file",
  input: localFileTargetSchema,
  output: z.object({}),
});

export const copyLocalFileAddress = defineRpc({
  name: "link-pilot.copy-local-file-address",
  input: localFileTargetSchema,
  output: z.object({}),
});
