import { sql } from "drizzle-orm";

export const hasCareData = sql`(
  companies.care_status <> 'new'
  or companies.next_contact_at is not null
  or coalesce(btrim(companies.care_note), '') <> ''
  or companies.assigned_admin_id is not null
)`;
