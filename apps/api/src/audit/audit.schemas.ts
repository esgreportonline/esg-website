import { z } from "zod";

import { pageQuerySchema } from "../common/pagination.js";
import { AUDIT_SCOPE_KEYS } from "./audit-scopes.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const auditQuerySchema = pageQuerySchema.extend({
  scope: z.enum(AUDIT_SCOPE_KEYS),
  actorId: z.string().uuid().optional(),
  action: z.string().trim().min(1).max(80).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;
