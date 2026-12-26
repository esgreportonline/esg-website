import {
  EVIDENCE_REVIEW_MAX_WAIT_MS,
  EVIDENCE_REVIEW_MODEL_COOLDOWNS_MS,
} from "./evidence.constants.js";
import {
  EvidenceReviewerError,
  type EvidenceReviewRequest,
  type EvidenceReviewer,
  type EvidenceVerdict,
} from "./evidence-reviewer.js";

export interface ModelChainSettings {
  models: readonly string[];
  spacingMs: number;
}

export interface ModelChainOptions {
  readSettings: () => Promise<ModelChainSettings>;
  createReviewer: (model: string) => EvidenceReviewer;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

interface Cooldown {
  until: number;
  level: number;
}

function realSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ModelChainReviewer implements EvidenceReviewer {
  private readonly reviewers = new Map<string, EvidenceReviewer>();
  private readonly cooldowns = new Map<string, Cooldown>();
  private readonly nextSlots = new Map<string, number>();
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private lastModel = "";

  constructor(private readonly options: ModelChainOptions) {
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? realSleep;
  }

  get model(): string {
    return this.lastModel;
  }

  async review(request: EvidenceReviewRequest): Promise<EvidenceVerdict> {
    const maxWait = request.maxWaitMs ?? EVIDENCE_REVIEW_MAX_WAIT_MS;
    const startedAt = this.now();
    for (;;) {
      const settings = await this.options.readSettings();
      const models = settings.models;
      if (models.length === 0) {
        throw new EvidenceReviewerError("Chưa cấu hình model AI");
      }
      const now = this.now();
      if (now - startedAt > maxWait) {
        throw new EvidenceReviewerError("Các model AI đang hết hạn mức", true);
      }
      const ready = models.filter((model) => this.cooldownUntil(model) <= now);
      if (ready.length === 0) {
        const earliest = Math.min(
          ...models.map((model) => this.cooldownUntil(model)),
        );
        if (earliest - startedAt > maxWait) {
          throw new EvidenceReviewerError(
            "Các model AI đang hết hạn mức",
            true,
          );
        }
        await this.sleep(Math.max(earliest - now, 0));
        continue;
      }
      const model = this.pick(ready, now);
      const slot = Math.max(now, this.nextSlots.get(model) ?? 0);
      this.nextSlots.set(model, slot + settings.spacingMs);
      if (slot > now) {
        await this.sleep(slot - now);
      }
      if (this.cooldownUntil(model) > this.now()) {
        continue;
      }
      try {
        const verdict = await this.reviewerFor(model).review(request);
        this.cooldowns.delete(model);
        this.lastModel = model;
        return { ...verdict, model };
      } catch (error) {
        if (error instanceof EvidenceReviewerError && error.quota) {
          this.cool(model);
          continue;
        }
        throw error;
      }
    }
  }

  private pick(ready: readonly string[], now: number): string {
    const free = ready.find((model) => (this.nextSlots.get(model) ?? 0) <= now);
    if (free !== undefined) {
      return free;
    }
    let best = ready[0] ?? "";
    let bestSlot = Number.POSITIVE_INFINITY;
    for (const model of ready) {
      const slot = this.nextSlots.get(model) ?? 0;
      if (slot < bestSlot) {
        best = model;
        bestSlot = slot;
      }
    }
    return best;
  }

  private cooldownUntil(model: string): number {
    return this.cooldowns.get(model)?.until ?? 0;
  }

  private cool(model: string): void {
    const level = Math.min(
      (this.cooldowns.get(model)?.level ?? -1) + 1,
      EVIDENCE_REVIEW_MODEL_COOLDOWNS_MS.length - 1,
    );
    const duration = EVIDENCE_REVIEW_MODEL_COOLDOWNS_MS[level] ?? 60_000;
    this.cooldowns.set(model, { until: this.now() + duration, level });
  }

  private reviewerFor(model: string): EvidenceReviewer {
    let reviewer = this.reviewers.get(model);
    if (reviewer === undefined) {
      reviewer = this.options.createReviewer(model);
      this.reviewers.set(model, reviewer);
    }
    return reviewer;
  }
}
