import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { LearningAdminController } from "./learning-admin.controller.js";
import { LearningAdminService } from "./learning-admin.service.js";
import { LearningController } from "./learning.controller.js";
import { LearningService } from "./learning.service.js";

@Module({
  imports: [AuthModule],
  controllers: [LearningController, LearningAdminController],
  providers: [LearningService, LearningAdminService],
})
export class LearningModule {}
