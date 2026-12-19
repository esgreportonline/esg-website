import { Body, Controller, Get, Header, Inject, Put, Query, Req, UseGuards } from "@nestjs/common";
import type { ReferenceStandardsInput } from "@esg/shared/node";
import type { Request } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { CONTENT_CACHE_CONTROL, CONTENT_READ_RATE_LIMIT } from "../posts/posts.constants.js";
import { localeQuerySchema } from "../posts/posts.schemas.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { ReferenceStandardsService, type AdminReferenceStandards } from "./reference-standards.service.js";

@Controller("reference-standards")
export class ReferenceStandardsController {
  constructor(
    @Inject(ReferenceStandardsService) private readonly standards: ReferenceStandardsService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  @Header("Cache-Control", CONTENT_CACHE_CONTROL)
  async read(@Query() query: unknown, @Req() request: Request): Promise<ReferenceStandardsInput> {
    await enforceRate(this.rateLimit, `content:${clientIp(request)}`, CONTENT_READ_RATE_LIMIT);
    const { locale } = parseBody(localeQuerySchema, query, {
      code: "invalid_locale",
      message: "Ngôn ngữ không được hỗ trợ.",
    });
    return this.standards.read(locale);
  }
}

@Controller("admin/reference-standards")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class AdminReferenceStandardsController {
  constructor(@Inject(ReferenceStandardsService) private readonly standards: ReferenceStandardsService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  read(): Promise<AdminReferenceStandards> {
    return this.standards.current();
  }

  @Put()
  save(
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<AdminReferenceStandards> {
    return this.standards.save(body, admin, clientIp(request));
  }
}
