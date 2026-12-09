import { AppError } from "../common/app-error.js";
import { verifyToken } from "../common/signed-token.js";

export interface ReportWriter {
  secret: string;
  reportCode: string;
  ownerUserId: string | null;
  userId: string | null;
  claimToken: string | null;
}

export function assertNotOwnedByOther(ownerUserId: string | null, userId: string | null): void {
  if (ownerUserId !== null && ownerUserId !== userId) {
    throw new AppError(403, "forbidden", "Báo cáo này đã gắn với một email khác.");
  }
}

export function assertCanWriteReport(writer: ReportWriter): void {
  assertNotOwnedByOther(writer.ownerUserId, writer.userId);
  if (writer.ownerUserId !== null) {
    return;
  }
  if (
    writer.claimToken === null ||
    !verifyToken(writer.secret, "claim", writer.reportCode, writer.claimToken)
  ) {
    throw new AppError(
      403,
      "invalid_claim_token",
      "Phiên làm việc với báo cáo này đã hết hạn hoặc không hợp lệ. Hãy tạo hồ sơ mới.",
    );
  }
}
