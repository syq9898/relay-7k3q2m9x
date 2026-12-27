const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'https://studio.tripo3d.ai/3d-model/188b4cf4-df02-4256-a837-d494937358d8?utm_campaign=3d_model&invite_code=ONU0AK';
(async () => {
  const log = [];
  const b = await chromium.launch({ headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  const page = await ctx.newPage();
  page.on('response', async r => {
    const u = r.url();
    if (/api\.tripo3d|\.glb|\.gltf|download|gallery|3d-model/i.test(u) && r.request().resourceType() !== 'image') {
      let ct = r.headers()['content-type'] || '';
      let body = '';
      if (/json|text/.test(ct)) { try { body = (await r.text()).slice(0, 6000); } catch (e) {} }
      log.push({ status: r.status(), url: u, ct, body });
    }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(15000);
  try { fs.writeFileSync('body.txt', await page.evaluate(() => document.body.innerText)); } catch (e) { log.push({ bodyErr: String(e) }); }
  try { await page.screenshot({ path: 'shot.png', fullPage: false }); } catch (e) {}
  const cands = page.locator('button, a');
  const n = await cands.count();
  log.push({ buttons: n });
  for (let i = 0; i < n; i++) {
    const el = cands.nth(i);
    let t = '';
    try { t = ((await el.innerText({ timeout: 800 })) || '').trim(); } catch (e) {}
    if (t && /download|下载|export|导出|\.glb|\.stl|3mf/i.test(t) && t.length < 50) {
      log.push({ click: t });
      const dlPromise = page.waitForEvent('download', { timeout: 20000 }).catch(e => null);
      try { await el.click({ timeout: 3000 }); } catch (e) { log.push({ clickErr: String(e).slice(0, 200) }); }
      const dl = await dlPromise;
      if (dl) {
        try { await dl.saveAs('model_download.bin'); log.push({ saved: 'model_download.bin', suggested: dl.suggestedFilename() }); } catch (e) { log.push({ saveErr: String(e).slice(0, 200) }); }
        break;
      }
      await page.waitForTimeout(2000);
      try { fs.writeFileSync('body2.txt', await page.evaluate(() => document.body.innerText)); } catch (e) {}
    }
  }
  fs.writeFileSync('netlog.json', JSON.stringify(log, null, 1));
  await b.close();
})().catch(e => { try { fs.writeFileSync('error.txt', String(e && e.stack || e)); } catch (_) {} process.exit(1); });
