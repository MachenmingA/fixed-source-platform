import { test, expect } from '@playwright/test';

test.use({ channel: 'msedge' });

test('mobile: run decision without overflow or console errors', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await page.selectOption('#engine-select', 'heuristic');
  await expect(page.locator('.qcard')).toHaveCount(3);
  await page.locator('#run-btn').click();
  await expect(page.locator('.result')).toHaveCount(3);
  await page.waitForTimeout(700);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('mobile-results.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test.describe('desktop', () => {
  test('threshold, export, escaping, validation, empty state', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const errors = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/');
    await page.selectOption('#engine-select', 'heuristic');
    await page.locator('#run-btn').click();
    await expect(page.locator('.result')).toHaveCount(3);

    const fillWidth = await page.locator('.score-bar-row .fill').first().evaluate(
      (element) => element.getBoundingClientRect().width,
    );
    expect(fillWidth).toBeGreaterThan(0);

    await page.evaluate(() => {
      const slider = document.querySelector('#threshold-range');
      slider.value = '50';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#threshold-value')).toHaveText('0.50');
    expect(await page.locator('.route.auto').count()).toBeGreaterThanOrEqual(2);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#export-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^jev-decision-\d+\.json$/);

    await page.locator('.qcard [data-field="prompt"]').first().fill('<img src=x onerror="window.__xss=1">');
    await page.locator('#run-btn').click();
    await expect(page.locator('.result').first()).toContainText('<img src=x');
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();

    await page.locator('[data-add="choice"]').click();
    const lastCard = page.locator('.qcard').last();
    await lastCard.locator('[data-opt-label]').nth(0).fill('');
    await lastCard.locator('[data-opt-label]').nth(1).fill('');
    await page.locator('#run-btn').click();
    await expect(page.locator('#toast')).toContainText('至少需要 2 个非空选项');

    while (await page.locator('.qcard').count()) {
      await page.locator('.qcard [data-act="delete"]').first().click();
    }
    await expect(page.locator('#run-btn')).toBeDisabled();

    expect(errors).toEqual([]);
  });
});
