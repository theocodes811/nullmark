import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'docs/screenshots');

test.describe('Nullmark E2E Demo Script & Privacy Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test('walks full demo script, verifies zero external network & zero PII storage, and captures responsive screenshots', async ({
    page,
    context,
  }) => {
    const externalRequests: string[] = [];
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:4173') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Dashboard & Local Processing Badge
    await expect(page.getByText('Your sensitive data. Your browser. Your control.')).toBeVisible();
    await expect(page.getByRole('button', { name: /100% LOCAL PROCESSING/i })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-dashboard-desktop.png') });

    // 2. Load Sample Data -> Worker scan -> Split diff
    await page.getByRole('button', { name: 'LOAD SAMPLE DATA' }).first().click();
    await expect(page.getByText('Original (Annotated)')).toBeVisible();
    await expect(page.getByText('Total: 18 · Unique: 15')).toBeVisible();
    await page.waitForTimeout(450); // allow 340ms sweep to settle cleanly
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-sanitizer-pseudonym-desktop.png') });

    // 3. Mode switching: Full Mask -> Partial Mask -> Pseudonymize
    await page.getByRole('radio', { name: 'Full Mask' }).click();
    await expect(page.getByText('[REDACTED]').first()).toBeVisible();

    await page.getByRole('radio', { name: 'Partial Mask' }).click();
    await expect(page.getByText('p******@example.com').first()).toBeVisible();
    await expect(page.getByText('10.24.8.XXX').first()).toBeVisible();

    await page.getByRole('radio', { name: 'Pseudonymize' }).click();
    await expect(page.getByText('USER_01').first()).toBeVisible();

    // 4. Mapping Inspector: values hidden by default, explicit reveal works
    await page.getByRole('tab', { name: /Mappings/i }).click();
    const inspector = page.getByRole('complementary', { name: 'Contextual inspector' });
    await expect(inspector.getByText('USER_01')).toBeVisible();
    await expect(inspector.getByText('3 occurrences')).toBeVisible();
    await expect(inspector.getByText('••••••••••••').first()).toBeVisible();
    await page.getByRole('button', { name: 'Reveal original value for USER_01' }).click();
    await expect(inspector.getByText('priya.sharma@example.com')).toBeVisible();
    await page.getByRole('button', { name: 'Hide original value for USER_01' }).click();

    // 5. Analytics View
    await page.getByRole('button', { name: 'Analytics' }).click();
    await expect(page.getByText('Scan Analytics')).toBeVisible();
    await expect(page.getByText('Validation Funnel')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-analytics-desktop.png') });

    // 6. Audit Trail View + Hash Chain Verify + No Raw PII
    await page.getByRole('button', { name: 'Audit Trail' }).click();
    await expect(page.getByText('Local Audit Trail')).toBeVisible();
    await page.getByRole('button', { name: 'Verify Chain' }).click();
    await expect(page.getByText(/SHA-256 hash chain verified/i)).toBeVisible();
    const auditBody = await page.locator('main').innerText();
    expect(auditBody).not.toContain('priya.sharma@example.com');
    expect(auditBody).not.toContain('ABCPD1234F');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-audit-desktop.png') });

    // 7. Privacy & Security Trust Panel
    await page.getByRole('button', { name: 'Privacy & Security' }).click();
    await expect(page.getByText('Live Browser Trust Telemetry')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-privacy-desktop.png') });

    // 8. Sample CSV table view
    await page.getByRole('button', { name: 'Dashboard' }).click();
    await page.getByRole('button', { name: 'LOAD SAMPLE CSV' }).click();
    await expect(page.getByText('17 rows × 7 cols')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-csv-table-desktop.png') });

    // 9. Go offline and repeat text load + download sanitized TXT
    await context.setOffline(true);
    await page.getByRole('button', { name: 'LOAD SAMPLE DATA' }).click();
    await expect(page.getByText('Total: 18 · Unique: 15')).toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download TXT' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^nullmark-sanitized-.*\.txt$/);
    await context.setOffline(false);

    // 10. Responsive tablet & mobile screenshots + light theme
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-sanitizer-tablet.png') });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-sanitizer-mobile.png') });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-sanitizer-light.png') });

    // 11. Reset Session clears sensitive data & storage stays PII-free
    await page.getByRole('button', { name: 'Reset session' }).click();
    await expect(page.getByText('Source Input (Monospace Editor)')).toBeVisible();
    const storageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(storageDump).not.toContain('priya.sharma@example.com');
    expect(storageDump).not.toContain('ABCPD1234F');

    // Assert zero external network requests, zero console errors, zero page errors
    expect(externalRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
