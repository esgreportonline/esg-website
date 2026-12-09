import { readFile, readdir } from "node:fs/promises";
import { basename, extname, join } from "node:path";

const DRIVE_ID_IN_LINK = [/\/d\/([A-Za-z0-9_-]{10,})/, /[?&]id=([A-Za-z0-9_-]{10,})/];
const BARE_ID = /^[A-Za-z0-9_-]{10,}$/;

export function extractDriveId(value: string): string | null {
  const text = value.trim();
  if (text === "") {
    return null;
  }
  for (const pattern of DRIVE_ID_IN_LINK) {
    const found = pattern.exec(text);
    if (found?.[1] !== undefined) {
      return found[1];
    }
  }
  return BARE_ID.test(text) ? text : null;
}

export class DriveIndex {
  private readonly byName = new Map<string, string>();
  private readonly byStem = new Map<string, string>();

  private constructor(readonly fileCount: number) {}

  static async build(root: string | null): Promise<DriveIndex> {
    const index = new DriveIndex(0);
    if (root === null) {
      return index;
    }
    const paths: string[] = [];
    async function walk(directory: string): Promise<void> {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const full = join(directory, entry.name);
        if (entry.isDirectory()) {
          await walk(full);
        } else if (entry.isFile()) {
          paths.push(full);
        }
      }
    }
    await walk(root);
    const result = new DriveIndex(paths.length);
    for (const path of paths) {
      const name = basename(path);
      if (!result.byName.has(name)) {
        result.byName.set(name, path);
      }
      const stem = name.slice(0, name.length - extname(name).length);
      if (!result.byStem.has(stem)) {
        result.byStem.set(stem, path);
      }
    }
    return result;
  }

  find(idOrLink: string, fileName: string): string | null {
    const id = extractDriveId(idOrLink);
    if (id !== null) {
      const byId = this.byName.get(id) ?? this.byStem.get(id) ?? this.byStem.get(id.split("_")[0] ?? id);
      if (byId !== undefined) {
        return byId;
      }
    }
    const name = fileName.trim();
    return name === "" ? null : (this.byName.get(name) ?? null);
  }
}

export async function readDriveFile(path: string): Promise<Buffer> {
  return readFile(path);
}
