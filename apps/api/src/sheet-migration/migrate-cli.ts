import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { EnvValidationError, loadEnv } from "../config/env.schema.js";
import { loadEnvFile } from "../config/load-env-file.js";
import { createDatabase, createPool } from "../database/client.js";
import { StorageService } from "../files/storage.service.js";
import { migrateSheet, type MigrationReport } from "./migrate-sheet.js";
import { writeRejectsFile } from "./rejects-file.js";

const USAGE = `Cách dùng:
  pnpm --filter api migrate:sheet -- --file <sheet.xlsx> [--drive-dir <thư-mục-drive>] [--dry-run] [--allow-missing-files] [--download-images] [--rejects migration-rejects.xlsx]

  --file                 File xlsx tải từ Google Sheet (bắt buộc)
  --download-images      Ảnh bài viết không có trong thư mục Drive thì tải thẳng từ liên kết Google trong Sheet (cần mạng)
  --drive-dir            Thư mục chứa tệp đã tải từ Drive (logo, PDF, Word); tìm tệp theo Id hoặc tên trong Sheet
  --dry-run              Chạy thử toàn bộ rồi hoàn tác, không ghi database và không ghi tệp
  --allow-missing-files  Nhập cả những dòng có tệp Drive bị mất (bỏ qua tệp đó) thay vì từ chối dòng
  --rejects              Nơi ghi file liệt kê dòng bị bỏ qua (mặc định migration-rejects.xlsx)`;

function printReport(report: MigrationReport): void {
  console.log(report.dryRun ? "\nKẾT QUẢ CHẠY THỬ (chưa ghi gì):" : "\nKẾT QUẢ CHUYỂN DỮ LIỆU:");
  const rows = report.tabs.map((tab) => ({
    Tab: tab.tab,
    "Dòng nguồn": tab.read,
    "Đã nhập": tab.imported,
    "Đã có sẵn": tab.skipped,
    "Bị bỏ qua": tab.rejected,
  }));
  console.table(rows);
  console.log(`Tệp ${report.dryRun ? "sẽ lưu" : "đã lưu"}: ${report.filesStored} (${report.fileBytes} byte)`);
  for (const warning of report.warnings) {
    console.warn(`[CẢNH BÁO] ${warning}`);
  }
  for (const item of report.rejects.slice(0, 20)) {
    console.error(`[BỎ QUA] ${item.tab} dòng ${item.row} ${item.key}: ${item.reason}`);
  }
  if (report.rejects.length > 20) {
    console.error(`... và ${report.rejects.length - 20} dòng khác, xem file bị bỏ qua.`);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      file: { type: "string" },
      "drive-dir": { type: "string" },
      "dry-run": { type: "boolean", default: false },
      "allow-missing-files": { type: "boolean", default: false },
      "download-images": { type: "boolean", default: false },
      rejects: { type: "string", default: "migration-rejects.xlsx" },
      help: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });
  if (values.help === true || values.file === undefined) {
    console.log(USAGE);
    process.exit(values.help === true ? 0 : 1);
  }

  const workbookPath = resolve(values.file);
  if (!existsSync(workbookPath) || !statSync(workbookPath).isFile()) {
    console.error(`Không thấy file Excel: ${workbookPath}\nĐường dẫn trong hướng dẫn chỉ là ví dụ. Hãy thay bằng đường dẫn thật tới file .xlsx đã tải từ Google Sheet.`);
    process.exit(1);
  }
  const driveDir = values["drive-dir"] === undefined ? null : resolve(values["drive-dir"]);
  if (driveDir !== null && (!existsSync(driveDir) || !statSync(driveDir).isDirectory())) {
    console.error(`Không thấy thư mục Drive: ${driveDir}\nHãy thay bằng thư mục thật chứa các tệp đã tải từ Google Drive, hoặc bỏ --drive-dir nếu chưa có.`);
    process.exit(1);
  }

  loadEnvFile();
  const env = loadEnv(process.env);
  if (values["dry-run"] !== true && env.JOBS_ENABLED) {
    console.warn("[CẢNH BÁO] JOBS_ENABLED đang bật. Tắt việc nền (JOBS_ENABLED=false) khi chạy thật để việc dọn dẹp không xóa dữ liệu vừa nhập.");
  }
  const pool = createPool(env.DATABASE_URL, 2);
  try {
    const report = await migrateSheet(createDatabase(pool), {
      workbookPath,
      driveDir,
      dryRun: values["dry-run"] === true,
      allowMissingFiles: values["allow-missing-files"] === true,
      downloadImages: values["download-images"] === true,
      storage: new StorageService(env),
    });
    printReport(report);
    if (report.rejects.length > 0) {
      const target = resolve(values.rejects);
      await writeRejectsFile(target, report.rejects);
      console.log(`Đã ghi danh sách dòng bị bỏ qua: ${target}`);
    }
    if (report.rejects.length > 0) {
      process.exitCode = 2;
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  if (error instanceof EnvValidationError) {
    console.error(error.message);
  } else {
    console.error("Chuyển dữ liệu thất bại:", error);
  }
  process.exit(1);
});
