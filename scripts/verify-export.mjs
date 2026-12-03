import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** Reject a stale export directory before it can be packaged for hosting. */
async function verifyExport() {
  const configuration = (await import(pathToFileURL(resolve("next.config.mjs")))).default;
  const manifest = JSON.parse(await readFile(".openai/hosting.json", "utf8"));
  const expected = configuration.output === "export" ? (configuration.distDir ?? "out") : undefined;
  if (!expected || manifest.static?.directory !== expected)
    throw new Error("Next.js export destination and hosting static directory differ.");
  const html = await readFile(resolve(expected, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((match) => match[1]);
  let capabilityFound = false;
  for (const script of scripts) {
    const basePath = configuration.basePath ?? "";
    if (!script.startsWith(basePath + "/"))
      throw new Error("Exported script is missing the configured base path.");
    const content = await readFile(resolve(expected, "." + script.slice(basePath.length)), "utf8");
    if (content.includes("ตรวจยอดก่อนนำเข้า")) capabilityFound = true;
  }
  if (!capabilityFound)
    throw new Error("The exported entry bundle is stale: SCB import capability is absent.");
  await stat(resolve(expected, "pdf.worker.min.mjs"));
  console.log("Verified current Next.js export, referenced scripts, and local PDF worker.");
}

await verifyExport();
