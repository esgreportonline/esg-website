import { Inject, Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from "@nestjs/common";
import type { Request, Response } from "express";
import { mergeMap, type Observable } from "rxjs";

import { TranslationMemoryService } from "../translation/translation-memory.service.js";
import { applyResponseTexts, collectResponseTexts, isTranslatableResponse } from "./learning-texts.js";

const LOCALES = ["en", "fr", "zh"] as const;
type ContentLocale = (typeof LOCALES)[number];

function contentLocale(raw: string | string[] | undefined): ContentLocale | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return LOCALES.find((locale) => locale === value) ?? null;
}

@Injectable()
export class LearningLocaleInterceptor implements NestInterceptor {
  constructor(@Inject(TranslationMemoryService) private readonly memory: TranslationMemoryService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    http.getResponse<Response>().vary("X-Content-Locale");
    const locale = contentLocale(http.getRequest<Request>().headers["x-content-locale"]);
    if (locale === null) {
      return next.handle();
    }
    return next.handle().pipe(
      mergeMap(async (data: unknown) => {
        if (!isTranslatableResponse(data)) {
          return data;
        }
        const texts = [...collectResponseTexts(data)];
        if (texts.length === 0) {
          return data;
        }
        return applyResponseTexts(data, await this.memory.lookup(locale, texts));
      }),
    );
  }
}
