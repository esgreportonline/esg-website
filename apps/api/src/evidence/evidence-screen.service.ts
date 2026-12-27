import { randomBytes } from "node:crypto";

import { Inject, Injectable, Optional } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import { hmacHex, safeEqualHex } from "../auth/crypto.js";
import { AppError } from "../common/app-error.js";
import { APP_ENV } from "../config/config.constants.js";
import type { AppEnv } from "../config/env.schema.js";
import type { Database } from "../database/client.js";
import { DATABASE } from "../database/database.constants.js";
import {
  questionBanks,
  questions,
  type EvidenceReviewReason,
} from "../database/schema/index.js";
import { detectFileType } from "../files/detect-file-type.js";
import { FILE_RULES } from "../files/file-rules.js";
import { SettingsService } from "../settings/settings.service.js";
import {
  UsageBudgetService,
  type UsageBudgetRule,
} from "../usage-budget/usage-budget.service.js";
import {
  EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
  EVIDENCE_SCREEN_MAX_WAIT_MS,
  EVIDENCE_SCREEN_TICKET_TTL_MS,
} from "./evidence.constants.js";
import {
  decideEvidence,
  EVIDENCE_REVIEWER,
  EvidenceReviewerError,
  type EvidenceReviewer,
} from "./evidence-reviewer.js";

export interface ScreenStart {
  reserved: boolean;
  ticket: string | null;
  expiresAt: string | null;
  reason: "ai_unavailable" | "ai_quota" | null;
}

export interface ScreenResult {
  status: "valid" | "invalid" | "unchecked";
  reason: EvidenceReviewReason | null;
}

interface TicketState {
  count: number;
  consumed: number;
  calls: number;
  expiresAt: number;
  ipHash: string;
  finished: boolean;
}

function invalidTicket(): AppError {
  return new AppError(
    403,
    "invalid_ticket",
    "Phiên kiểm tra minh chứng không hợp lệ hoặc đã hết hạn.",
  );
}

@Injectable()
export class EvidenceScreenService {
  private readonly tickets = new Map<string, TicketState>();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_ENV) private readonly env: AppEnv,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(UsageBudgetService) private readonly budgets: UsageBudgetService,
    @Optional()
    @Inject(EVIDENCE_REVIEWER)
    private readonly reviewer: EvidenceReviewer | null,
  ) {}

  async start(ip: string, count: number): Promise<ScreenStart> {
    const ai = await this.settings.evidenceAi();
    if (this.reviewer === null || !ai.enabled) {
      return {
        reserved: false,
        ticket: null,
        expiresAt: null,
        reason: "ai_unavailable",
      };
    }
    const ipHash = this.hashIp(ip);
    const reserved = await this.budgets.reserve(this.rules(ai, ipHash), count);
    if (!reserved) {
      return {
        reserved: false,
        ticket: null,
        expiresAt: null,
        reason: "ai_quota",
      };
    }
    this.sweep();
    const id = randomBytes(9).toString("base64url");
    const expiresAt = Date.now() + EVIDENCE_SCREEN_TICKET_TTL_MS;
    this.tickets.set(id, {
      count,
      consumed: 0,
      calls: 0,
      expiresAt,
      ipHash,
      finished: false,
    });
    return {
      reserved: true,
      ticket: `${id}.${count}.${expiresAt}.${this.sign(id, count, expiresAt, ipHash)}`,
      expiresAt: new Date(expiresAt).toISOString(),
      reason: null,
    };
  }

  async screen(
    ip: string,
    input: {
      ticket: string;
      questionCode: string;
      file: { buffer: Buffer; size: number };
    },
  ): Promise<ScreenResult> {
    const { id, state } = this.resolve(ip, input.ticket);
    if (state.consumed >= state.count || state.calls >= state.count * 2) {
      throw invalidTicket();
    }
    const rule = FILE_RULES.evidence;
    const mime = detectFileType(input.file.buffer);
    if (
      mime === null ||
      !rule.mimes.includes(mime) ||
      input.file.size > rule.maxBytes
    ) {
      throw new AppError(
        400,
        "invalid_file",
        "Tệp minh chứng phải là PDF, PNG, JPG hoặc WEBP không quá 10 MB.",
      );
    }
    const [question] = await this.db
      .select({ text: questions.text, hint: questions.evidenceHint })
      .from(questions)
      .innerJoin(questionBanks, eq(questionBanks.id, questions.bankId))
      .where(
        and(
          eq(questionBanks.status, "published"),
          eq(questions.code, input.questionCode),
        ),
      )
      .limit(1);
    if (question === undefined) {
      throw new AppError(
        400,
        "invalid_question",
        "Mã câu hỏi không tồn tại trong bộ câu hỏi hiện hành.",
      );
    }
    const reviewer = this.reviewer;
    if (reviewer === null) {
      return { status: "unchecked", reason: "ai_unavailable" };
    }
    state.calls += 1;
    try {
      const verdict = await reviewer.review({
        questionText: question.text,
        evidenceHint: question.hint,
        mime,
        data: input.file.buffer,
        maxWaitMs: EVIDENCE_SCREEN_MAX_WAIT_MS,
      });
      state.consumed += 1;
      const decision = decideEvidence(verdict);
      return { status: decision.status, reason: decision.reason };
    } catch (error) {
      void id;
      if (error instanceof EvidenceReviewerError && error.quota) {
        return { status: "unchecked", reason: "ai_quota" };
      }
      return { status: "unchecked", reason: "ai_error" };
    }
  }

  async finish(ip: string, ticket: string): Promise<void> {
    const { id, state } = this.resolve(ip, ticket);
    state.finished = true;
    const ai = await this.settings.evidenceAi();
    await this.budgets.release(
      this.rules(ai, state.ipHash),
      state.count - state.consumed,
    );
    this.tickets.set(id, state);
  }

  private resolve(
    ip: string,
    ticket: string,
  ): { id: string; state: TicketState } {
    const [id, countText, expiresText, signature] = ticket.split(".");
    const count = Number(countText);
    const expiresAt = Number(expiresText);
    if (
      id === undefined ||
      signature === undefined ||
      !Number.isSafeInteger(count) ||
      !Number.isSafeInteger(expiresAt) ||
      expiresAt < Date.now()
    ) {
      throw invalidTicket();
    }
    const ipHash = this.hashIp(ip);
    if (!safeEqualHex(this.sign(id, count, expiresAt, ipHash), signature)) {
      throw invalidTicket();
    }
    const state = this.tickets.get(id) ?? {
      count,
      consumed: 0,
      calls: 0,
      expiresAt,
      ipHash,
      finished: false,
    };
    if (state.finished) {
      throw invalidTicket();
    }
    this.tickets.set(id, state);
    return { id, state };
  }

  private rules(
    ai: { dailyLimit: number; ipDailyLimit: number },
    ipHash: string,
  ): UsageBudgetRule[] {
    return [
      {
        scope: "evidence_review",
        limit: ai.dailyLimit,
        windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
      },
      {
        scope: "evidence_review_ip",
        subject: ipHash,
        limit: ai.ipDailyLimit,
        windowSeconds: EVIDENCE_REVIEW_BUDGET_WINDOW_SECONDS,
      },
    ];
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, state] of this.tickets) {
      if (state.expiresAt + 60_000 < now) {
        this.tickets.delete(id);
      }
    }
  }

  private sign(
    id: string,
    count: number,
    expiresAt: number,
    ipHash: string,
  ): string {
    return hmacHex(
      this.env.SESSION_SECRET,
      `screen:${id}:${count}:${expiresAt}:${ipHash}`,
    );
  }

  private hashIp(ip: string): string {
    return hmacHex(this.env.SESSION_SECRET, `ip:${ip}`);
  }
}
