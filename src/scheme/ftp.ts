import { Writable } from "node:stream";
import { Client } from "basic-ftp";
import type { ResolvedConfig } from "../config.ts";
import type { Scheme } from "./scheme.ts";

export class FTP implements Scheme {
  private client = new Client();
  /** Working directory right after login: remote paths are relative to it. */
  private home = "/";

  async connect(config: ResolvedConfig): Promise<void> {
    await this.client.access({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.pass,
      secure: config.secure,
      secureOptions: config.secureOptions,
    });
    this.home = await this.client.pwd();
  }

  async get(remotePath: string): Promise<string> {
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk);
        callback();
      },
    });
    await this.client.downloadTo(sink, remotePath);
    return Buffer.concat(chunks).toString("utf8");
  }

  async upload(localPath: string, remotePath: string): Promise<void> {
    await this.client.uploadFrom(localPath, remotePath);
  }

  async delete(remotePath: string): Promise<void> {
    await this.client.remove(remotePath);
  }

  async mkdir(remotePath: string): Promise<void> {
    // ensureDir changes the working directory, go back home afterwards
    try {
      await this.client.ensureDir(remotePath);
    } finally {
      await this.client.cd(this.home);
    }
  }

  async close(): Promise<void> {
    this.client.close();
  }
}
