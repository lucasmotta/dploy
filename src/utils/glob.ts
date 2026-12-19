import { globSync } from "node:fs";

const cache = new Map<string, RegExp>();

/**
 * Convert a glob pattern to a regular expression.
 * Supports `**`, `*`, `?`, `[...]` character classes and `{a,b}` alternatives.
 * Dotfiles are matched like any other file (same as minimatch's `{ dot: true }`).
 */
export function globToRegExp(pattern: string): RegExp {
  let re = "";
  let braceDepth = 0;

  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]!;
    switch (char) {
      case "*": {
        if (pattern[i + 1] === "*") {
          const atSegmentStart = i === 0 || pattern[i - 1] === "/";
          let j = i + 2;
          while (pattern[j] === "*") j++;
          if (atSegmentStart && pattern[j] === "/") {
            // "**/" matches zero or more directories
            re += "(?:.*/)?";
            i = j;
          } else if (atSegmentStart && j === pattern.length) {
            // trailing "**" matches everything below
            re += ".*";
            i = j - 1;
          } else {
            re += "[^/]*";
            i = j - 1;
          }
        } else {
          re += "[^/]*";
        }
        break;
      }
      case "?":
        re += "[^/]";
        break;
      case "[": {
        const end = pattern.indexOf("]", i + 2);
        if (end === -1) {
          re += "\\[";
          break;
        }
        let body = pattern.slice(i + 1, end).replace(/\\/g, "\\\\");
        if (body.startsWith("!")) body = "^" + body.slice(1);
        re += `[${body}]`;
        i = end;
        break;
      }
      case "{":
        braceDepth++;
        re += "(?:";
        break;
      case "}":
        if (braceDepth > 0) {
          braceDepth--;
          re += ")";
        } else {
          re += "\\}";
        }
        break;
      case ",":
        re += braceDepth > 0 ? "|" : ",";
        break;
      case "\\":
        if (i + 1 < pattern.length) re += escape(pattern[++i]!);
        break;
      default:
        re += escape(char);
    }
  }

  return new RegExp(`^${re}$`);
}

function escape(char: string): string {
  return char.replace(/[.+^${}()|[\]\\/-]/g, "\\$&");
}

/** Test a path against a glob pattern (dotfiles included). */
export function matchGlob(file: string, pattern: string): boolean {
  let re = cache.get(pattern);
  if (!re) {
    re = globToRegExp(pattern);
    cache.set(pattern, re);
  }
  return re.test(file);
}

/** List the files (not directories) matching a glob, relative to `cwd`, with forward slashes. */
export function expandFiles(pattern: string, cwd = process.cwd()): string[] {
  return globSync(pattern, { cwd, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const full = `${entry.parentPath}/${entry.name}`.replace(/\\/g, "/");
      const root = cwd.replace(/\\/g, "/").replace(/\/$/, "");
      return full.startsWith(root + "/") ? full.slice(root.length + 1) : full;
    })
    .sort();
}
