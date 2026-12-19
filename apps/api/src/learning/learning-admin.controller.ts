import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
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
import { AppError } from "../common/app-error.js";
import { clientIp } from "../common/client-ip.js";
import { parseBody } from "../common/parse-body.js";
import { firstFile, type UploadedFiles } from "../common/uploads.js";
import { FILE_RULES } from "../files/file-rules.js";
import type { AdminTranslationList } from "../translation/translation-admin.service.js";
import { adminTranslationsQuerySchema } from "../translation/translation.schemas.js";
import { TranslationService } from "../translation/translation.service.js";
import { LEARNING_IMPORT_MAX_BYTES } from "./learning.constants.js";
import {
  assetCodeSchema,
  assetLocaleBodySchema,
  assetLocaleSchema,
  bulkQuestionsSchema,
  cloneReleaseSchema,
  createAssetSchema,
  createQuestionSchema,
  importReleaseSchema,
  practiceCodeSchema,
  practiceTaskSchema,
  questionCodeSchema,
  questionListSchema,
  updateAssetSchema,
  updateConfigSchema,
  updateQuestionSchema,
} from "./learning.schemas.js";
import {
  LearningContentService,
  type QuestionSaveResult,
  type QuestionView,
} from "./learning-content.service.js";
import {
  LearningAdminService,
  type ImportOutcome,
  type ReleaseConfigView,
  type ReleaseDetail,
  type ReleaseSummary,
} from "./learning-admin.service.js";
import type { PracticeTask } from "../database/schema/index.js";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function workbook(file: { buffer: Buffer; fileName: string }, response: Response): StreamableFile {
  response.setHeader("Cache-Control", "private, no-store");
  return new StreamableFile(file.buffer, {
    type: XLSX_TYPE,
    length: file.buffer.length,
    disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  });
}

@Controller("admin/learning/releases")
@UseGuards(AdminSessionGuard)
@Roles("content")
export class LearningAdminController {
  constructor(
    @Inject(LearningAdminService) private readonly service: LearningAdminService,
    @Inject(LearningContentService) private readonly content: LearningContentService,
    @Inject(TranslationService) private readonly translation: TranslationService,
  ) {}

  @Get(":id/translations")
  @Header("Cache-Control", "private, no-store")
  async translations(
    @Param("id") id: string,
    @Query() query: unknown,
  ): Promise<AdminTranslationList & { configured: boolean }> {
    const result = await this.service.translations(
      parseBody(uuidParamSchema, id),
      parseBody(adminTranslationsQuerySchema, query),
    );
    return { ...result, configured: this.translation.configured };
  }

  @Get("template")
  async template(@Res({ passthrough: true }) response: Response): Promise<StreamableFile> {
    return workbook(await this.content.template(), response);
  }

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

  @Get(":id/export")
  async exportRelease(
    @Param("id") id: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return workbook(await this.content.exportRelease(parseBody(uuidParamSchema, id)), response);
  }

  @Post(":id/clone")
  @HttpCode(200)
  clone(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<{ id: string; version: string }> {
    return this.content.cloneToDraft(
      parseBody(uuidParamSchema, id),
      parseBody(cloneReleaseSchema, body ?? {}),
      admin,
      clientIp(request),
    );
  }

  @Get(":id/questions")
  @Header("Cache-Control", "private, no-store")
  questions(@Param("id") id: string, @Query() query: unknown): Promise<{ questions: QuestionView[] }> {
    return this.content.listQuestions(parseBody(uuidParamSchema, id), parseBody(questionListSchema, query));
  }

  @Post(":id/questions")
  @HttpCode(200)
  createQuestion(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<QuestionSaveResult> {
    return this.content.createQuestion(
      parseBody(uuidParamSchema, id),
      parseBody(createQuestionSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Post(":id/questions/bulk")
  @HttpCode(200)
  bulkQuestions(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<{ updated: number }> {
    return this.content.bulkQuestions(
      parseBody(uuidParamSchema, id),
      parseBody(bulkQuestionsSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Patch(":id/questions/:code")
  updateQuestion(
    @Param("id") id: string,
    @Param("code") code: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<QuestionSaveResult> {
    return this.content.updateQuestion(
      parseBody(uuidParamSchema, id),
      parseBody(questionCodeSchema, code),
      parseBody(updateQuestionSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Delete(":id/questions/:code")
  @HttpCode(204)
  deleteQuestion(
    @Param("id") id: string,
    @Param("code") code: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.content.deleteQuestion(
      parseBody(uuidParamSchema, id),
      parseBody(questionCodeSchema, code),
      admin,
      clientIp(request),
    );
  }

  @Post(":id/assets")
  @HttpCode(200)
  createAsset(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.content.createAsset(parseBody(uuidParamSchema, id), parseBody(createAssetSchema, body), admin, clientIp(request));
  }

  @Patch(":id/assets/:code")
  updateAsset(
    @Param("id") id: string,
    @Param("code") code: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.content.updateAsset(
      parseBody(uuidParamSchema, id),
      parseBody(assetCodeSchema, code),
      parseBody(updateAssetSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Delete(":id/assets/:code")
  @HttpCode(204)
  deleteAsset(
    @Param("id") id: string,
    @Param("code") code: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.content.deleteAsset(
      parseBody(uuidParamSchema, id),
      parseBody(assetCodeSchema, code),
      admin,
      clientIp(request),
    );
  }

  @Patch(":id/config")
  updateConfig(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<ReleaseConfigView> {
    return this.content.updateConfig(parseBody(uuidParamSchema, id), parseBody(updateConfigSchema, body), admin, clientIp(request));
  }

  @Put(":id/practice/:code")
  savePractice(
    @Param("id") id: string,
    @Param("code") code: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<PracticeTask> {
    return this.content.savePractice(
      parseBody(uuidParamSchema, id),
      parseBody(practiceCodeSchema, code),
      parseBody(practiceTaskSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Delete(":id/practice/:code")
  @HttpCode(204)
  deletePractice(
    @Param("id") id: string,
    @Param("code") code: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.content.deletePractice(
      parseBody(uuidParamSchema, id),
      parseBody(practiceCodeSchema, code),
      admin,
      clientIp(request),
    );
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

  @Post(":id/assets/:code/file/:locale")
  @HttpCode(200)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: "file", maxCount: 1 }], {
      limits: { fileSize: FILE_RULES.learning_media.maxBytes + 1, files: 1, fields: 2 },
    }),
  )
  uploadLocale(
    @Param("id") id: string,
    @Param("code") code: string,
    @Param("locale") locale: string,
    @Body() body: unknown,
    @Uploads() files: UploadedFiles | undefined,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ) {
    const file = firstFile(files, "file");
    if (file === null) {
      throw new AppError(400, "invalid_file", "Hãy chọn tệp ảnh hoặc video.");
    }
    return this.service.uploadAssetLocale(
      parseBody(uuidParamSchema, id),
      parseBody(assetCodeSchema, code),
      parseBody(assetLocaleSchema, locale),
      file,
      parseBody(assetLocaleBodySchema, body ?? {}).durationSeconds,
      admin,
      clientIp(request),
    );
  }

  @Delete(":id/assets/:code/file/:locale")
  @HttpCode(204)
  removeLocale(
    @Param("id") id: string,
    @Param("code") code: string,
    @Param("locale") locale: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ): Promise<void> {
    return this.service.removeAssetLocale(
      parseBody(uuidParamSchema, id),
      parseBody(assetCodeSchema, code),
      parseBody(assetLocaleSchema, locale),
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
