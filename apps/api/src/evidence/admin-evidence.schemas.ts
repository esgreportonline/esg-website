import { z } from "zod";

import { pageQuerySchema } from "../common/pagination.js";

export const ADMIN_EVIDENCE_RESULTS = [
  "valid",
  "invalid",
  "unchecked",
  "pending",
] as const;

export const listAdminEvidenceQuerySchema = pageQuerySchema.extend({
  result: z.enum(ADMIN_EVIDENCE_RESULTS).optional(),
  overridden: z.enum(["yes", "no"]).optional(),
  q: z.string().trim().max(100).optional(),
});

export const overrideEvidenceSchema = z
  .object({
    status: z.enum(["valid", "invalid"]).nullable(),
    note: z.string().trim().max(500).default(""),
  })
  .refine((value) => value.status === null || value.note.length >= 5, {
    path: ["note"],
    message: "Nhập lý do ghi đè (ít nhất 5 ký tự).",
  });

export type ListAdminEvidenceQuery = z.infer<
  typeof listAdminEvidenceQuerySchema
>;
export type OverrideEvidenceInput = z.infer<typeof overrideEvidenceSchema>;
