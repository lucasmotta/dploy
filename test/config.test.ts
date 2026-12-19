import { describe, expect, it } from "vitest";
import { resolveConfig } from "../src/config.ts";

describe("resolveConfig", () => {
  it("applies the defaults", () => {
    const config = resolveConfig({ host: "example.com" });
    expect(config).toMatchObject({
      scheme: "ftp",
      port: 21,
      secure: false,
      slots: 1,
      revision: ".rev",
      path: { local: "", remote: "" },
      exclude: [],
      include: {},
    });
  });

  it("uses port 22 for sftp", () => {
    expect(resolveConfig({ host: "h", scheme: "sftp" }).port).toBe(22);
  });

  it("adds trailing slashes to the paths", () => {
    const config = resolveConfig({ host: "h", path: { local: "release", remote: "public_html" } });
    expect(config.path).toEqual({ local: "release/", remote: "public_html/" });
  });

  it("treats a local path of '/' as the repository root", () => {
    expect(resolveConfig({ host: "h", path: { local: "/" } }).path.local).toBe("");
  });

  it("normalizes the branch setting to a list", () => {
    expect(resolveConfig({ host: "h", branch: "main" }).branch).toEqual(["main"]);
  });
});
