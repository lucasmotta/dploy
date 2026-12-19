import { Client, type SFTPWrapper } from "ssh2";
import type { ResolvedConfig } from "../config.ts";
import type { Scheme } from "./scheme.ts";

export class SFTP implements Scheme {
  private client = new Client();
  private sftp: SFTPWrapper | null = null;

  connect(config: ResolvedConfig): Promise<void> {
    return new Promise((resolve, reject) => {
      const fail = (error: Error) => reject(error);
      this.client.once("error", fail);
      this.client.once("ready", () => {
        this.client.sftp((error, sftp) => {
          if (error) return reject(error);
          this.client.off("error", fail);
          // Avoid crashing on late connection errors, the next operation will fail instead
          this.client.on("error", () => {});
          this.sftp = sftp;
          resolve();
        });
      });
      this.client.connect({
        host: config.host,
        port: config.port,
        username: config.user,
        password: config.pass,
        privateKey: config.privateKey,
        passphrase: config.passphrase,
      });
    });
  }

  private get connection(): SFTPWrapper {
    if (!this.sftp) throw new Error("SFTP connection is not open");
    return this.sftp;
  }

  get(remotePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.connection.readFile(remotePath, "utf8", (error, data) =>
        error ? reject(error) : resolve(data.toString()),
      );
    });
  }

  upload(localPath: string, remotePath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.connection.fastPut(localPath, remotePath, (error) => (error ? reject(error) : resolve()));
    });
  }

  /** Delete the file, then remove the parent folders that became empty. */
  async delete(remotePath: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.connection.unlink(remotePath, (error) => (error ? reject(error) : resolve()));
    });

    // Parent folders, deepest first. The outermost one is never removed.
    const parents = ancestors(remotePath).slice(0, -1);
    for (const dir of parents) {
      const list = await new Promise<unknown[]>((resolve, reject) => {
        this.connection.readdir(dir, (error, entries) => (error ? reject(error) : resolve(entries)));
      });
      if (list.length > 0) return;
      await new Promise<void>((resolve, reject) => {
        this.connection.rmdir(dir, (error) => (error ? reject(error) : resolve()));
      });
    }
  }

  async mkdir(remotePath: string): Promise<void> {
    // Create each folder from the outermost to the deepest one
    const dirs = [remotePath.replace(/\/+$/, ""), ...ancestors(remotePath)].filter(Boolean).reverse();
    for (const dir of dirs) {
      const exists = await new Promise<boolean>((resolve) => {
        this.connection.stat(dir, (error) => resolve(!error));
      });
      if (exists) continue;
      await new Promise<void>((resolve, reject) => {
        this.connection.mkdir(dir, (error) => (error ? reject(error) : resolve()));
      });
    }
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      this.client.once("close", () => resolve());
      this.client.end();
    });
  }
}

/** "a/b/c.txt" → ["a/b", "a"] */
function ancestors(remotePath: string): string[] {
  const result: string[] = [];
  let current = remotePath.replace(/\/+$/, "");
  let i = current.lastIndexOf("/");
  while (i > 0) {
    current = current.slice(0, i);
    result.push(current);
    i = current.lastIndexOf("/");
  }
  return result;
}
