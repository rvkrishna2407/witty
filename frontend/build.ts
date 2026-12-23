import tailwind from "bun-plugin-tailwind";
import { rm } from "node:fs/promises";
import path from "node:path";

const outdir = path.join(process.cwd(), "dist");
await rm(outdir, { recursive: true, force: true });

const publicEnvNames = [
  "BUN_PUBLIC_SUPABASE_URL",
  "BUN_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
] as const;
const publicEnv = Object.fromEntries(
  publicEnvNames.map((name) => {
    const value = process.env[name];
    if (!value) {
      throw new Error(`${name} must be set before building.`);
    }
    if (name === "BUN_PUBLIC_SUPABASE_URL") {
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        throw new Error(
          "BUN_PUBLIC_SUPABASE_URL must be a valid Supabase project URL.",
        );
      }
      if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co")) {
        throw new Error(
          "BUN_PUBLIC_SUPABASE_URL must point to your Supabase project, not the backend service.",
        );
      }
    }
    return [`process.env.${name}`, JSON.stringify(value)];
  }),
);
publicEnv["process.env.BUN_PUBLIC_BACKEND_URL"] = JSON.stringify(
  process.env.BUN_PUBLIC_BACKEND_URL ??
    (process.env.VERCEL === "1"
      ? "https://witty-2r1x.onrender.com"
      : "http://localhost:3001"),
);

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind],
  minify: true,
  target: "browser",
  sourcemap: "linked",
  define: {
    ...publicEnv,
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

for (const output of result.outputs) {
  console.log(` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`);
}
