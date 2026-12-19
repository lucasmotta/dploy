export type SchemeName = "ftp" | "sftp";

/** A server entry as written in dploy.yaml (or passed programmatically). */
export interface ServerConfig {
  scheme?: SchemeName;
  host: string;
  port?: number;
  user?: string;
  pass?: string;
  /**
   * FTP only: `true` for explicit FTPS, `"implicit"` for implicit FTPS.
   * `"control"` (legacy) is treated as `true`: control and data connections are both encrypted.
   */
  secure?: boolean | "implicit" | "control";
  /** FTP only: TLS options passed to `tls.connect`. */
  secureOptions?: Record<string, unknown>;
  /** SFTP only: path (or content) of the private key. */
  privateKey?: string | Buffer;
  /** SFTP only: no longer used by ssh2, kept for backward compatibility. */
  publicKey?: string | Buffer;
  /** SFTP only: passphrase of the private key. */
  passphrase?: string;
  /** Number of simultaneous connections used for the uploads. */
  slots?: number;
  /** Name of the revision file. */
  revision?: string;
  path?: { local?: string; remote?: string };
  /** Glob patterns of files that should never be uploaded. */
  exclude?: string[];
  /** Extra files to upload: `{ "glob/pattern/**": "remote/folder/" }`. */
  include?: Record<string, string>;
  /** Ask for confirmation before uploading. */
  check?: boolean;
  /** Branch(es) allowed to deploy to this server. */
  branch?: string | string[];
}

/** Server config with every fallback applied. */
export interface ResolvedConfig extends ServerConfig {
  scheme: SchemeName;
  port: number;
  secure: boolean | "implicit";
  secureOptions: Record<string, unknown>;
  slots: number;
  revision: string;
  path: { local: string; remote: string };
  exclude: string[];
  include: Record<string, string>;
  branch?: string[];
}

const withTrailingSlash = (value: string) => value.replace(/(.*[^/]$)/, "$1/");

/** Apply the default values to a server configuration. */
export function resolveConfig(config: ServerConfig): ResolvedConfig {
  const scheme = config.scheme ?? "ftp";
  let local = config.path?.local ?? "";
  let remote = config.path?.remote ?? "";

  if (local === "/") local = "";
  if (local !== "") local = withTrailingSlash(local);
  if (remote !== "") remote = withTrailingSlash(remote);

  return {
    ...config,
    scheme,
    port: config.port ?? (scheme === "ftp" ? 21 : 22),
    secure: config.secure === "control" ? true : (config.secure ?? false),
    secureOptions: config.secureOptions ?? {},
    slots: Math.max(1, config.slots ?? 1),
    revision: config.revision ?? ".rev",
    path: { local, remote },
    exclude: config.exclude ?? [],
    include: config.include ?? {},
    branch: typeof config.branch === "string" ? [config.branch] : config.branch,
  };
}
