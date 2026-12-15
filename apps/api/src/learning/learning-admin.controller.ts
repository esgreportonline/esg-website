import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UploadedFiles as Uploads,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";

import { AdminSessionGuard, CurrentAdmin, Roles } from "../admin/admin-session.guard.js";
import { uuidParamSchema } from "../admin/admin.schemas.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { AppError } from "../common/app-error.js";
import { clientIp } from "../common/client-ip.js";
import { parseBody } from "../common/parse-body.js";
import { firstFile, type UploadedFiles } from "../common/uploads.js";
import { FILE_RULES } from "../files/file-rules.js";
import { LEARNING_IMPORT_MAX_BYTES } from "./learning.constants.js";
import { assetCodeSchema, importReleaseSchema } from "./learning.schemas.js";
import {
  LearningAdminService,
  type ImportOutcome,
  type ReleaseDetail,
  type ReleaseSummary,
} from "./learning-admin.service.js";

@Controller("admin/learning/releases")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class LearningAdminController {
  constructor(@Inject(LearningAdminService) private readonly service: LearningAdminService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(): Promise<{ releases: ReleaseSummary[] }> {
    return this.service.list();
  }

  @Post("import")
  @HttpCode(200)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: "file", maxCount: 1 }], {
      limits: { fileSize: LEARNING_IMPORT_MAX_BYTES, files: 1 },
    }),
  )
  import(
    @Uploads() files: UploadedFiles | undefined,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<ImportOutcome> {
    const file = firstFile(files, "file");
    if (file === null) {
      throw new AppError(400, "invalid_file", "Hãy chọn file Excel (.xlsx) để nhập.");
    }
    const input = parseBody(importReleaseSchema, body ?? {});
    return this.service.importFile(file.buffer, input, admin, clientIp(request));
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  detail(@Param("id") id: string): Promise<ReleaseDetail> {
    return this.service.detail(parseBody(uuidParamSchema, id));
  }

  @Post(":id/assets/:code/file")
  @HttpCode(200)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: "file", maxCount: 1 }], {
      limits: { fileSize: FILE_RULES.learning_media.maxBytes + 1, files: 1, fields: 2 },
    }),
  )
  upload(
    @Param("id") id: string,
    @Param("code") code: string,
    @Uploads() files: UploadedFiles | undefined,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<{ hasFile: true; mime: string; size: number }> {
    const file = firstFile(files, "file");
    if (file === null) {
      throw new AppError(400, "invalid_file", "Hãy chọn tệp ảnh hoặc video.");
    }
    return this.service.uploadAsset(
      parseBody(uuidParamSchema, id),
      parseBody(assetCodeSchema, code),
      file,
      admin,
      clientIp(request),
    );
  }

  @Post(":id/publish")
  @HttpCode(200)
  publish(
    @Param("id") id: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<{ version: string }> {
    return this.service.publish(parseBody(uuidParamSchema, id), admin, clientIp(request));
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @Param("id") id: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.service.removeDraft(parseBody(uuidParamSchema, id), admin, clientIp(request));
  }
}
