import type { ResolvedConfig } from "../config.ts";

/** Common interface implemented by every transport (FTP, SFTP). */
export interface Scheme {
  connect(config: ResolvedConfig): Promise<void>;
  /** Read a remote file as UTF-8 text. Rejects if the file does not exist. */
  get(remotePath: string): Promise<string>;
  upload(localPath: string, remotePath: string): Promise<void>;
  delete(remotePath: string): Promise<void>;
  /** Create a remote directory, including its parents. */
  mkdir(remotePath: string): Promise<void>;
  close(): Promise<void>;
}
