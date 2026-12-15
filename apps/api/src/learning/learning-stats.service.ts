import { Inject, Injectable } from "@nestjs/common";
import { sql, type SQL } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import { LEVEL_NAMES } from "./learning.constants.js";

export interface LevelStats {
  level: number;
  levelName: string;
  enrollments: number;
  attempts: number;
  passedTheory: number;
  passRate: number | null;
  averageScore: number | null;
  issued: number;
  revoked: number;
}

export interface LearningStats {
  generatedAt: string;
  levels: LevelStats[];
  practice: {
    submitted: number;
    revision: number;
    approved: number;
    rejected: number;
    averageReviewHours: number | null;
    oldestWaitingAt: string | null;
  };
  issuedByDay: { day: string; total: number }[];
}

interface CountRow extends Record<string, unknown> {
  level: number;
  total: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

@Injectable()
export class LearningStatsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  private async run<T extends Record<string, unknown>>(query: SQL): Promise<T[]> {
    const result = await this.db.execute<T>(query);
    return result.rows as T[];
  }

  async stats(): Promise<LearningStats> {
    const enrollments = await this.run<CountRow>(
      sql`select level, count(*)::int as total from learning_enrollments group by level`,
    );
    const attempts = await this.run<
      Record<string, unknown> & { level: number; total: number; passed: number; avg: number | null }
    >(
      sql`select level, count(*)::int as total,
            count(*) filter (where passed_theory)::int as passed,
            avg(score_total) as avg
          from learning_attempts where status = 'submitted' group by level`,
    );
    const credentials = await this.run<
      Record<string, unknown> & { level: number; issued: number; revoked: number }
    >(
      sql`select level,
            count(*) filter (where status = 'issued')::int as issued,
            count(*) filter (where status = 'revoked')::int as revoked
          from learning_credentials group by level`,
    );
    const practice = await this.run<
      Record<string, unknown> & { status: string; total: number }
    >(sql`select status, count(*)::int as total from learning_practice_submissions group by status`);
    const turnaround = await this.run<
      Record<string, unknown> & { hours: number | null; oldest: Date | string | null }
    >(
      sql`select
            (select avg(extract(epoch from (r.created_at - s.submitted_at)) / 3600)
               from learning_practice_reviews r join learning_practice_submissions s on s.id = r.submission_id) as hours,
            (select min(submitted_at) from learning_practice_submissions where status = 'submitted') as oldest`,
    );
    const days = await this.run<Record<string, unknown> & { day: string; total: number }>(
      sql`select to_char(issued_at at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') as day, count(*)::int as total
          from learning_credentials
          where issued_at > now() - interval '30 days'
          group by 1 order by 1`,
    );
    const levels: LevelStats[] = [1, 2, 3, 4, 5].map((level) => {
      const attempt = attempts.find((row) => row.level === level);
      const credential = credentials.find((row) => row.level === level);
      const total = attempt?.total ?? 0;
      return {
        level,
        levelName: LEVEL_NAMES[level] ?? "",
        enrollments: enrollments.find((row) => row.level === level)?.total ?? 0,
        attempts: total,
        passedTheory: attempt?.passed ?? 0,
        passRate: total === 0 ? null : round1(((attempt?.passed ?? 0) / total) * 100),
        averageScore: attempt?.avg === null || attempt?.avg === undefined ? null : round1(Number(attempt.avg)),
        issued: credential?.issued ?? 0,
        revoked: credential?.revoked ?? 0,
      };
    });
    const count = (status: string): number => practice.find((row) => row.status === status)?.total ?? 0;
    const meta = turnaround[0];
    const oldest = meta?.oldest ?? null;
    return {
      generatedAt: new Date().toISOString(),
      levels,
      practice: {
        submitted: count("submitted"),
        revision: count("revision"),
        approved: count("approved"),
        rejected: count("rejected"),
        averageReviewHours: meta?.hours === null || meta?.hours === undefined ? null : round1(Number(meta.hours)),
        oldestWaitingAt: oldest === null ? null : new Date(oldest).toISOString(),
      },
      issuedByDay: days.map((row) => ({ day: row.day, total: row.total })),
    };
  }
}
