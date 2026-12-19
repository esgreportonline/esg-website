import { Inject, Injectable } from "@nestjs/common";
import {
  EMPTY_REFERENCE_STANDARDS,
  flattenIssues,
  referenceLogoIds,
  referenceStandardsInputSchema,
  type ReferenceStandardsInput,
} from "@esg/shared/node";
import { eq } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { siteStats, type Locale } from "../database/schema/index.js";
import { FilesService } from "../files/files.service.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { REFERENCE_STANDARDS_KEY } from "./reference-standards.constants.js";

export interface AdminReferenceStandards {
  config: ReferenceStandardsInput;
  updatedAt: string | null;
}

@Injectable()
export class ReferenceStandardsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async read(locale: Locale): Promise<ReferenceStandardsInput> {
    const { config } = await this.current();
    if (locale === "vi") {
      return config;
    }
    const texts = new Set<string>();
    for (const standard of config.standards) {
      for (const text of [standard.subtitle, standard.description, standard.overview, standard.scope, standard.benefits]) {
        texts.add(text);
      }
      for (const link of standard.links) {
        texts.add(link.label);
      }
    }
    for (const code of ["E", "S", "G"] as const) {
      texts.add(config.groups[code].extra);
    }
    const map = await this.memory.lookup(locale, [...texts].filter((text) => text !== ""));
    const tr = (text: string): string => map.get(text) ?? text;
    return {
      ...config,
      standards: config.standards.map((standard) => ({
        ...standard,
        subtitle: tr(standard.subtitle),
        description: tr(standard.description),
        overview: tr(standard.overview),
        scope: tr(standard.scope),
        benefits: tr(standard.benefits),
        links: standard.links.map((link) => ({ ...link, label: tr(link.label) })),
      })),
      groups: {
        E: { ...config.groups.E, extra: tr(config.groups.E.extra) },
        S: { ...config.groups.S, extra: tr(config.groups.S.extra) },
        G: { ...config.groups.G, extra: tr(config.groups.G.extra) },
      },
    };
  }

  async current(): Promise<AdminReferenceStandards> {
    const [row] = await this.db
      .select({ value: siteStats.value, updatedAt: siteStats.updatedAt })
      .from(siteStats)
      .where(eq(siteStats.key, REFERENCE_STANDARDS_KEY))
      .limit(1);
    if (row === undefined) {
      return { config: EMPTY_REFERENCE_STANDARDS, updatedAt: null };
    }
    const parsed = referenceStandardsInputSchema.safeParse(row.value);
    return {
      config: parsed.success ? parsed.data : EMPTY_REFERENCE_STANDARDS,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async save(raw: unknown, actor: AdminIdentity, ip: string): Promise<AdminReferenceStandards> {
    const parsed = referenceStandardsInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "invalid_reference_standards",
        "Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các mục được đánh dấu.",
        { fields: flattenIssues(parsed.error) },
      );
    }
    const config = parsed.data;
    const previous = await this.current();
    const nextIds = new Set(referenceLogoIds(config));
    const removed = referenceLogoIds(previous.config).filter((id) => !nextIds.has(id));
    await this.db.transaction(async (tx) => {
      await tx
        .insert(siteStats)
        .values({ key: REFERENCE_STANDARDS_KEY, value: config })
        .onConflictDoUpdate({ target: siteStats.key, set: { value: config, updatedAt: new Date() } });
      await this.files.markReferenced(tx, [...nextIds]);
      await this.files.markDeleted(tx, removed);
      await this.audit.record(
        {
          actorType: "admin",
          actorId: actor.adminId,
          action: "reference_standards.update",
          entity: "reference_standards",
          entityId: REFERENCE_STANDARDS_KEY,
          meta: { standards: config.standards.length },
          ip,
        },
        tx,
      );
    });
    return this.current();
  }
}
