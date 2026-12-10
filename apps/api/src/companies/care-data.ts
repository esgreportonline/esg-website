import { sql } from "drizzle-orm";

export const isVerified = sql<boolean>`(companies.user_id is not null)`;

export const hasCareData = sql`(
  companies.care_status <> 'new'
  or companies.next_contact_at is not null
  or coalesce(btrim(companies.care_note), '') <> ''
  or companies.assigned_admin_id is not null
)`;

export const isRetentionHeld = sql<boolean>`(companies.retention_held_at is not null)`;

export const isAutoRemovable = sql`(not ${isVerified} and not ${hasCareData} and not ${isRetentionHeld})`;
