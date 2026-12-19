import { execFile } from "node:child_process";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import YAML from "yaml";
import { resolveConfig, type ResolvedConfig, type ServerConfig } from "./config.ts";
import { FTP } from "./scheme/ftp.ts";
import { SFTP } from "./scheme/sftp.ts";
import type { Scheme } from "./scheme/scheme.ts";
import { paint } from "./utils/color.ts";
import { expandFiles, matchGlob } from "./utils/glob.ts";
import { askRequired, confirm } from "./utils/prompt.ts";

const exec = promisify(execFile);
const MAX_BUFFER = 64 * 1024 * 1024;
/** How many times an upload/delete is attempted before giving up. */
const MAX_ATTEMPTS = 3;

const schemes: Record<ResolvedConfig["scheme"], new () => Scheme> = {
  ftp: FTP,
  sftp: SFTP,
};

/** An expected failure: the message is printed without a stack trace. */
export class DeployError extends Error {}

export interface QueueItem {
  /** Local file name */
  name: string;
  /** Remote file name, relative to `path.remote` */
  remote: string;
  started?: boolean;
  completed?: boolean;
  attempts?: number;
}

export interface DeployOptions {
  /** Ignore the 'include' setting */
  ignoreInclude?: boolean;
  /** Catchup with the server: only upload the revision file */
  catchup?: boolean;
}

/** Result of `git diff --name-status`, split between uploads and deletions. */
export interface FileChanges {
  upload: string[];
  delete: string[];
}

/** Parse the output of `git diff --name-status --no-renames`. */
export function parseNameStatus(stdout: string): FileChanges {
  const changes: FileChanges = { upload: [], delete: [] };
  for (const line of stdout.split("\n")) {
    const [status, name] = line.split("\t");
    if (!status || !name) continue;
    (status === "D" ? changes.delete : changes.upload).push(name);
  }
  return changes;
}

/** Change backslashes to forward slashes on Windows */
export function normalize(str: string): string {
  return path.normalize(str).replace(/\\+/g, "/");
}

function resolveHomeFolder(str: string): string {
  return str.startsWith("~") ? path.resolve(path.join(homedir(), str.slice(1))) : str;
}

/** Load dploy.yaml and return the config of the given server (or of the first one). */
export async function loadYAML(server?: string | null): Promise<{ server: string; config: ServerConfig }> {
  let data: string;
  try {
    data = await readFile("dploy.yaml", "utf8");
  } catch {
    throw new DeployError('The file "dploy.yaml" could not be found.');
  }

  const yaml = (YAML.parse(data) ?? {}) as Record<string, ServerConfig>;
  const name = server ?? Object.keys(yaml)[0];
  const config = name ? yaml[name] : undefined;
  if (!name || !config) {
    throw new DeployError(`We couldn't find the settings for ${paint(String(name ?? ""), "bold", "red")}`);
  }
  return { server: name, config };
}

/** Deploy the current git HEAD to a single server. */
export class Deploy {
  readonly config: ResolvedConfig;
  readonly server: string;

  private readonly options: DeployOptions;
  private readonly revisionPath: string;
  private readonly connections: Scheme[] = [];
  private readonly toUpload: QueueItem[] = [];
  private readonly toDelete: QueueItem[] = [];
  private readonly dirCreated = new Set<string>();
  private localHash = "";

  constructor(config: ServerConfig, server?: string | null, options: DeployOptions = {}) {
    this.config = resolveConfig(config);
    // If the server name doesn't exist, use the host name
    this.server = server ?? this.config.host;
    this.options = options;
    this.revisionPath = this.config.path.local + this.config.revision;
  }

  /** Create a Deploy from dploy.yaml */
  static async fromYAML(server?: string | null, options?: DeployOptions): Promise<Deploy> {
    const loaded = await loadYAML(server);
    return new Deploy(loaded.config, loaded.server, options);
  }

  /** Run the whole deployment. Resolves once the connections are closed. */
  async run(): Promise<void> {
    try {
      await this.checkPassword();
      if (!(await this.checkBranch())) return;

      console.log(paint("Connecting to ", "bold", "yellow") + paint(this.server, "bold", "underline", "yellow") + paint("...", "bold", "yellow"));
      this.localHash = await this.git(["log", "--pretty=format:%H", "-n", "1"], "the local hash");

      const connection = await this.connect();
      this.connections.push(connection);

      await this.checkRevision(connection);

      if (!this.hasFilesToUpload()) return;
      if (this.config.check && !(await this.askBeforeUpload())) {
        console.log(paint("Upload aborted by the user.", "red"));
        return;
      }

      await this.startUploads(connection);
      console.log(paint("Upload completed for ", "green") + paint(this.server, "bold", "underline", "green"));
    } finally {
      await this.dispose();
    }
  }

  /**
   * Double check for the password or the privateKey.
   * If none of those are found, prompt the user to type the password.
   */
  private async checkPassword(): Promise<void> {
    if (this.config.pass) return;

    if (this.config.scheme === "sftp" && (this.config.privateKey || this.config.publicKey)) {
      if (typeof this.config.privateKey === "string") {
        this.config.privateKey = readFileSync(resolveHomeFolder(this.config.privateKey));
      }
      if (this.config.privateKey) return;
      console.log(paint("Warning:", "bold", "yellow"), "'publicKey' is not used anymore, set 'privateKey' instead.");
    }

    this.config.pass = await askRequired(
      paint("– ", "red") + paint("Enter the password for ", "red") + paint(`${this.config.host}:`, "underline", "bold", "red") + " ",
      { hidden: true },
    );
  }

  /** Check if the branch you are working on can be deployed to that server */
  private async checkBranch(): Promise<boolean> {
    if (!this.config.branch) return true;

    const currentBranch = (await this.git(["rev-parse", "--abbrev-ref", "HEAD"], "the current branch")).replace(/\s/g, "");
    if (this.config.branch.includes(currentBranch)) return true;

    console.log(
      paint("Error: ", "red", "bold") +
        paint("You are not allowed to deploy from ", "red") +
        paint(currentBranch, "bold", "underline", "red") +
        paint(" to ", "red") +
        paint(this.server, "bold", "underline", "red"),
    );
    return false;
  }

  private async connect(): Promise<Scheme> {
    const Scheme = schemes[this.config.scheme];
    if (!Scheme) throw new DeployError(`Unknown scheme "${this.config.scheme}", use "ftp" or "sftp".`);

    const connection = new Scheme();
    try {
      await connection.connect(this.config);
    } catch (error) {
      await connection.close().catch(() => {});
      throw new DeployError(`Connection failed. ${(error as Error).message ?? ""}`.trim());
    }
    return connection;
  }

  /** Compare the remote revision file with HEAD and build the upload/delete queues. */
  private async checkRevision(connection: Scheme): Promise<void> {
    console.log(paint("Checking revisions...", "bold", "yellow"));

    let remoteHash: string | null = null;
    try {
      const data = await connection.get(normalize(this.config.path.remote + this.config.revision));
      remoteHash = data.replace(/\W/g, "");
    } catch {
      // No revision file on the server: first upload
    }

    // Update our local revision file with the HEAD hash
    try {
      await writeFile(this.revisionPath, this.localHash);
    } catch (error) {
      throw new DeployError(`Error creating revision file at: ${paint(this.revisionPath, "bold", "underline", "red")} ${error}`);
    }

    if (remoteHash === null || !/\S/.test(remoteHash) || !/\S/.test(this.localHash)) {
      await this.addAll();
    } else {
      await this.checkDiff(remoteHash, this.localHash);
    }
  }

  /** Queue the files changed between the remote and the local revisions */
  private async checkDiff(oldRev: string, newRev: string): Promise<void> {
    console.log(paint("Checking diffs between", "bold", "yellow"), paint(`[${oldRev}]`, "yellow"), paint(">", "yellow"), paint(`[${newRev}]`, "yellow"));

    // Both revisions are the same: only the extra files may need to be uploaded
    if (oldRev === newRev) {
      this.includeExtraFiles();
      return;
    }

    // Catchup: only the revision file is uploaded, the diff is not needed
    if (this.options.catchup) {
      this.toUpload.push({ name: this.revisionPath, remote: this.config.revision });
      return;
    }

    // The remote revision must exist locally, otherwise git cannot compute the diff
    // (history rewritten by a rebase/amend/force-push, or deployed from another clone not fetched here)
    if (!(await this.hasCommit(oldRev))) {
      throw new DeployError(
        [
          `The revision ${paint(oldRev, "bold")} deployed on the server does not exist in your local repository.`,
          "This usually happens when the history was rewritten (rebase, amend, force-push) or when the last deploy was made from another clone.",
          "To fix it, either:",
          `  - run ${paint("git fetch", "bold")} if that commit exists on a remote, then deploy again;`,
          `  - run ${paint(`dploy ${this.server} --catchup`, "bold")} if the server already matches your HEAD;`,
          `  - delete ${paint(normalize(this.config.path.remote + this.config.revision), "bold")} on the server to force a full upload.`,
        ].join("\n"),
      );
    }

    const stdout = await this.git(["diff", "--name-status", "--no-renames", oldRev, newRev], `'git diff --name-status ${oldRev} ${newRev}'`);

    const changes = parseNameStatus(stdout);
    for (const name of changes.delete) {
      if (this.canDelete(name)) this.toDelete.push({ name, remote: this.remoteName(name) });
    }
    for (const name of changes.upload) {
      if (this.canUpload(name)) this.toUpload.push({ name, remote: this.remoteName(name) });
    }
    this.includeExtraFiles();

    this.toUpload.push({ name: this.revisionPath, remote: this.config.revision });
  }

  /** Queue the entire tree */
  private async addAll(): Promise<void> {
    console.log(paint("Uploading files...", "bold", "yellow"));

    const stdout = await this.git(["ls-tree", "-r", "--name-only", "HEAD"], "'git ls-tree -r --name-only HEAD'");

    if (!this.options.catchup) {
      for (const name of stdout.split("\n")) {
        if (this.canUpload(name)) this.toUpload.push({ name, remote: this.remoteName(name) });
      }
      this.includeExtraFiles();
    }

    this.toUpload.push({ name: this.revisionPath, remote: this.config.revision });
  }

  /** If you set a local path, remove it from the remote name */
  private remoteName(name: string): string {
    return this.config.path.local ? name.split(this.config.path.local).join("") : name;
  }

  /** Include the extra files from the `include` setting */
  private includeExtraFiles(): void {
    if (this.options.ignoreInclude || this.options.catchup) return;

    for (const [pattern, destination] of Object.entries(this.config.include)) {
      // The leading part of the pattern without any glob is removed from the remote name
      const match = path.dirname(pattern).match(/^[0-9a-zA-Z_\-/\\]+/);
      for (const file of expandFiles(pattern)) {
        let remote = match?.[0] ? file.substring(match[0].length) : file;
        remote = (destination + remote).replace(/\/\//g, "/");
        this.toUpload.push({ name: file, remote });
      }
    }
  }

  private canUpload(name: string): boolean {
    if (!name) return false;
    // Only upload the files inside the local path
    if (this.config.path.local && !name.includes(this.config.path.local)) return false;
    return !this.config.exclude.some((pattern) => matchGlob(name, pattern));
  }

  private canDelete(name: string): boolean {
    if (!name) return false;
    return !this.config.path.local || name.startsWith(this.config.path.local);
  }

  private hasFilesToUpload(): boolean {
    if (this.toUpload.length === 0 && this.toDelete.length === 0) {
      console.log(paint("No files to upload", "blue"));
      return false;
    }
    return true;
  }

  /** Get the user's confirmation before uploading the files */
  private async askBeforeUpload(): Promise<boolean> {
    if (this.toDelete.length) {
      console.log(paint("Files that will be deleted:", "bold", "red"));
      for (const file of this.toDelete) console.log(paint("[ ? ]", "gray"), paint(file.remote, "red"));
    }

    if (this.toUpload.length) {
      console.log(paint("Files that will be uploaded:", "bold", "blue"));
      for (const file of this.toUpload) {
        const remoteFile = normalize(this.config.path.remote + file.remote);
        console.log(paint("[ ? ]", "blue"), paint(file.name, "blue"), paint(">", "green"), paint(remoteFile, "blue"));
      }
    }

    return confirm(paint("– ", "red") + paint("Are you sure you want to upload those files?", "bold", "red") + " (Y/n) ");
  }

  /** Process the queues using `slots` simultaneous connections */
  private async startUploads(connection: Scheme): Promise<void> {
    const workers = [this.worker(connection)];

    for (let i = 1; i < this.config.slots; i++) {
      workers.push(
        this.connect().then(
          (extra) => {
            this.connections.push(extra);
            return this.worker(extra);
          },
          // An extra connection failing is not fatal, the others keep going
          () => {},
        ),
      );
    }

    await Promise.all(workers);

    const failed = [...this.toDelete, ...this.toUpload].filter((item) => !item.completed);
    if (failed.length) throw new DeployError(`${failed.length} file(s) could not be transferred to ${this.server}.`);
  }

  /** Delete then upload the next items of the queue until there is nothing left */
  private async worker(connection: Scheme): Promise<void> {
    for (;;) {
      const item = this.toDelete.find((i) => !i.started);
      if (item) {
        await this.deleteItem(connection, item);
        continue;
      }
      const upload = this.toUpload.find((i) => !i.started);
      if (!upload) return;
      await this.uploadItem(connection, upload);
    }
  }

  private retry(item: QueueItem): void {
    item.attempts = (item.attempts ?? 0) + 1;
    item.started = item.attempts >= MAX_ATTEMPTS;
  }

  private async uploadItem(connection: Scheme, item: QueueItem): Promise<void> {
    item.started = true;
    const remotePath = normalize(this.config.path.remote + item.remote);

    try {
      // Create the remote folders first
      const folder = item.remote.includes("/") ? item.remote.slice(0, item.remote.lastIndexOf("/")) : "";
      if (folder && !this.dirCreated.has(folder)) {
        await connection.mkdir(normalize(this.config.path.remote + folder));
        this.setFolderAsCreated(folder);
      }

      await connection.upload(item.name, remotePath);
      console.log(paint("[ + ]", "blue") + paint(` File uploaded: ${item.name}`, "blue"));
      item.completed = true;
    } catch (error) {
      console.log(paint("[ + ]", "blue"), paint(`Fail uploading file ${item.name}:`, "red"), (error as Error).message);
      this.retry(item);
    }
  }

  private async deleteItem(connection: Scheme, item: QueueItem): Promise<void> {
    item.started = true;
    const remotePath = normalize(this.config.path.remote + item.remote);

    try {
      await connection.delete(remotePath);
      console.log(paint("[ × ]", "gray"), paint(`File deleted: ${remotePath}`, "gray"));
    } catch {
      // The file may already be gone, this is not an error
      console.log(paint("[ × ]", "gray"), paint(`Fail deleting file ${remotePath}`, "red"));
    }
    item.completed = true;
  }

  /** Mark a folder and all its parents as created */
  private setFolderAsCreated(folder: string): void {
    let current = folder;
    while (current && !this.dirCreated.has(current)) {
      this.dirCreated.add(current);
      const i = current.lastIndexOf("/");
      current = i > 0 ? current.slice(0, i) : "";
    }
  }

  /** Close every connection and delete the local revision file */
  private async dispose(): Promise<void> {
    await Promise.all(this.connections.map((connection) => connection.close().catch(() => {})));
    this.connections.length = 0;
    await unlink(this.revisionPath).catch(() => {});
  }

  /** Whether the given revision is a commit available in the local repository */
  private async hasCommit(rev: string): Promise<boolean> {
    try {
      await exec("git", ["cat-file", "-e", `${rev}^{commit}`]);
      return true;
    } catch {
      return false;
    }
  }

  private async git(args: string[], what: string): Promise<string> {
    try {
      const { stdout } = await exec("git", args, { maxBuffer: MAX_BUFFER });
      return stdout;
    } catch (error) {
      throw new DeployError(`An error occurred when retrieving ${what}. ${(error as Error).message}`);
    }
  }
}
