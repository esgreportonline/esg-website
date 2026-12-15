import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { AdminCredentialsController, PublicCredentialsController } from "./credentials.controller.js";
import { ExamController } from "./exam.controller.js";
import { ExamService } from "./exam.service.js";
import { LearningAdminController } from "./learning-admin.controller.js";
import { LearningAdminService } from "./learning-admin.service.js";
import { LearningController } from "./learning.controller.js";
import { LearningService } from "./learning.service.js";

@Module({
  imports: [AuthModule],
  controllers: [
    LearningController,
    ExamController,
    LearningAdminController,
    AdminCredentialsController,
    PublicCredentialsController,
  ],
  providers: [LearningService, LearningAdminService, ExamService],
  exports: [ExamService],
})
export class LearningModule {}
