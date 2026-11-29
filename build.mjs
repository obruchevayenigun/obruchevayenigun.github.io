// Web kodunu www/ klasörüne paketler (Capacitor bu klasörü APK'nın içine koyar).
import * as esbuild from "esbuild";
import { mkdirSync, copyFileSync } from "node:fs";

mkdirSync("www", { recursive: true });
copyFileSync("src/index.html", "www/index.html");
copyFileSync("src/style.css", "www/style.css");

const opts = {
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "esm",
  target: ["chrome90"],
  minify: true,
  sourcemap: false,
  outfile: "www/app.js",
  logLevel: "info",
};

if (process.argv.includes("--serve")) {
  // Bilgisayarda tarayıcıdan denemek için: npm run dev → http://localhost:8000
  const ctx = await esbuild.context(opts);
  await ctx.watch();
  await ctx.serve({ servedir: "www", port: 8000 });
  console.log("http://localhost:8000");
} else {
  await esbuild.build(opts);
}
