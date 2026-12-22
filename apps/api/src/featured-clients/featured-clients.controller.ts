import { Body, Controller, Get, Header, Inject, Put, Query, Req, UseGuards } from "@nestjs/common";
import type { FeaturedClientsInput } from "@esg/shared/node";
import type { Request } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { CONTENT_CACHE_CONTROL, CONTENT_READ_RATE_LIMIT } from "../posts/posts.constants.js";
import { localeQuerySchema } from "../posts/posts.schemas.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { FeaturedClientsService, type AdminFeaturedClients } from "./featured-clients.service.js";

@Controller("featured-clients")
export class FeaturedClientsController {
  constructor(
    @Inject(FeaturedClientsService) private readonly clients: FeaturedClientsService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  @Header("Cache-Control", CONTENT_CACHE_CONTROL)
  async read(@Query() query: unknown, @Req() request: Request): Promise<FeaturedClientsInput> {
    await enforceRate(this.rateLimit, `content:${clientIp(request)}`, CONTENT_READ_RATE_LIMIT);
    const { locale } = parseBody(localeQuerySchema, query, {
      code: "invalid_locale",
      message: "Ngôn ngữ không được hỗ trợ.",
    });
    return this.clients.read(locale);
  }
}

@Controller("admin/featured-clients")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class AdminFeaturedClientsController {
  constructor(@Inject(FeaturedClientsService) private readonly clients: FeaturedClientsService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  read(): Promise<AdminFeaturedClients> {
    return this.clients.current();
  }

  @Put()
  save(
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<AdminFeaturedClients> {
    return this.clients.save(body, admin, clientIp(request));
  }
}
