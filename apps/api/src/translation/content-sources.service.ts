import { Inject, Injectable } from "@nestjs/common";
import {
  sanitizeRichDoc,
} from "@esg/shared/node";
import { asc, eq, inArray } from "drizzle-orm";

import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  achievementStats,
  featuredClientTabs,
  learningAssets,
  learningQuestions,
  learningPracticeReviews,
  learningReleases,
  postCategories,
  posts,
  pressItems,
  questionBanks,
  referenceGroupExtras,
  referenceStandardLinks,
  referenceStandards,
} from "../database/schema/index.js";
import { loadPracticeTasks } from "../learning/practice-tasks.js";
import { collectReleaseTexts } from "../learning/learning-texts.js";
import { loadBankRecords } from "../question-bank/load-bank-records.js";
import { buildSurveyContent } from "../question-bank/survey-bank.builder.js";
import { uniqueTranslatable } from "./hash.js";
import { collectRichTexts } from "./rich-texts.js";
import { collectSurveyContentTexts } from "./survey-texts.js";

export interface ContentTexts {
  live: string[];
  all: string[];
  hasBank: boolean;
}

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

    for (const text of await this.postCategoryTexts()) {
      live.push(text);
      all.push(text);
    }

    for (const text of await this.pressTexts()) {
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

  private async postCategoryTexts(): Promise<string[]> {
    const rows = await this.db.select({ name: postCategories.name }).from(postCategories);
    return rows.map((row) => row.name).filter((text) => text.trim() !== "");
  }

  private async pressTexts(): Promise<string[]> {
    const rows = await this.db
      .select({ title: pressItems.title, description: pressItems.description })
      .from(pressItems);
    return rows.flatMap((row) => [row.title, row.description]).filter((text) => text.trim() !== "");
  }

  private async learningTexts(): Promise<string[]> {
    const releases = await this.db
      .select({ id: learningReleases.id })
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
      texts.push(...collectReleaseTexts({ questions, assets, practiceTasks: await loadPracticeTasks(this.db, release.id) }));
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
    const [standards, links, extras] = await Promise.all([
      this.db.select().from(referenceStandards).orderBy(asc(referenceStandards.position)),
      this.db
        .select()
        .from(referenceStandardLinks)
        .orderBy(asc(referenceStandardLinks.standardId), asc(referenceStandardLinks.position)),
      this.db.select().from(referenceGroupExtras).orderBy(asc(referenceGroupExtras.groupCode)),
    ]);
    const texts: string[] = [];
    for (const standard of standards) {
      texts.push(standard.subtitle, standard.description, standard.overview, standard.scope, standard.benefits);
      for (const link of links) {
        if (link.standardId === standard.id) {
          texts.push(link.label);
        }
      }
    }
    for (const extra of extras) {
      texts.push(extra.extra);
    }
    return texts.filter((text) => text.trim() !== "");
  }

  private async featuredClientTexts(): Promise<string[]> {
    const tabs = await this.db
      .select({ name: featuredClientTabs.name })
      .from(featuredClientTabs)
      .orderBy(asc(featuredClientTabs.position));
    return tabs.map((tab) => tab.name).filter((text) => text.trim() !== "");
  }

  private async statLabels(): Promise<string[]> {
    const rows = await this.db
      .select({ label: achievementStats.label })
      .from(achievementStats)
      .orderBy(asc(achievementStats.position));
    return rows.map((row) => row.label).filter((text) => text.trim() !== "");
  }
}
