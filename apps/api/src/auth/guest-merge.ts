import { sql } from "drizzle-orm";

import type { Database } from "../database/client.js";

export type AuthTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function mergeGuestIntoUser(tx: AuthTransaction, guestId: string, userId: string): Promise<void> {
  await tx.execute(sql`
    delete from learning_enrollments e
    using learning_enrollments g
    where e.user_id = ${userId} and g.user_id = ${guestId}
      and e.level = g.level and e.industry = g.industry
      and exists (
        select 1 from learning_credentials c
        where c.user_id = ${guestId} and c.level = g.level and c.industry = g.industry and c.status = 'issued'
      )
      and not exists (
        select 1 from learning_credentials c
        where c.user_id = ${userId} and c.level = g.level and c.industry = g.industry and c.status = 'issued'
      )
  `);
  await tx.execute(sql`
    delete from learning_enrollments g
    using learning_enrollments e
    where g.user_id = ${guestId} and e.user_id = ${userId}
      and e.level = g.level and e.industry = g.industry
  `);
  await tx.execute(sql`update learning_enrollments set user_id = ${userId} where user_id = ${guestId}`);
  await tx.execute(sql`update learning_attempts set user_id = ${userId} where user_id = ${guestId}`);
  await tx.execute(sql`update learning_practice_submissions set user_id = ${userId} where user_id = ${guestId}`);
  await tx.execute(sql`
    update learning_credentials g set user_id = ${userId}
    where g.user_id = ${guestId}
      and not (
        g.status = 'issued' and exists (
          select 1 from learning_credentials c
          where c.user_id = ${userId} and c.level = g.level and c.industry = g.industry and c.status = 'issued'
        )
      )
  `);
  await tx.execute(sql`
    delete from learning_asset_progress g
    using learning_asset_progress e
    where g.user_id = ${guestId} and e.user_id = ${userId}
      and e.asset_code = g.asset_code and e.asset_version = g.asset_version
  `);
  await tx.execute(sql`update learning_asset_progress set user_id = ${userId} where user_id = ${guestId}`);
  await tx.execute(sql`update files set owner_user_id = ${userId} where owner_user_id = ${guestId}`);
}
