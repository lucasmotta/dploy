import { paint } from "./utils/color.ts";
import { version } from "../package.json";

export function help(): string {
  const comment = (text: string) => paint(`# ${text}`, "gray");

  return [
    paint(`DPLOY v${version}`, "bold"),
    paint("Command line tool to deploy websites using FTP/SFTP and git.", "gray"),
    "",
    "Usage:",
    `  dploy [${paint("environment(s)", "green")}]`,
    "",
    "Commands:",
    `  install \t\t ${comment("Install the dploy.yaml and the post-commit script")}`,
    `  -h, --help \t\t ${comment("Show this instructions")}`,
    `  -v, --version \t ${comment("Show the current version of DPLOY")}`,
    "",
    "Flags:",
    `  -c, --catchup \t ${comment("Upload only the revision file and nothing more")}`,
    `  -i, --ignore-include \t ${comment("Ignore the files that are on your include list")}`,
    "",
    "Examples:",
    `  dploy \t\t ${comment("Deploy to the first environment on your dploy.yaml")}`,
    `  dploy dev \t\t ${comment('Deploy to the environment "dev" on your dploy.yaml')}`,
    `  dploy dev stage \t ${comment('Deploy to the environments "dev" and "stage" on your dploy.yaml')}`,
    `  dploy dev stage -i \t ${comment('Deploy to the environments "dev" and "stage" on your dploy.yaml and ignore the "include" parameter')}`,
    `  dploy dev -c \t\t ${comment('Mark the environment "dev" as up to date without uploading the files')}`,
    `  dploy install \t ${comment("Install dploy files")}`,
    `  dploy -h \t\t ${comment("Show the instructions")}`,
  ].join("\n");
}
