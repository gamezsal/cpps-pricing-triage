import { chromium } from "playwright";
import fs from "fs";
import path from "path";

const BASE_URL = "http://localhost:3000";
const OUT_DIR = path.join(process.cwd(), "docs", "demos");

fs.mkdirSync(OUT_DIR, { recursive: true });

async function pause(ms = 1200) {
  return new Promise((r) => setTimeout(r, ms));
}

async function recordScenario(
  name: string,
  steps: (page: import("playwright").Page) => Promise<void>
) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: {
      dir: OUT_DIR,
      size: { width: 1280, height: 720 },
    },
  });

  const page = await context.newPage();
  const video = page.video();

  try {
    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await pause(1200);
    await steps(page);
    await pause(1200);
  } finally {
    await context.close();
    await browser.close();
  }

  // Rename Playwright's random UUID filename to a clean scenario name
  if (video) {
    const rawPath = await video.path();
    const targetPath = path.join(OUT_DIR, `${name}.webm`);
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
    fs.renameSync(rawPath, targetPath);
    console.log(`Saved: ${targetPath}`);
  }
}

async function main() {
  // 1. Delegation: KPI strip + Auto-Cleared routine noise
  await recordScenario("01-kpi-auto-clear", async (page) => {
    await page.getByRole("button", { name: "Auto-Cleared" }).click();
    await pause(1000);
    await page.locator("#queueBody tr").first().click();
    await pause(2500);
    await page.locator("#closeDrawer").click();
  });

  // 2. Delegation: Hard circuit-breaker (Supplier Hold >15%)
  await recordScenario("02-supplier-cost-hold", async (page) => {
    await page.getByRole("button", { name: "Supplier Hold" }).click();
    await pause(1000);
    await page.locator("#queueBody tr").first().click();
    await pause(2500);
    await page.locator("#closeDrawer").click();
  });

  // 3. Discernment: Null competitor benchmark (NPI escalation)
  await recordScenario("03-missing-benchmark", async (page) => {
    await page.getByRole("button", { name: "Escalate Analyst" }).click();
    await pause(1000);
    // Open the first escalated row (or one with NULL benchmark if present)
    await page.locator("#queueBody tr").first().click();
    await pause(2500);
    await page.locator("#closeDrawer").click();
  });

  // 4. Diligence: HITL Override guardrail (reject empty, then accept with reason code)
  await recordScenario("04-hitl-override-guardrail", async (page) => {
    await page.getByRole("button", { name: "Pending Review" }).click();
    await pause(1000);
    await page.locator("#queueBody tr").first().click();
    await pause(1200);
    // Attempt override WITHOUT reason code -> shows validation error
    await page.getByRole("button", { name: "Override" }).click();
    await pause(1800);
    // Select reason code and submit -> seals into RVF witness chain
    await page.locator("#reasonCode").selectOption("COMPETITIVE_MATCH");
    await pause(800);
    await page.getByRole("button", { name: "Override" }).click();
    await pause(1800);
  });

  console.log("\nAll 4 demo videos recorded in docs/demos/");
}

main().catch((err) => {
  console.error("Recording failed:", err);
  process.exit(1);
});