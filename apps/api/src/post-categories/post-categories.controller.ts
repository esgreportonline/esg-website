import { Body, Controller, Get, Header, Inject, Put, Query, Req, UseGuards } from "@nestjs/common";
import type { PostCategoriesBySection } from "@esg/shared/node";
import type { Request } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { CONTENT_CACHE_CONTROL, CONTENT_READ_RATE_LIMIT } from "../posts/posts.constants.js";
import { localeQuerySchema } from "../posts/posts.schemas.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { PostCategoriesService, type PublicCategories } from "./post-categories.service.js";

@Controller("post-categories")
export class PostCategoriesController {
  constructor(
    @Inject(PostCategoriesService) private readonly categories: PostCategoriesService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get()
  @Header("Cache-Control", CONTENT_CACHE_CONTROL)
  async read(@Query() query: unknown, @Req() request: Request): Promise<PublicCategories> {
    await enforceRate(this.rateLimit, `content:${clientIp(request)}`, CONTENT_READ_RATE_LIMIT);
    const { locale } = parseBody(localeQuerySchema, query, {
      code: "invalid_locale",
      message: "Ngôn ngữ không được hỗ trợ.",
    });
    return this.categories.readPublic(locale);
  }
}

@Controller("admin/post-categories")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class AdminPostCategoriesController {
  constructor(@Inject(PostCategoriesService) private readonly categories: PostCategoriesService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  read(): Promise<PostCategoriesBySection> {
    return this.categories.current();
  }

  @Put()
  save(
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<PostCategoriesBySection> {
    return this.categories.save(body, admin, clientIp(request));
  }
}
