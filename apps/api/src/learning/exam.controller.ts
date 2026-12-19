import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post, Put, UseGuards, UseInterceptors } from "@nestjs/common";

import type { AuthUser } from "../auth/auth.types.js";
import { CurrentUser, LearnerSessionGuard } from "../auth/user-session.guard.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { uuidParamSchema } from "../admin/admin.schemas.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import {
  EXAM_SAVE_RATE_LIMIT,
  EXAM_START_RATE_LIMIT,
  EXAM_SUBMIT_RATE_LIMIT,
  LEARNING_READ_RATE_LIMIT,
} from "./learning.constants.js";
import {
  credentialIdSchema,
  saveAnswersSchema,
  startAttemptSchema,
  submitSchema,
} from "./learning.schemas.js";
import {
  ExamService,
  type AttemptView,
  type CredentialView,
  type ExamOverview,
} from "./exam.service.js";
import { LearningLocaleInterceptor } from "./learning-locale.interceptor.js";

@Controller("learning")
@UseGuards(LearnerSessionGuard)
@UseInterceptors(LearningLocaleInterceptor)
export class ExamController {
  constructor(
    @Inject(ExamService) private readonly exams: ExamService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get("exams/overview")
  @Header("Cache-Control", "private, no-store")
  async overview(@CurrentUser() user: AuthUser): Promise<{ items: ExamOverview[] }> {
    await this.read(user);
    return this.exams.overview(user);
  }

  @Post("exams/attempts")
  @Header("Cache-Control", "private, no-store")
  @HttpCode(200)
  async start(@Body() body: unknown, @CurrentUser() user: AuthUser): Promise<AttemptView> {
    await enforceRate(this.rateLimit, `exam-start:${user.userId}`, EXAM_START_RATE_LIMIT);
    return this.exams.start(user, parseBody(startAttemptSchema, body));
  }

  @Get("exams/attempts/:id")
  @Header("Cache-Control", "private, no-store")
  async attempt(@Param("id") id: string, @CurrentUser() user: AuthUser): Promise<AttemptView> {
    await this.read(user);
    return this.exams.get(user, parseBody(uuidParamSchema, id));
  }

  @Put("exams/attempts/:id/answers")
  @Header("Cache-Control", "private, no-store")
  async save(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthUser,
  ): Promise<{ saved: number; serverNow: string }> {
    await enforceRate(this.rateLimit, `exam-save:${user.userId}`, EXAM_SAVE_RATE_LIMIT);
    return this.exams.save(user, parseBody(uuidParamSchema, id), parseBody(saveAnswersSchema, body).answers);
  }

  @Post("exams/attempts/:id/submit")
  @Header("Cache-Control", "private, no-store")
  @HttpCode(200)
  async submit(@Param("id") id: string, @Body() body: unknown, @CurrentUser() user: AuthUser): Promise<AttemptView> {
    await enforceRate(this.rateLimit, `exam-submit:${user.userId}`, EXAM_SUBMIT_RATE_LIMIT);
    return this.exams.submit(user, parseBody(uuidParamSchema, id), parseBody(submitSchema, body ?? {}).answers);
  }

  @Get("certificates")
  @Header("Cache-Control", "private, no-store")
  async certificates(@CurrentUser() user: AuthUser): Promise<{ credentials: CredentialView[] }> {
    await this.read(user);
    return this.exams.myCredentials(user);
  }

  @Get("certificates/:credentialId")
  @Header("Cache-Control", "private, no-store")
  async certificate(@Param("credentialId") credentialId: string, @CurrentUser() user: AuthUser): Promise<CredentialView> {
    await this.read(user);
    return this.exams.myCredential(user, parseBody(credentialIdSchema, credentialId));
  }

  private read(user: AuthUser): Promise<void> {
    return enforceRate(this.rateLimit, `learning-read:${user.userId}`, LEARNING_READ_RATE_LIMIT);
  }
}
