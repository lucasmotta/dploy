import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/**
 * Ask a question on the terminal. When `hidden` is set the typed characters
 * are not echoed (for passwords).
 */
export function ask(question: string, { hidden = false } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    let muted = false;
    const output = new Writable({
      write(chunk, encoding, callback) {
        if (!muted) process.stdout.write(chunk, encoding);
        callback();
      },
    });

    const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY ?? false });
    let answered = false;

    rl.question(question, (answer) => {
      answered = true;
      if (hidden) process.stdout.write("\n");
      rl.close();
      resolve(answer.trim());
    });
    muted = hidden;

    rl.on("close", () => {
      if (!answered) reject(new Error("Prompt aborted"));
    });
  });
}

/** Ask until a non-empty answer is given. */
export async function askRequired(question: string, options?: { hidden?: boolean }): Promise<string> {
  for (;;) {
    const answer = await ask(question, options);
    if (answer) return answer;
  }
}

/** Yes/no question, an empty answer means `defaultValue`. */
export async function confirm(question: string, defaultValue = true): Promise<boolean> {
  for (;;) {
    const answer = (await ask(question)).toLowerCase();
    if (answer === "") return defaultValue;
    if (answer === "y" || answer === "yes") return true;
    if (answer === "n" || answer === "no") return false;
    console.log("The answer should be YES (y) or NO (n).");
  }
}
