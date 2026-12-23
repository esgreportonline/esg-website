import { Inject, Injectable } from "@nestjs/common";
import {
  EMPTY_REFERENCE_STANDARDS,
  flattenIssues,
  postImageId,
  postImagePath,
  referenceLogoIds,
  referenceStandardsInputSchema,
  type ReferenceStandardsInput,
} from "@esg/shared/node";
import { and, asc, inArray, isNull, sql } from "drizzle-orm";

import type { AdminIdentity } from "../admin/admin.types.js";
import { AuditService } from "../audit/audit.service.js";
import { AppError } from "../common/app-error.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  files,
  referenceGroupExtras,
  referencePlacements,
  referenceStandardLinks,
  referenceStandards,
  type Locale,
  type ReferenceGroup,
  type ReferencePlacement,
} from "../database/schema/index.js";
import { FilesService } from "../files/files.service.js";
import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { REFERENCE_STANDARDS_KEY } from "./reference-standards.constants.js";

export interface AdminReferenceStandards {
  config: ReferenceStandardsInput;
  updatedAt: string | null;
}

const GROUP_PLACEMENTS: Record<ReferenceGroup, ReferencePlacement> = {
  E: "group_e",
  S: "group_s",
  G: "group_g",
};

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
    const [standards, links, placements, extras] = await Promise.all([
      this.db.select().from(referenceStandards).orderBy(asc(referenceStandards.position)),
      this.db
        .select()
        .from(referenceStandardLinks)
        .orderBy(asc(referenceStandardLinks.standardId), asc(referenceStandardLinks.position)),
      this.db
        .select()
        .from(referencePlacements)
        .orderBy(asc(referencePlacements.placement), asc(referencePlacements.position)),
      this.db.select().from(referenceGroupExtras),
    ]);
    if (standards.length === 0 && extras.length === 0) {
      return { config: EMPTY_REFERENCE_STANDARDS, updatedAt: null };
    }
    const codeById = new Map(standards.map((standard) => [standard.id, standard.code]));
    const idsOf = (placement: ReferencePlacement): string[] =>
      placements
        .filter((row) => row.placement === placement)
        .flatMap((row) => codeById.get(row.standardId) ?? []);
    const extraOf = (group: ReferenceGroup): string => extras.find((row) => row.groupCode === group)?.extra ?? "";
    const updatedAt = [...extras.map((row) => row.updatedAt), ...standards.map((row) => row.updatedAt)].reduce<Date | null>(
      (latest, value) => (latest === null || value > latest ? value : latest),
      null,
    );
    return {
      config: {
        standards: standards.map((standard) => ({
          id: standard.code,
          name: standard.name,
          subtitle: standard.subtitle,
          description: standard.description,
          logoUrl: standard.logoFileId === null ? "" : postImagePath(standard.logoFileId),
          overview: standard.overview,
          scope: standard.scope,
          benefits: standard.benefits,
          links: links
            .filter((link) => link.standardId === standard.id)
            .map((link) => ({ label: link.label, url: link.url })),
        })),
        general: idsOf("general"),
        strip: idsOf("strip"),
        groups: {
          E: { ids: idsOf(GROUP_PLACEMENTS.E), extra: extraOf("E") },
          S: { ids: idsOf(GROUP_PLACEMENTS.S), extra: extraOf("S") },
          G: { ids: idsOf(GROUP_PLACEMENTS.G), extra: extraOf("G") },
        },
      },
      updatedAt: updatedAt === null ? null : updatedAt.toISOString(),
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
    const nextIds = [...new Set(referenceLogoIds(config))];
    await this.assertLogosExist(nextIds);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${REFERENCE_STANDARDS_KEY}))`);
      const before = await tx
        .select({ id: referenceStandards.logoFileId })
        .from(referenceStandards);
      const removed = before
        .flatMap((row) => (row.id === null ? [] : [row.id]))
        .filter((id) => !nextIds.includes(id));

      await tx.delete(referenceStandards);
      const rows =
        config.standards.length === 0
          ? []
          : await tx
              .insert(referenceStandards)
              .values(
                config.standards.map((standard, position) => ({
                  code: standard.id,
                  name: standard.name,
                  subtitle: standard.subtitle,
                  description: standard.description,
                  logoFileId: postImageId(standard.logoUrl),
                  overview: standard.overview,
                  scope: standard.scope,
                  benefits: standard.benefits,
                  position,
                })),
              )
              .returning({ id: referenceStandards.id, code: referenceStandards.code });
      const idByCode = new Map(rows.map((row) => [row.code, row.id]));

      const linkRows = config.standards.flatMap((standard) =>
        standard.links.map((link, position) => ({
          standardId: idByCode.get(standard.id) ?? "",
          label: link.label,
          url: link.url,
          position,
        })),
      );
      if (linkRows.length > 0) {
        await tx.insert(referenceStandardLinks).values(linkRows);
      }

      const lists: [ReferencePlacement, readonly string[]][] = [
        ["general", config.general],
        ["strip", config.strip],
        [GROUP_PLACEMENTS.E, config.groups.E.ids],
        [GROUP_PLACEMENTS.S, config.groups.S.ids],
        [GROUP_PLACEMENTS.G, config.groups.G.ids],
      ];
      const placementRows = lists.flatMap(([placement, ids]) =>
        ids.map((code, position) => ({ placement, standardId: idByCode.get(code) ?? "", position })),
      );
      if (placementRows.length > 0) {
        await tx.insert(referencePlacements).values(placementRows);
      }

      await tx
        .insert(referenceGroupExtras)
        .values((["E", "S", "G"] as const).map((groupCode) => ({ groupCode, extra: config.groups[groupCode].extra })))
        .onConflictDoUpdate({
          target: referenceGroupExtras.groupCode,
          set: { extra: sql`excluded.extra`, updatedAt: new Date() },
        });

      await this.files.markReferenced(tx, nextIds);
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

  private async assertLogosExist(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const found = await this.db
      .select({ id: files.id })
      .from(files)
      .where(and(inArray(files.id, [...ids]), isNull(files.deletedAt)));
    if (found.length !== ids.length) {
      throw new AppError(400, "invalid_reference_standards", "Có logo không còn tồn tại. Vui lòng tải lại logo.");
    }
  }
}
