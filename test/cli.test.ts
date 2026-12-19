import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/dploy.ts";
import { parseNameStatus } from "../src/deploy.ts";

describe("parseArgs", () => {
  it("deploys to the first server by default", () => {
    expect(parseArgs([])).toEqual({ servers: [null], options: { ignoreInclude: false, catchup: false } });
  });

  it("separates servers from flags", () => {
    expect(parseArgs(["dev", "-i", "stage", "--catchup"])).toEqual({
      servers: ["dev", "stage"],
      options: { ignoreInclude: true, catchup: true },
    });
  });
});

describe("parseNameStatus", () => {
  it("splits uploads and deletions", () => {
    const stdout = "M\tsrc/a.js\nA\tsrc/b.js\nD\tsrc/c.js\nT\tsrc/d\n\n";
    expect(parseNameStatus(stdout)).toEqual({ upload: ["src/a.js", "src/b.js", "src/d"], delete: ["src/c.js"] });
  });
});
