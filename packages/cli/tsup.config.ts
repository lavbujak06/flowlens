import { defineConfig } from "tsup";

// Bundle the schema package and zod into one file so `npx flowlens` has no runtime dependencies.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node18",
  clean: true,
  noExternal: ["@flowlens/schema", "zod"],
  banner: { js: "#!/usr/bin/env node" },
});
