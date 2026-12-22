import { defineConfig } from "tsup";

// Bundle the workspace packages and zod into one file so the `flowlens` command has no runtime dependencies.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node18",
  clean: true,
  noExternal: ["@flowlens/schema", "@flowlens/viewer", "zod"],
  banner: { js: "#!/usr/bin/env node" },
});
