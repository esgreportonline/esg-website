import { Global, Module } from "@nestjs/common";

import { AuditAdminController } from "./audit-admin.controller.js";
import { AuditAdminService } from "./audit-admin.service.js";
import { AuditService } from "./audit.service.js";

@Global()
@Module({
  controllers: [AuditAdminController],
  providers: [AuditService, AuditAdminService],
  exports: [AuditService],
})
export class AuditModule {}
