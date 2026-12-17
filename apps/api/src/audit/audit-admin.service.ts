import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gte, inArray, isNotNull, lt, notInArray, or, sql, type SQL } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { adminUsers, auditLogs } from "../database/schema/index.js";
import type { AuditQuery } from "./audit.schemas.js";
import { AUDIT_ACTION_LABELS, AUDIT_SCOPES, type AuditScopeKey } from "./audit-scopes.js";

export interface AuditActor {
  id: string;
  name: string;
  email: string;
}

export interface AuditItem {
  id: string;
  createdAt: string;
  actorType: string;
  actor: AuditActor | null;
  action: string;
  actionLabel: string;
  entityId: string | null;
  meta: Record<string, unknown>;
}

export interface AuditList {
  items: AuditItem[];
  total: number;
  actors: AuditActor[];
  actions: { value: string; label: string }[];
}

export function actionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

function scopeCondition(scope: AuditScopeKey): SQL {
  const definition = AUDIT_SCOPES[scope];
  const parts: SQL[] = [];
  if (definition.entities.length > 0) {
    const inEntities = inArray(auditLogs.entity, [...definition.entities]);
    parts.push(
      definition.excludeActions === undefined
        ? inEntities
        : and(inEntities, notInArray(auditLogs.action, [...definition.excludeActions])) ?? inEntities,
    );
  }
  if (definition.actions !== undefined && definition.actions.length > 0) {
    parts.push(inArray(auditLogs.action, [...definition.actions]));
  }
  return or(...parts) ?? sql`false`;
}

function dayStart(value: string): Date {
  return new Date(`${value}T00:00:00+07:00`);
}

@Injectable()
export class AuditAdminService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(query: AuditQuery): Promise<AuditList> {
    const base = scopeCondition(query.scope);
    const filters: SQL[] = [base];
    if (query.actorId !== undefined) {
      filters.push(eq(auditLogs.actorId, query.actorId));
    }
    if (query.action !== undefined) {
      filters.push(eq(auditLogs.action, query.action));
    }
    if (query.from !== undefined) {
      filters.push(gte(auditLogs.createdAt, dayStart(query.from)));
    }
    if (query.to !== undefined) {
      filters.push(lt(auditLogs.createdAt, new Date(dayStart(query.to).getTime() + 86_400_000)));
    }
    const where = and(...filters);
    const rows = await this.db
      .select({
        id: auditLogs.id,
        createdAt: auditLogs.createdAt,
        actorType: auditLogs.actorType,
        actorId: auditLogs.actorId,
        action: auditLogs.action,
        entityId: auditLogs.entityId,
        meta: auditLogs.meta,
        actorName: adminUsers.name,
        actorEmail: adminUsers.email,
      })
      .from(auditLogs)
      .leftJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
      .where(where)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(query.limit)
      .offset(query.offset);
    const [totalRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
      .where(where);
    const actorRows = await this.db
      .selectDistinct({ id: adminUsers.id, name: adminUsers.name, email: adminUsers.email })
      .from(auditLogs)
      .innerJoin(adminUsers, eq(adminUsers.id, auditLogs.actorId))
      .where(and(base, isNotNull(auditLogs.actorId)))
      .limit(200);
    const actionRows = await this.db
      .selectDistinct({ action: auditLogs.action })
      .from(auditLogs)
      .where(base);
    return {
      items: rows.map((row) => ({
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        actorType: row.actorType,
        actor:
          row.actorId !== null && row.actorName !== null && row.actorEmail !== null
            ? { id: row.actorId, name: row.actorName, email: row.actorEmail }
            : null,
        action: row.action,
        actionLabel: actionLabel(row.action),
        entityId: row.entityId,
        meta: row.meta,
      })),
      total: totalRow?.total ?? 0,
      actors: actorRows.sort((a, b) => a.name.localeCompare(b.name, "vi")),
      actions: actionRows
        .map((row) => ({ value: row.action, label: actionLabel(row.action) }))
        .sort((a, b) => a.label.localeCompare(b.label, "vi")),
    };
  }
}
