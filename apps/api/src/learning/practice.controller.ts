import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFiles as Uploads,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import type { Request, Response } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import { uuidParamSchema } from "../admin/admin.schemas.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import type { AuthUser } from "../auth/auth.types.js";
import { CurrentUser, LearnerSessionGuard } from "../auth/user-session.guard.js";
import { AppError } from "../common/app-error.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { firstFile, type UploadedFiles } from "../common/uploads.js";
import { FILE_EXTENSIONS, FILE_RULES, type FileMime } from "../files/file-rules.js";
import type { OpenedFile } from "../files/files.service.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { LearningStatsService, type LearningStats } from "./learning-stats.service.js";
import {
  LEARNING_READ_RATE_LIMIT,
  PRACTICE_SUBMIT_RATE_LIMIT,
  PRACTICE_UPLOAD_RATE_LIMIT,
} from "./learning.constants.js";
import { practiceQueueSchema, reviewPracticeSchema, submitPracticeSchema } from "./learning.schemas.js";
import {
  PracticeService,
  type PracticeDetail,
  type PracticeFileView,
  type PracticeOverview,
  type PracticeSubmissionView,
} from "./practice.service.js";
import { LearningLocaleInterceptor } from "./learning-locale.interceptor.js";

function attachment(file: OpenedFile, response: Response): StreamableFile {
  const extension = FILE_EXTENSIONS[file.mime as FileMime] ?? "bin";
  const base = (file.originalName ?? "bai-nop").replace(/\.[A-Za-z0-9]+$/, "").replace(/[^\p{L}\p{N}._ -]/gu, "_");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  return new StreamableFile(file.stream, {
    type: file.mime,
    length: file.size,
    disposition: `attachment; filename*=UTF-8''${encodeURIComponent(`${base.slice(0, 100) || "bai-nop"}.${extension}`)}`,
  });
}

@Controller("learning/practice")
@UseGuards(LearnerSessionGuard)
@UseInterceptors(LearningLocaleInterceptor)
export class PracticeController {
  constructor(
    @Inject(PracticeService) private readonly practice: PracticeService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get("enrollments/:id")
  @Header("Cache-Control", "private, no-store")
  async overview(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<PracticeOverview> {
    await this.read(user);
    return this.practice.overview(user, parseBody(uuidParamSchema, id));
  }

  @Post("files")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(
    FileFieldsInterceptor([{ name: "file", maxCount: 1 }], {
      limits: { fileSize: FILE_RULES.practice_file.maxBytes + 1, files: 1, fields: 2, fieldSize: 1000 },
    }),
  )
  async upload(
    @Uploads() uploads: UploadedFiles | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<PracticeFileView> {
    await enforceRate(this.rateLimit, `practice-upload:${user.userId}`, PRACTICE_UPLOAD_RATE_LIMIT);
    const file = firstFile(uploads, "file");
    if (file === null) {
      throw new AppError(400, "invalid_file", "Vui lòng chọn một tệp.");
    }
    return this.practice.uploadFile(user, file);
  }

  @Post("submissions")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async submit(@Body() body: unknown, @CurrentUser() user: AuthUser): Promise<PracticeSubmissionView> {
    await enforceRate(this.rateLimit, `practice-submit:${user.userId}`, PRACTICE_SUBMIT_RATE_LIMIT);
    return this.practice.submit(user, parseBody(submitPracticeSchema, body));
  }

  @Get("submissions/:id/files/:fileId")
  async file(
    @Param("id") id: string,
    @Param("fileId") fileId: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    await this.read(user);
    const opened = await this.practice.openOwnFile(user, parseBody(uuidParamSchema, id), parseBody(uuidParamSchema, fileId));
    return attachment(opened, response);
  }

  private read(user: AuthUser): Promise<void> {
    return enforceRate(this.rateLimit, `learning-read:${user.userId}`, LEARNING_READ_RATE_LIMIT);
  }
}

@Controller("admin/learning")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class AdminPracticeController {
  constructor(
    @Inject(PracticeService) private readonly practice: PracticeService,
    @Inject(LearningStatsService) private readonly stats: LearningStatsService,
  ) {}

  @Get("practice")
  @Header("Cache-Control", "private, no-store")
  queue(@Query() query: unknown): ReturnType<PracticeService["queue"]> {
    return this.practice.queue(parseBody(practiceQueueSchema, query));
  }

  @Get("practice/:id")
  @Header("Cache-Control", "private, no-store")
  detail(@Param("id") id: string): Promise<PracticeDetail> {
    return this.practice.detail(parseBody(uuidParamSchema, id));
  }

  @Post("practice/:id/review")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  review(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): ReturnType<PracticeService["review"]> {
    return this.practice.review(parseBody(uuidParamSchema, id), parseBody(reviewPracticeSchema, body), admin, clientIp(request));
  }

  @Get("practice/:id/files/:fileId")
  async file(
    @Param("id") id: string,
    @Param("fileId") fileId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const opened = await this.practice.openFile(parseBody(uuidParamSchema, id), parseBody(uuidParamSchema, fileId));
    return attachment(opened, response);
  }

  @Get("stats")
  @Header("Cache-Control", "private, no-store")
  getStats(): Promise<LearningStats> {
    return this.stats.stats();
  }
}

