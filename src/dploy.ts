import { Deploy, DeployError, type DeployOptions } from "./deploy.ts";
import type { ServerConfig } from "./config.ts";
import { generate } from "./generator.ts";
import { help } from "./help.ts";
import { paint } from "./utils/color.ts";
import { version } from "../package.json";

export { Deploy, DeployError, type DeployOptions } from "./deploy.ts";
export { resolveConfig, type ServerConfig, type ResolvedConfig } from "./config.ts";

const FLAGS = {
  ignoreInclude: ["-i", "--ignore-include"],
  catchup: ["-c", "--catchup"],
};

/** Parse the command line arguments (without the node executable and script). */
export function parseArgs(args: string[]): { servers: (string | null)[]; options: DeployOptions } {
  const options: DeployOptions = {
    ignoreInclude: args.some((arg) => FLAGS.ignoreInclude.includes(arg)),
    catchup: args.some((arg) => FLAGS.catchup.includes(arg)),
  };
  const allFlags = Object.values(FLAGS).flat();
  const servers: (string | null)[] = args.filter((arg) => !allFlags.includes(arg));
  // Without servers, deploy to the first environment of dploy.yaml
  if (servers.length === 0) servers.push(null);
  return { servers, options };
}

/** Deploy to several servers, one after the other. Resolves to `false` if any failed. */
export async function deployAll(servers: (string | null)[], options: DeployOptions = {}, config?: ServerConfig): Promise<boolean> {
  let success = true;
  for (const server of servers) {
    try {
      const deploy = config ? new Deploy(config, server, options) : await Deploy.fromYAML(server, options);
      await deploy.run();
    } catch (error) {
      success = false;
      if (error instanceof DeployError) console.log(paint("Error:", "bold", "red"), error.message);
      else console.error(error);
    }
  }
  if (success) console.log(paint("All Completed :)", "green", "bold"));
  return success;
}

/**
 * DPLOY
 * If you set a custom config, it will be used instead of loading the dploy.yaml file.
 *
 * @param config (optional)     Custom config of a server to deploy at
 * @param completed (optional)  Callback for when the entire process is completed
 */
export default class DPLOY {
  /** Resolves when everything is done, to `true` on success */
  readonly done: Promise<boolean>;

  constructor(config?: ServerConfig, completed?: (this: DPLOY, success: boolean) => void) {
    this.done = config ? deployAll([null], {}, config) : DPLOY.cli(process.argv.slice(2));
    this.done.then((success) => {
      if (completed) completed.call(this, success);
      else process.exitCode = success ? 0 : 1;
    });
  }

  /** Run the command line interface */
  static async cli(args: string[]): Promise<boolean> {
    if (args.includes("install")) return generate();
    if (args.includes("--help") || args.includes("-h")) {
      console.log(help());
      return true;
    }
    if (args.includes("--version") || args.includes("-v")) {
      console.log(`v${version}`);
      return true;
    }
    const { servers, options } = parseArgs(args);
    return deployAll(servers, options);
  }
}

export { DPLOY };
