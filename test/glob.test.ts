import { describe, expect, it } from "vitest";
import { matchGlob } from "../src/utils/glob.ts";

describe("matchGlob", () => {
  it.each([
    ["index.html", "*.html", true],
    ["a/index.html", "*.html", false],
    ["a/b/index.html", "**/*.html", true],
    ["index.html", "**/*.html", true],
    [".env", ".env", true],
    [".htaccess", "*", true],
    ["a/.git/config", "**/.git/**", true],
    ["node_modules/x/y.js", "node_modules/**", true],
    ["src/app.ts", "src/*.{ts,js}", true],
    ["src/app.css", "src/*.{ts,js}", false],
    ["file1.txt", "file?.txt", true],
    ["file10.txt", "file?.txt", false],
    ["a.txt", "[ab].txt", true],
    ["c.txt", "[!ab].txt", true],
    ["a.b", "a.b", true],
    ["axb", "a.b", false],
  ])("%s ~ %s → %s", (file, pattern, expected) => {
    expect(matchGlob(file, pattern)).toBe(expected);
  });
});
