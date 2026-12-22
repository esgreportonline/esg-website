import { Inject, Injectable } from "@nestjs/common";
import {
  collectFeaturedClientTexts,
  collectReferenceTexts,
  featuredClientsInputSchema,
  referenceStandardsInputSchema,
  sanitizeRichDoc,
  statItemSchema,
} from "@esg/shared/node";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  learningAssets,
  learningQuestions,
  learningPracticeReviews,
  learningReleases,
  posts,
  questionBanks,
  siteStats,
} from "../database/schema/index.js";
import { collectReleaseTexts } from "../learning/learning-texts.js";
import { loadBankRecords } from "../question-bank/load-bank-records.js";
import { buildSurveyContent } from "../question-bank/survey-bank.builder.js";
import { FEATURED_CLIENTS_KEY } from "../featured-clients/featured-clients.constants.js";
import { REFERENCE_STANDARDS_KEY } from "../reference-standards/reference-standards.constants.js";
import { ACHIEVEMENT_STATS_KEY } from "../stats/stats.constants.js";
import { uniqueTranslatable } from "./hash.js";
import { collectRichTexts } from "./rich-texts.js";
import { collectSurveyContentTexts } from "./survey-texts.js";

export interface ContentTexts {
  live: string[];
  all: string[];
  hasBank: boolean;
}

const statsSchema = z.array(statItemSchema);

@Injectable()
export class ContentSourcesService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async collect(): Promise<ContentTexts> {
    const survey = await this.surveyTexts();
    const live: string[] = [...survey];
    const all: string[] = [...survey];

    const rows = await this.db
      .select({
        title: posts.title,
        excerpt: posts.excerpt,
        body: posts.body,
        status: posts.status,
      })
      .from(posts)
      .where(eq(posts.locale, "vi"));
    for (const row of rows) {
      const texts = [row.title, row.excerpt ?? "", ...collectRichTexts(sanitizeRichDoc(row.body))];
      for (const text of texts) {
        all.push(text);
        if (row.status === "published") {
          live.push(text);
        }
      }
    }

    for (const label of await this.statLabels()) {
      live.push(label);
      all.push(label);
    }

    for (const text of await this.referenceTexts()) {
      live.push(text);
      all.push(text);
    }

    for (const text of await this.featuredClientTexts()) {
      live.push(text);
      all.push(text);
    }

    for (const text of await this.learningTexts()) {
      live.push(text);
      all.push(text);
    }

    return {
      live: uniqueTranslatable(live),
      all: uniqueTranslatable(all),
      hasBank: survey.length > 0,
    };
  }

  private async surveyTexts(): Promise<string[]> {
    const [bank] = await this.db
      .select({ id: questionBanks.id })
      .from(questionBanks)
      .where(eq(questionBanks.status, "published"));
    if (bank === undefined) {
      return [];
    }
    const records = await loadBankRecords(this.db, bank.id, "vi");
    return collectSurveyContentTexts(buildSurveyContent(records));
  }

  private async learningTexts(): Promise<string[]> {
    const releases = await this.db
      .select({ id: learningReleases.id, config: learningReleases.config })
      .from(learningReleases)
      .where(inArray(learningReleases.status, ["published", "draft"]));
    const texts: string[] = [];
    for (const release of releases) {
      const questions = await this.db
        .select({
          prompt: learningQuestions.prompt,
          topic: learningQuestions.topic,
          options: learningQuestions.options,
        })
        .from(learningQuestions)
        .where(eq(learningQuestions.releaseId, release.id));
      const assets = await this.db
        .select({ title: learningAssets.title, description: learningAssets.description })
        .from(learningAssets)
        .where(eq(learningAssets.releaseId, release.id));
      texts.push(...collectReleaseTexts({ questions, assets, practiceTasks: release.config.practiceTasks ?? [] }));
    }
    const reviews = await this.db.select({ comment: learningPracticeReviews.comment }).from(learningPracticeReviews);
    for (const review of reviews) {
      const comment = review.comment.trim();
      if (comment !== "") {
        texts.push(comment);
      }
    }
    return texts;
  }

  private async referenceTexts(): Promise<string[]> {
    const [row] = await this.db
      .select({ value: siteStats.value })
      .from(siteStats)
      .where(eq(siteStats.key, REFERENCE_STANDARDS_KEY))
      .limit(1);
    const parsed = referenceStandardsInputSchema.safeParse(row?.value);
    return parsed.success ? collectReferenceTexts(parsed.data) : [];
  }

  private async featuredClientTexts(): Promise<string[]> {
    const [row] = await this.db
      .select({ value: siteStats.value })
      .from(siteStats)
      .where(eq(siteStats.key, FEATURED_CLIENTS_KEY))
      .limit(1);
    const parsed = featuredClientsInputSchema.safeParse(row?.value);
    return parsed.success ? collectFeaturedClientTexts(parsed.data) : [];
  }

  private async statLabels(): Promise<string[]> {
    const [row] = await this.db
      .select({ value: siteStats.value })
      .from(siteStats)
      .where(eq(siteStats.key, ACHIEVEMENT_STATS_KEY))
      .limit(1);
    const parsed = statsSchema.safeParse(row?.value);
    return parsed.success ? parsed.data.map((item) => item.label) : [];
  }
}
