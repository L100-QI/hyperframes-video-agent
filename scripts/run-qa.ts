import path from "node:path";
import { loadConfig } from "../src/config.js";
import { formatQaSummary, runVideoQa } from "../src/video/qa.js";

async function main(): Promise<void> {
  const jobDirArg = process.argv[2];
  if (!jobDirArg) {
    console.error("用法：tsx scripts/run-qa.ts <job目录>");
    process.exitCode = 2;
    return;
  }
  const config = loadConfig();
  const jobDir = path.resolve(jobDirArg);
  const report = await runVideoQa(jobDir, config);
  console.log(formatQaSummary(report));
  console.log(`抽帧与报告目录：${path.join(jobDir, "output", "frames")} / qa-report.json`);
  if (!report.passed) {
    for (const issue of report.issues) console.error(`- ${issue}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
