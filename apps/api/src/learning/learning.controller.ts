import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import type { Response } from "express";

import type { AuthUser } from "../auth/auth.types.js";
import { CurrentUser, LearnerSessionGuard } from "../auth/user-session.guard.js";
import { AppError } from "../common/app-error.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import { LEARNING_READ_RATE_LIMIT, PROGRESS_RATE_LIMIT } from "./learning.constants.js";
import { assetCodeSchema, enrollSchema, progressSchema } from "./learning.schemas.js";
import {
  LearningService,
  type AssetMeta,
  type AssetProgress,
  type CatalogLevel,
  type CourseView,
} from "./learning.service.js";
import { parseContentLocale } from "./content-locale.js";
import { LearningLocaleInterceptor } from "./learning-locale.interceptor.js";

function parseRange(header: string | undefined): { start: number; end: number } | null {
  if (header === undefined) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (match === null || (match[1] === "" && match[2] === "")) {
    throw new AppError(416, "range_not_satisfiable", "Khoảng dữ liệu yêu cầu không hợp lệ.");
  }
  if (match[1] === "") {
    throw new AppError(416, "range_not_satisfiable", "Khoảng dữ liệu yêu cầu không hợp lệ.");
  }
  const start = Number(match[1]);
  const end = match[2] === "" ? Number.MAX_SAFE_INTEGER : Number(match[2]);
  return { start, end };
}

@Controller("learning")
@UseInterceptors(LearningLocaleInterceptor)
export class LearningController {
  constructor(
    @Inject(LearningService) private readonly learning: LearningService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Get("catalog")
  @Header("Cache-Control", "public, max-age=60")
  catalog(): Promise<{ released: boolean; levels: CatalogLevel[] }> {
    return this.learning.catalog();
  }

  @Post("enrollments")
  @UseGuards(LearnerSessionGuard)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async enroll(@Body() body: unknown, @CurrentUser() user: AuthUser): Promise<CourseView> {
    await this.limit(user);
    return this.learning.enroll(user, parseBody(enrollSchema, body));
  }

  @Get("my-courses")
  @UseGuards(LearnerSessionGuard)
  @Header("Cache-Control", "private, no-store")
  async myCourses(@CurrentUser() user: AuthUser): Promise<{ released: boolean; courses: CourseView[] }> {
    await this.limit(user);
    return this.learning.myCourses(user);
  }

  @Get("assets/:code")
  @UseGuards(LearnerSessionGuard)
  @Header("Cache-Control", "private, no-store")
  async asset(
    @Param("code") code: string,
    @Headers("x-content-locale") locale: string | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<AssetMeta> {
    await this.limit(user);
    return this.learning.openAsset(user, parseBody(assetCodeSchema, code), parseContentLocale(locale));
  }

  @Get("assets/:code/file")
  @UseGuards(LearnerSessionGuard)
  async file(
    @Param("code") code: string,
    @Headers("range") range: string | undefined,
    @Headers("if-none-match") ifNoneMatch: string | undefined,
    @Query("lang") lang: string | undefined,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile | undefined> {
    await this.limit(user);
    const assetCode = parseBody(assetCodeSchema, code);
    const locale = parseContentLocale(lang);
    const etag = `"${await this.learning.fileVersion(assetCode, locale)}"`;
    response.setHeader("ETag", etag);
    response.setHeader("Cache-Control", "private, no-cache");
    response.setHeader("Vary", "Cookie");
    if (ifNoneMatch === etag && range === undefined) {
      response.status(304);
      return undefined;
    }
    const parsedRange = parseRange(range);
    const opened = await this.learning.openFile(assetCode, parsedRange, locale);
    const length = opened.end - opened.start + 1;
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Accept-Ranges", "bytes");
    if (parsedRange !== null) {
      response.status(206);
      response.setHeader("Content-Range", `bytes ${opened.start}-${opened.end}/${opened.size}`);
    }
    return new StreamableFile(opened.stream, { type: opened.mime, length, disposition: "inline" });
  }

  @Post("progress")
  @UseGuards(LearnerSessionGuard)
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async progress(
    @Body() body: unknown,
    @Headers("x-content-locale") locale: string | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<AssetProgress> {
    await enforceRate(this.rateLimit, `learning-progress:${user.userId}`, PROGRESS_RATE_LIMIT);
    return this.learning.recordProgress(user, parseBody(progressSchema, body), parseContentLocale(locale));
  }

  private limit(user: AuthUser): Promise<void> {
    return enforceRate(this.rateLimit, `learning-read:${user.userId}`, LEARNING_READ_RATE_LIMIT);
  }
}
