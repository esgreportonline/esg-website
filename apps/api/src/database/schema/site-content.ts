import { check, index, integer, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { createdAt, oneOf, updatedAt, uuidPk } from "./columns.js";
import {
  REFERENCE_GROUPS,
  REFERENCE_PLACEMENTS,
  type ReferenceGroup,
  type ReferencePlacement,
} from "./enums.js";
import { files } from "./files.js";

export const referenceStandards = pgTable(
  "reference_standards",
  {
    id: uuidPk(),
    code: text().notNull(),
    name: text().notNull(),
    subtitle: text().notNull().default(""),
    description: text().notNull().default(""),
    logoFileId: uuid().references(() => files.id, { onDelete: "set null" }),
    overview: text().notNull().default(""),
    scope: text().notNull().default(""),
    benefits: text().notNull().default(""),
    position: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("reference_standards_position_check", sql`${t.position} >= 0`),
    uniqueIndex("reference_standards_code_key").on(t.code),
    uniqueIndex("reference_standards_position_key").on(t.position),
    index("reference_standards_logo_file_id_idx").on(t.logoFileId),
  ],
);

export const referenceStandardLinks = pgTable(
  "reference_standard_links",
  {
    id: uuidPk(),
    standardId: uuid()
      .notNull()
      .references(() => referenceStandards.id, { onDelete: "cascade" }),
    label: text().notNull(),
    url: text().notNull(),
    position: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("reference_standard_links_position_check", sql`${t.position} >= 0`),
    uniqueIndex("reference_standard_links_standard_position_key").on(t.standardId, t.position),
  ],
);

export const referencePlacements = pgTable(
  "reference_placements",
  {
    placement: text().$type<ReferencePlacement>().notNull(),
    standardId: uuid()
      .notNull()
      .references(() => referenceStandards.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ name: "reference_placements_pkey", columns: [t.placement, t.standardId] }),
    check("reference_placements_placement_check", oneOf(t.placement, REFERENCE_PLACEMENTS)),
    check("reference_placements_position_check", sql`${t.position} >= 0`),
    uniqueIndex("reference_placements_placement_position_key").on(t.placement, t.position),
    index("reference_placements_standard_id_idx").on(t.standardId),
  ],
);

export const referenceGroupExtras = pgTable(
  "reference_group_extras",
  {
    groupCode: text().$type<ReferenceGroup>().primaryKey(),
    extra: text().notNull().default(""),
    updatedAt: updatedAt(),
  },
  (t) => [check("reference_group_extras_group_check", oneOf(t.groupCode, REFERENCE_GROUPS))],
);

export const featuredClientTabs = pgTable(
  "featured_client_tabs",
  {
    id: uuidPk(),
    code: text().notNull(),
    name: text().notNull(),
    position: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("featured_client_tabs_position_check", sql`${t.position} >= 0`),
    uniqueIndex("featured_client_tabs_code_key").on(t.code),
    uniqueIndex("featured_client_tabs_position_key").on(t.position),
  ],
);

export const featuredClientLogos = pgTable(
  "featured_client_logos",
  {
    id: uuidPk(),
    code: text().notNull(),
    tabId: uuid()
      .notNull()
      .references(() => featuredClientTabs.id, { onDelete: "cascade" }),
    fileId: uuid()
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    name: text().notNull(),
    position: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("featured_client_logos_position_check", sql`${t.position} >= 0`),
    uniqueIndex("featured_client_logos_code_key").on(t.code),
    uniqueIndex("featured_client_logos_tab_position_key").on(t.tabId, t.position),
    index("featured_client_logos_file_id_idx").on(t.fileId),
  ],
);
