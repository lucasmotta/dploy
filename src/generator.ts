import { appendFile, chmod, copyFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { paint } from "./utils/color.ts";

/** Folder holding the dploy.yaml and post-commit templates (works from src/ and lib/) */
const templates = path.resolve(import.meta.dirname, "../generator");

/** `dploy install`: create the dploy.yaml and the git post-commit hook */
export async function generate(): Promise<boolean> {
  console.log(paint("Installing ", "yellow") + paint("DPLOY", "bold", "yellow") + paint("...", "yellow"));

  if (!existsSync("dploy.yaml")) {
    await copyFile(path.join(templates, "dploy.yaml"), "dploy.yaml");
  }

  if (!(await generatePostCommit())) return false;

  console.log(paint("Done!", "bold", "green") + paint(" Your project is ready to ", "green") + paint("DEPLOY", "green", "bold") + paint(" :) ", "green"));
  return true;
}

async function generatePostCommit(): Promise<boolean> {
  // Ignore the installation if it's not a git repository
  if (!existsSync(".git")) return true;

  const fileName = ".git/hooks/post-commit";
  let content = await readFile(path.join(templates, "post-commit"), "utf8");

  if (existsSync(fileName)) {
    const fileData = await readFile(fileName, "utf8");
    // The command is already in the hook
    if (fileData.toLowerCase().includes("dploy")) return true;
    // Remove the shebang if it's already there
    if (fileData.includes("#!/bin/bash")) content = content.replaceAll("#!/bin/bash", "");
  }

  try {
    await appendFile(fileName, content);
    await chmod(fileName, 0o755);
    return true;
  } catch (error) {
    console.log(paint("Error:", "bold", "red"), paint("The post-commit file could not be created. Check the permissions of the folder.", "red"));
    console.log(`\t ${error}`);
    return false;
  }
}
