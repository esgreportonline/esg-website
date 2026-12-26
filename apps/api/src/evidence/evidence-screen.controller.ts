import {
  Body,
  Controller,
  Header,
  HttpCode,
  Inject,
  Post,
  Req,
  UploadedFiles,
  UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";

import { AppError } from "../common/app-error.js";
import { clientIp } from "../common/client-ip.js";
import { enforceRate } from "../common/enforce-rate.js";
import { parseBody } from "../common/parse-body.js";
import {
  firstFile,
  type UploadedFiles as UploadedFileMap,
} from "../common/uploads.js";
import { FILE_RULES } from "../files/file-rules.js";
import { RateLimitService } from "../rate-limit/rate-limit.service.js";
import {
  EVIDENCE_SCREEN_RATE_LIMIT,
  EVIDENCE_SCREEN_START_RATE_LIMIT,
} from "./evidence.constants.js";
import {
  screenFieldsSchema,
  screenFinishSchema,
  screenStartSchema,
} from "./evidence.schemas.js";
import {
  EvidenceScreenService,
  type ScreenResult,
  type ScreenStart,
} from "./evidence-screen.service.js";

@Controller("evidence/screen")
export class EvidenceScreenController {
  constructor(
    @Inject(EvidenceScreenService)
    private readonly screening: EvidenceScreenService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Post("start")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async start(
    @Body() body: unknown,
    @Req() request: Request,
  ): Promise<ScreenStart> {
    const ip = clientIp(request);
    await enforceRate(
      this.rateLimit,
      `evidence-screen-start:${ip}`,
      EVIDENCE_SCREEN_START_RATE_LIMIT,
    );
    const { count } = parseBody(screenStartSchema, body);
    return this.screening.start(ip, count);
  }

  @Post()
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(
    FileFieldsInterceptor([{ name: "file", maxCount: 1 }], {
      limits: {
        fileSize: FILE_RULES.evidence.maxBytes + 1,
        files: 1,
        fields: 4,
        fieldSize: 1000,
      },
    }),
  )
  async screen(
    @Body() body: unknown,
    @UploadedFiles() files: UploadedFileMap | undefined,
    @Req() request: Request,
  ): Promise<ScreenResult> {
    const ip = clientIp(request);
    await enforceRate(
      this.rateLimit,
      `evidence-screen:${ip}`,
      EVIDENCE_SCREEN_RATE_LIMIT,
    );
    const fields = parseBody(screenFieldsSchema, body);
    const file = firstFile(files, "file");
    if (file === null) {
      throw new AppError(
        400,
        "invalid_file",
        "Vui lòng chọn một tệp minh chứng.",
      );
    }
    return this.screening.screen(ip, { ...fields, file });
  }

  @Post("finish")
  @HttpCode(204)
  async finish(@Body() body: unknown, @Req() request: Request): Promise<void> {
    const { ticket } = parseBody(screenFinishSchema, body);
    await this.screening.finish(clientIp(request), ticket);
  }
}
