import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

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

class ReservationRefused extends Error {}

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

  async reserve(
    rules: readonly UsageBudgetRule[],
    amount: number,
    now: Date = new Date(),
  ): Promise<boolean> {
    if (amount <= 0) {
      return true;
    }
    if (rules.some((rule) => amount > rule.limit)) {
      return false;
    }
    try {
      await this.db.transaction(async (tx) => {
        for (const rule of rules) {
          const { start } = windowBounds(now, rule.windowSeconds);
          const rows = await tx
            .insert(usageBudgets)
            .values({
              scope: rule.scope,
              subject: rule.subject ?? "",
              windowStart: start,
              used: amount,
            })
            .onConflictDoUpdate({
              target: [
                usageBudgets.scope,
                usageBudgets.subject,
                usageBudgets.windowStart,
              ],
              set: { used: sql`${usageBudgets.used} + ${amount}`, updatedAt: now },
              setWhere: sql`${usageBudgets.used} + ${amount} <= ${rule.limit}`,
            })
            .returning({ used: usageBudgets.used });
          if (rows.length === 0) {
            throw new ReservationRefused();
          }
        }
      });
      return true;
    } catch (error) {
      if (error instanceof ReservationRefused) {
        return false;
      }
      throw error;
    }
  }

  async release(
    rules: readonly UsageBudgetRule[],
    amount: number,
    now: Date = new Date(),
  ): Promise<void> {
    if (amount <= 0) {
      return;
    }
    for (const rule of rules) {
      const { start } = windowBounds(now, rule.windowSeconds);
      await this.db
        .update(usageBudgets)
        .set({ used: sql`greatest(${usageBudgets.used} - ${amount}, 0)`, updatedAt: now })
        .where(
          and(
            eq(usageBudgets.scope, rule.scope),
            eq(usageBudgets.subject, rule.subject ?? ""),
            eq(usageBudgets.windowStart, start),
          ),
        );
    }
  }
}
