import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module.js";
import { FilesModule } from "../files/files.module.js";
import { MailModule } from "../mail/mail.module.js";
import { AdminCredentialsController, PublicCredentialsController } from "./credentials.controller.js";
import { ExamController } from "./exam.controller.js";
import { ExamService } from "./exam.service.js";
import { LearningAdminController } from "./learning-admin.controller.js";
import { LearningAdminService } from "./learning-admin.service.js";
import { LearningContentService } from "./learning-content.service.js";
import { LearningController } from "./learning.controller.js";
import { AdminPracticeController, PracticeController } from "./practice.controller.js";
import { PracticeService } from "./practice.service.js";
import { LearningStatsService } from "./learning-stats.service.js";
import { LearningService } from "./learning.service.js";

@Module({
  imports: [AuthModule, FilesModule, MailModule],
  controllers: [
    LearningController,
    ExamController,
    LearningAdminController,
    AdminCredentialsController,
    PublicCredentialsController,
    PracticeController,
    AdminPracticeController,
  ],
  providers: [LearningService, LearningAdminService, LearningContentService, ExamService, PracticeService, LearningStatsService],
  exports: [ExamService, PracticeService],
})
export class LearningModule {}
