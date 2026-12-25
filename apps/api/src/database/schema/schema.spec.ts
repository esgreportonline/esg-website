import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import * as schema from "./index.js";

function listTableNames(): string[] {
  return Object.values<unknown>(schema)
    .filter((value): value is PgTable => is(value, PgTable))
    .map((table) => getTableName(table));
}

const EXPECTED_TABLES = [
  "achievement_stats",
  "admin_sessions",
  "admin_users",
  "audit_logs",
  "companies",
  "consents",
  "email_outbox",
  "evidence_files",
  "evidence_reviews",
  "featured_client_logos",
  "featured_client_settings",
  "featured_client_tabs",
  "feedbacks",
  "files",
  "inquiries",
  "inquiry_notes",
  "job_runs",
  "learning_asset_files",
  "learning_asset_progress",
  "learning_assets",
  "learning_attempts",
  "learning_credential_counters",
  "learning_credentials",
  "learning_enrollments",
  "learning_exam_matrix",
  "learning_practice_criteria",
  "learning_practice_files",
  "learning_practice_reviews",
  "learning_practice_submissions",
  "learning_practice_tasks",
  "learning_questions",
  "learning_release_mandatory_videos",
  "learning_release_open_levels",
  "learning_releases",
  "otp_challenges",
  "post_categories",
  "post_files",
  "post_likes",
  "posts",
  "press_items",
  "question_banks",
  "question_groups",
  "question_route_tags",
  "question_texts",
  "questions",
  "rate_limits",
  "reference_group_extras",
  "reference_placements",
  "reference_standard_links",
  "reference_standards",
  "report_drafts",
  "report_exports",
  "reports",
  "settings",
  "translations",
  "usage_budgets",
  "user_sessions",
  "users",
];

describe("schema Drizzle", () => {
  it("khai báo đủ các bảng theo backend-database.md", () => {
    expect(listTableNames().sort()).toEqual(EXPECTED_TABLES);
  });

  it("chưa tạo upload_sessions", () => {
    expect(listTableNames()).not.toContain("upload_sessions");
  });

  it("trạng thái yêu cầu tư vấn khớp 9 giá trị của Sheet", () => {
    expect(schema.INQUIRY_STATUSES).toEqual([
      "new",
      "contacting",
      "awaiting_customer",
      "scheduled",
      "quoted",
      "in_progress",
      "done",
      "declined",
      "invalid",
    ]);
    expect(schema.INQUIRY_PRIORITIES).toEqual(["normal", "high", "urgent"]);
  });
});
