import { AppError } from "./app-error.js";

export interface ByteRange {
  start: number;
  end: number;
}

export function parseByteRange(header: string | undefined, size: number): ByteRange | null {
  if (header === undefined) {
    return null;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  const unsatisfiable = () => new AppError(416, "range_not_satisfiable", "Khoảng dữ liệu yêu cầu không hợp lệ.");
  if (match === null || (match[1] === "" && match[2] === "")) {
    throw unsatisfiable();
  }
  if (size <= 0) {
    throw unsatisfiable();
  }
  let start: number;
  let end: number;
  if (match[1] === "") {
    const suffix = Number(match[2]);
    if (suffix <= 0) {
      throw unsatisfiable();
    }
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) {
    throw unsatisfiable();
  }
  return { start, end };
}
