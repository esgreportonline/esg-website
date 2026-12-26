import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { uuidParamSchema } from "../admin/admin.schemas.js";
import {
  AdminSessionGuard,
  CurrentAdmin,
  Roles,
} from "../admin/admin-session.guard.js";
import type { AdminIdentity } from "../admin/admin.types.js";
import { clientIp } from "../common/client-ip.js";
import { parseBody } from "../common/parse-body.js";
import { attachmentDisposition } from "../reports/download-name.js";
import { AdminEvidenceService } from "./admin-evidence.service.js";
import {
  listAdminEvidenceQuerySchema,
  overrideEvidenceSchema,
} from "./admin-evidence.schemas.js";

@Controller("admin/evidence")
@UseGuards(AdminSessionGuard)
@Roles("ops")
export class AdminEvidenceController {
  constructor(
    @Inject(AdminEvidenceService)
    private readonly evidence: AdminEvidenceService,
  ) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown) {
    return this.evidence.list(parseBody(listAdminEvidenceQuerySchema, query));
  }

  @Put(":id/override")
  @Header("Cache-Control", "private, no-store")
  override(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
  ) {
    return this.evidence.override(
      parseBody(uuidParamSchema, id),
      parseBody(overrideEvidenceSchema, body),
      admin,
      clientIp(request),
    );
  }

  @Get(":id/file")
  async download(
    @Param("id") id: string,
    @CurrentAdmin() admin: AdminIdentity,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.evidence.open(
      parseBody(uuidParamSchema, id),
      admin,
      clientIp(request),
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    return new StreamableFile(file.stream, {
      type: file.mime,
      length: file.size,
      disposition: attachmentDisposition(file.originalName ?? "minh-chung"),
    });
  }
}
