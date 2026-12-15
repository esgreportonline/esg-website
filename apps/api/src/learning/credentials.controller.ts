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
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import { uuidParamSchema } from "../admin/admin.schemas.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { VERIFY_RATE_LIMIT } from "./learning.constants.js";
import { credentialIdSchema, credentialListSchema, revokeSchema } from "./learning.schemas.js";
import { ExamService, type AdminCredentialRow, type PublicCredentialView } from "./exam.service.js";

@Controller("public/credentials")
export class PublicCredentialsController {
  constructor(
    @Inject(ExamService) private readonly exams: ExamService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get(":credentialId")
  @Header("Cache-Control", "no-store")
  async verify(@Param("credentialId") credentialId: string, @Req() request: Request): Promise<PublicCredentialView> {
    await enforceRate(this.rateLimit, `verify:${clientIp(request)}`, VERIFY_RATE_LIMIT);
    return this.exams.verify(parseBody(credentialIdSchema, credentialId));
  }
}

@Controller("admin/learning/credentials")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class AdminCredentialsController {
  constructor(@Inject(ExamService) private readonly exams: ExamService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown): Promise<{ credentials: AdminCredentialRow[] }> {
    return this.exams.listCredentials(parseBody(credentialListSchema, query));
  }

  @Post(":id/revoke")
  @HttpCode(200)
  @Roles("admin")
  async revoke(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<{ ok: true }> {
    await this.exams.revoke(
      parseBody(uuidParamSchema, id),
      parseBody(revokeSchema, body).reason,
      admin,
      clientIp(request),
    );
    return { ok: true };
  }
}
