import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

interface BackupEntry {
  filePath: string;
  original: string;
  backupPath: string;
}

export class RestoreManager {
  private readonly entries = new Map<string, BackupEntry>();
  private handlersInstalled = false;

  constructor(private readonly backupDir: string) {}

  private readonly handleSignal = (): void => {
    this.restoreAll();
    this.removeSignalHandlers();
    process.exit(130);
  };

  backup(filePath: string): void {
    const absolute = resolve(filePath);
    if (this.entries.has(absolute)) return;

    const original = readFileSync(absolute, "utf8");
    mkdirSync(this.backupDir, { recursive: true });

    let backupPath = join(this.backupDir, `${basename(absolute)}.bak`);
    if (existsSync(backupPath) && readFileSync(backupPath, "utf8") !== original) {
      const hash = createHash("sha1").update(absolute).digest("hex").slice(0, 8);
      backupPath = join(this.backupDir, `${basename(absolute)}.${hash}.bak`);
    }

    writeFileSync(backupPath, original, "utf8");
    this.entries.set(absolute, { filePath: absolute, original, backupPath });
  }

  restore(filePath: string): void {
    const entry = this.entries.get(resolve(filePath));
    if (!entry) return;
    writeFileSync(entry.filePath, entry.original, "utf8");
  }

  restoreAll(): void {
    for (const entry of this.entries.values()) {
      writeFileSync(entry.filePath, entry.original, "utf8");
    }
  }

  installSignalHandlers(): void {
    if (this.handlersInstalled) return;
    process.once("SIGINT", this.handleSignal);
    process.once("SIGTERM", this.handleSignal);
    this.handlersInstalled = true;
  }

  removeSignalHandlers(): void {
    if (!this.handlersInstalled) return;
    process.removeListener("SIGINT", this.handleSignal);
    process.removeListener("SIGTERM", this.handleSignal);
    this.handlersInstalled = false;
  }

  dispose(): void {
    this.restoreAll();
    this.removeSignalHandlers();
    this.entries.clear();
  }

  get backups(): ReadonlyArray<BackupEntry> {
    return [...this.entries.values()];
  }
}
