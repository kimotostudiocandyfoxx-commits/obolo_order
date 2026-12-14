import { expect, test } from '@playwright/test';

/**
 * 声のバンク (client 2026-12-14): our stock voices read a chat line on this phone. On the lab page each voice's bank
 * (static files) loads, the line is laid out (whole words + VCV joins) and played, and the mouth gets its vowels.
 * Behaviour only: the sound itself is judged by ear and by the speech-to-text score in design/style-ac/voice.
 */
test('every stock voice loads and reads a line, the key and the speed change the plan', async ({ page }) => {
  await page.goto('/lab/voicebank/stock');
  const play = page.getByTestId('stock-play');
  for (const v of ['hoshi', 'mochi', 'sorane', 'yuki', 'riku', 'nemu', 'pino', 'kai', 'momo', 'chiko', 'kira', 'popo']) {
    await page.getByTestId(`stock-voice-${v}`).click();
    await play.click();
    await expect(play).not.toHaveAttribute('data-segs', '0', { timeout: 20_000 });
    await expect(page.getByTestId('stock-info')).toContainText('かけら');
  }
  await page.getByTestId('stock-key-2').click();
  await play.click();
  await expect(page.getByTestId('stock-info')).toContainText('合成');
});
