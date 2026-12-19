import { Module } from "@nestjs/common";

import { AdminReferenceStandardsController, ReferenceStandardsController } from "./reference-standards.controller.js";
import { ReferenceStandardsService } from "./reference-standards.service.js";

@Module({
  controllers: [ReferenceStandardsController, AdminReferenceStandardsController],
  providers: [ReferenceStandardsService],
})
export class ReferenceStandardsModule {}
