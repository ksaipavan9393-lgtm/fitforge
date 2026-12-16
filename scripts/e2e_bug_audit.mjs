import { chromium } from 'playwright-core';

const CHROME_PATH =
  process.env.CHROME_PATH ||
  'C:\\Users\\ksaip\\AppData\\Local\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe';
const APP_URL = process.env.APP_URL || 'http://localhost:8081';

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function waitForAppReady(page) {
  await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(
    () => (document.body.innerText || '').trim().length > 10,
    { timeout: 60000 }
  );
  // Wait for splash screen transition if visible
  for (let i = 0; i < 20; i++) {
    const txt = await page.evaluate(() => document.body.innerText || '');
    if (
      txt.includes('Welcome to FitForge') ||
      txt.includes('Good ') ||
      txt.includes('Create Account') ||
      txt.includes('Sign in')
    ) {
      break;
    }
    await page.waitForTimeout(300);
  }
}

async function checkNoHorizontalOverflow(page, label) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  assert(
    scrollWidth <= clientWidth + 2,
    `Horizontal overflow on ${label}: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}`
  );
}

async function checkSideBySideCards(page, leftText, rightText, label) {
  const leftBox = await page.getByText(leftText, { exact: true }).first().boundingBox();
  const rightBox = await page.getByText(rightText, { exact: true }).first().boundingBox();
  assert(leftBox && rightBox, `Missing bounding boxes for ${leftText} / ${rightText} on ${label}`);
  assert(
    leftBox.x + leftBox.width < rightBox.x + 2,
    `Card label overlap on ${label}: ${leftText}(${leftBox.x + leftBox.width}) vs ${rightText}(${rightBox.x})`
  );
  // Check bottom tab dock items stay inside 393px viewport without horizontal clipping
  for (const tabName of ['Today', 'Train', 'Eat', 'Coach']) {
    const tabBox = await page.getByRole('button', { name: tabName }).boundingBox();
    assert(
      tabBox && tabBox.x >= 0 && tabBox.x + tabBox.width <= 393,
      `Bottom tab ${tabName} clipped outside 393px viewport`
    );
  }
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const context = await browser.newContext({
    viewport: { width: 393, height: 851 },
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  page.on('response', (resp) => {
    const status = resp.status();
    if (status >= 400) {
      failedRequests.push(`${status} ${resp.request().method()} ${resp.url()}`);
    }
  });

  const uniqueEmail = `audit_${Date.now()}@fitforge.test`;

  try {
    console.log('1. Opening FitForge Web at', APP_URL);
    await waitForAppReady(page);

    // If an old session lingered, sign out first
    const gearBtn = page.getByLabel('Open profile and settings');
    if (await gearBtn.isVisible().catch(() => false)) {
      await gearBtn.click();
      await page.getByText('Sign Out').click();
      await page.waitForSelector('text=Sign in to FitForge', { timeout: 10000 });
    }

    // 2. Register -> Onboarding Step 1 -> Step 2 -> Step 3 -> Step 4
    console.log('2. Registering', uniqueEmail);
    const getStarted = page.getByText('Get Started');
    if (await getStarted.isVisible().catch(() => false)) {
      await getStarted.click();
    } else {
      await page.getByText('Create account').click();
    }

    await page.getByPlaceholder('Alex Sharma').fill('Audit Athlete');
    await page.getByPlaceholder('you@example.com').fill(uniqueEmail);
    await page.getByPlaceholder('Minimum 8 characters').fill('Password123!');
    const submitReg = page
      .getByText('Continue to Body Metrics')
      .or(page.getByRole('button', { name: 'Create Account' }))
      .first();
    await submitReg.click();

    await page.waitForSelector('text=Body Metrics', { timeout: 15000 });
    await checkNoHorizontalOverflow(page, 'OnboardingStep1');
    await page.getByText('Next: Select Goal').click();

    await page.waitForSelector('text=Primary Fitness Goal', { timeout: 10000 });
    await page.getByText('Next: Activity Level').click();

    await page.waitForSelector('text=Weekly Activeness', { timeout: 10000 });
    await page.getByText('Next: Preferences & Preview').click();

    await page.waitForSelector('text=Preferences & Plan', { timeout: 10000 });
    await page.getByText('Complete Setup').click();

    // 3. Tab 1: Today (HomeScreen)
    console.log('3. Auditing Today (HomeScreen) at 393x851...');
    await page.waitForSelector('text=Good ', { timeout: 15000 });
    await page.waitForSelector('text=Start Workout', { timeout: 10000 });
    await checkNoHorizontalOverflow(page, 'Today');
    await checkSideBySideCards(page, 'Calories', 'Steps', 'Today Top Row');
    await checkSideBySideCards(page, 'Hydration', 'Body Weight', 'Today Bottom Row');

    // Confirm no +500 / +1k buttons remain on Steps card
    const hasOldStepButtons = await page.getByText('+500').isVisible().catch(() => false);
    assert(!hasOldStepButtons, 'Old +500 step button still rendered on Today');

    // Manual corner pencil modal on Steps
    await page.getByLabel('Edit step count').click();
    await page.getByPlaceholder('e.g. 9000').fill('4250');
    await page.getByText('Save Steps').click();
    await page.waitForSelector('text=4,250', { timeout: 10000 });

    // Hydration +250 ml
    await page.getByLabel('Add 250 ml').click();
    await page.waitForSelector('text=250 ml', { timeout: 10000 });

    // 1-Tap Hero Start Workout -> Train -> Log Workout
    console.log('4. Auditing Train Hub (Log Workout -> My Split -> Progress)...');
    await page.getByText('Start Workout').click();
    await page.waitForSelector('text=Split Day Queue', { timeout: 15000 });
    await checkNoHorizontalOverflow(page, 'Train-Log');

    // Filter Chest & log 1 set + complete workout
    await page.getByText('Chest', { exact: true }).last().click();
    await page.getByText('Barbell Bench Press', { exact: true }).last().click();
    await page.waitForSelector('text=Log Set', { timeout: 10000 });
    await page.getByRole('button', { name: 'Log Set' }).last().click();
    const loggedSetsLoc = page.getByText('Logged Sets (1)');
    await loggedSetsLoc.waitFor({ state: 'attached', timeout: 10000 });
    await loggedSetsLoc.scrollIntoViewIfNeeded();
    await page.getByText('Complete', { exact: true }).scrollIntoViewIfNeeded();
    await page.getByText('Complete', { exact: true }).click();
    await page.waitForSelector('text=Workout Complete', { timeout: 10000 });
    await page.getByText('Done', { exact: true }).click();

    // Switch to My Split
    await page.getByText('My Split', { exact: true }).click();
    await page.waitForSelector('text=5-Day Hybrid Split', { timeout: 10000 });
    await checkNoHorizontalOverflow(page, 'Train-Split');

    await page.getByText('+ Build Custom Split').click();
    await page.getByPlaceholder('Split name (e.g., 4-Day Upper/Lower)').fill('Audit Split');
    await page.getByText('+ Barbell Bench Press', { exact: true }).last().click();
    await page.getByText('Save Custom Split').click();
    await page.waitForSelector('text=Audit Split', { timeout: 10000 });

    // Edit custom split
    await page.getByLabel('Edit custom split').click();
    await page.getByPlaceholder('Split name (e.g., 4-Day Upper/Lower)').fill('Audit Split V2');
    await page.getByText('Update Custom Split').click();
    await page.waitForSelector('text=Audit Split V2', { timeout: 10000 });

    // Start Day Workout jumps back to Log Workout cleanly
    await page.getByText('Start Day Workout').click();
    await page.waitForSelector('text=Split Day Queue', { timeout: 10000 });

    // Switch to Progress & log weigh-in
    await page.getByText('Progress', { exact: true }).click();
    const weightTrend = page.getByText('Body Weight Trend');
    await weightTrend.waitFor({ state: 'attached', timeout: 10000 });
    await weightTrend.scrollIntoViewIfNeeded();
    await checkNoHorizontalOverflow(page, 'Train-Progress');
    await page.getByText('+ Weigh-In').click();
    await page.getByPlaceholder('e.g. 84.5').fill('84.8');
    await page.getByText('Save Weigh-In').click();
    await page.getByText('84.8 kg').first().waitFor({ state: 'attached', timeout: 10000 });

    // Verify reload persistence from SQLite
    console.log('4b. Verifying SQLite reload persistence...');
    await waitForAppReady(page);
    await page.waitForSelector('text=4,250', { timeout: 15000 });
    await page.waitForSelector('text=250 ml', { timeout: 10000 });
    await page.waitForSelector('text=84.8 kg', { timeout: 10000 });

    // 5. Tab 3: Eat (NutritionScreen + Custom Food + Recipe Builder)
    console.log('5. Auditing Eat (NutritionScreen, Custom Food, Recipe Builder, Open Food Facts)...');
    await page.getByRole('button', { name: 'Eat' }).click();
    await page.waitForSelector('text=Daily Meal Diary', { timeout: 10000 });
    await checkNoHorizontalOverflow(page, 'Eat');

    // Live search >=3 chars exercising Open Food Facts fallback + local match
    await page.getByLabel('Search foods').fill('nutella');
    await page.waitForTimeout(700);
    await page.getByLabel('Search foods').fill('');

    // Add Custom Food
    await page.getByText('+ Custom Food').click();
    await page.getByPlaceholder('e.g. Air-Fried Chicken Breast or Desi Masala').fill('Air-Fried Spiced Chicken Audit');
    await page.getByLabel('Calories per 100g').fill('175');
    await page.getByLabel('Protein per 100g').fill('30');
    await page.getByLabel('Carbs per 100g').fill('2');
    await page.getByLabel('Fat per 100g').fill('5');
    await page.getByText('Save Custom Food').click();
    await page.waitForSelector('text=Air-Fried Spiced Chicken Audit', { timeout: 10000 });

    // Create & Log Recipe with raw ingredients
    await page.getByText('+ Create Recipe').click();
    await page.getByPlaceholder('e.g. Air-Fried Marinated Chicken Bowl').fill('Audit Chicken Curry Bowl');
    await page.getByLabel('Add Idli').click();
    await page.getByText('Save & Log Recipe').click();
    await page.waitForSelector('text=Audit Chicken Curry Bowl', { timeout: 10000 });

    // Search raw ingredient + newly seeded Indian spice
    await page.getByLabel('Search foods').fill('Green Chilli');
    await page.waitForSelector('text=Green Chilli (Hari Mirch)', { timeout: 10000 });
    await page.getByLabel('Search foods').fill('Garam Masala');
    await page.waitForSelector('text=Garam Masala', { timeout: 10000 });

    // 6. Tab 4: Coach (AICoachScreen)
    console.log('6. Auditing Coach (AICoachScreen)...');
    await page.getByRole('button', { name: 'Coach' }).click();
    await page.waitForSelector('text=FitForge AI Coach', { timeout: 10000 });
    await checkNoHorizontalOverflow(page, 'Coach');

    await page.getByText('Adjust my 5-day split').click();
    await page.getByText('5-Day Hybrid Split Blueprint').waitFor({ state: 'attached', timeout: 15000 });

    await page.getByText('Hit my 180g protein without soya').click();
    const coachMacroReply = page.getByText('Daily Macro Check');
    await coachMacroReply.waitFor({ state: 'attached', timeout: 15000 });
    await coachMacroReply.scrollIntoViewIfNeeded();

    // 7. Profile + Logout + Forgot/Reset Password
    console.log('7. Auditing Profile, Logout, Forgot & Reset Password...');
    await page.getByRole('button', { name: 'Today' }).click();
    await page.getByLabel('Open profile and settings').click();
    await page.waitForSelector('text=Body & Nutrition Targets', { timeout: 10000 });
    await page.getByText('Sign Out').click();
    await page.waitForSelector('text=Sign in to FitForge', { timeout: 10000 });

    await page.getByText('Forgot password?', { exact: true }).last().click();
    await page.getByText('Forgot Password', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByPlaceholder('you@example.com').last().fill(uniqueEmail);
    await page.getByText('Send Reset Token', { exact: true }).click();
    await page.getByText('Enter New Password Now →', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('Enter New Password Now →', { exact: true }).click();
    await page.getByText('Reset Password', { exact: true }).waitFor({ state: 'visible', timeout: 10000 });
    await page.getByPlaceholder('Min 8 characters').fill('NewPassword123!');
    await page.getByText('Update Password', { exact: true }).click();
    await page.getByText('Sign in to FitForge', { exact: true }).last().waitFor({ state: 'visible', timeout: 10000 });

    // 8. Verify seamless guest auto-provisioning ("Explore without signing in")
    console.log('8. Auditing seamless guest auto-provisioning...');
    await page.evaluate(() => localStorage.clear());
    await waitForAppReady(page);
    await page.getByText('Explore without signing in', { exact: true }).click();
    await page.waitForSelector('text=Good ', { timeout: 15000 });
    await page.getByRole('button', { name: 'Coach' }).last().click();
    await page.getByText('Adjust my 5-day split').last().click();
    await page.getByText('5-Day Hybrid Split Blueprint').last().waitFor({ state: 'attached', timeout: 15000 });

    console.log('=== E2E BUG AUDIT SUMMARY ===');
    assert(consoleErrors.length === 0, `Found ${consoleErrors.length} console errors`);
    assert(pageErrors.length === 0, `Found ${pageErrors.length} page errors`);
    assert(failedRequests.length === 0, `Found ${failedRequests.length} HTTP >=400 errors`);
    console.log('ALL PLAYWRIGHT E2E CHECKS PASSED WITH ZERO ERRORS!');
  } finally {
    console.log('Console Errors:', consoleErrors.length);
    consoleErrors.forEach((e) => console.error('  CONSOLE ERROR:', e));
    console.log('Page Errors:', pageErrors.length);
    pageErrors.forEach((e) => console.error('  PAGE ERROR:', e));
    console.log('HTTP >=400 Errors:', failedRequests.length);
    failedRequests.forEach((e) => console.error('  HTTP ERROR:', e));
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
