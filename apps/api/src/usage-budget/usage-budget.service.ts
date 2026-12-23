import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  usageBudgets,
  type USAGE_BUDGET_SCOPES,
} from "../database/schema/index.js";
import { secondsUntil, windowBounds } from "../rate-limit/window.js";

export type UsageBudgetScope = (typeof USAGE_BUDGET_SCOPES)[number];

export interface UsageBudgetRule {
  scope: UsageBudgetScope;
  subject?: string;
  limit: number;
  windowSeconds: number;
}

export interface UsageBudgetResult {
  allowed: boolean;
  used: number;
  retryAfter: number;
}

@Injectable()
export class UsageBudgetService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async consume(
    rule: UsageBudgetRule,
    now: Date = new Date(),
  ): Promise<UsageBudgetResult> {
    const { start, end } = windowBounds(now, rule.windowSeconds);
    const [row] = await this.db
      .insert(usageBudgets)
      .values({
        scope: rule.scope,
        subject: rule.subject ?? "",
        windowStart: start,
        used: 1,
      })
      .onConflictDoUpdate({
        target: [
          usageBudgets.scope,
          usageBudgets.subject,
          usageBudgets.windowStart,
        ],
        set: { used: sql`${usageBudgets.used} + 1`, updatedAt: now },
      })
      .returning({ used: usageBudgets.used });

    const used = row?.used ?? 1;
    return {
      allowed: used <= rule.limit,
      used,
      retryAfter: secondsUntil(end, now),
    };
  }
}
