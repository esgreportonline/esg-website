import { sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

const PHONE_QUERY = /^[0-9+()\-.\s]+$/;

export function phoneMatch(column: PgColumn, query: string): SQL | undefined {
  const digits = PHONE_QUERY.test(query) ? query.replace(/\D/g, "") : "";
  return digits === "" ? undefined : sql`regexp_replace(${column}, '[^0-9]', '', 'g') like ${`%${digits}%`}`;
}
