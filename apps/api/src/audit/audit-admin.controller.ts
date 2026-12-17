import { Controller, Get, Header, Inject, Query, UseGuards } from "@nestjs/common";

import { AdminSessionGuard, Roles } from "../admin/admin-session.guard.js";
import { parseBody } from "../common/parse-body.js";
import { AuditAdminService, type AuditList } from "./audit-admin.service.js";
import { auditQuerySchema } from "./audit.schemas.js";

@Controller("admin/audit")
@UseGuards(AdminSessionGuard)
@Roles("admin")
export class AuditAdminController {
  constructor(@Inject(AuditAdminService) private readonly audit: AuditAdminService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown): Promise<AuditList> {
    return this.audit.list(parseBody(auditQuerySchema, query));
  }
}
