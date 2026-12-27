const { chromium } = require('playwright');
const fs = require('fs');
const URL = 'https://studio.tripo3d.ai/3d-model/188b4cf4-df02-4256-a837-d494937358d8?utm_campaign=3d_model&invite_code=ONU0AK';
const UUID = '188b4cf4-df02-4256-a837-d494937358d8';
(async () => {
  const probes = {};
  async function probe(name, url, opts) {
    try { const r = await fetch(url, opts); const t = await r.text(); probes[name] = { status: r.status, ct: r.headers.get('content-type'), body: t.slice(0, 12000) }; }
    catch (e) { probes[name] = { err: String(e) }; }
  }
  await probe('gallery_list', 'https://api.tripo3d.ai/v2/studio/gallery/list', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' }, body: '{}' });
  await probe('detail_v3', 'https://api.tripo3d.ai/v2/studio/project/detail/v3/' + UUID, {});
  await probe('detail_v2', 'https://api.tripo3d.ai/v2/studio/project/detail/' + UUID, {});
  await probe('export_public', 'https://api.tripo3d.ai/v2/studio/operation/export-public-model', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0' }, body: JSON.stringify({ project_id: UUID, format: 'gltf' }) });
  fs.writeFileSync('probes.json', JSON.stringify(probes, null, 1));
  const log = [];
  const b = await chromium.launch({ headless: false, args: ['--disable-blink-features=AutomationControlled', '--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: 'en-US', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => undefined }); });
  const page = await ctx.newPage();
  page.on('response', async r => {
    const u = r.url();
    if (/api\.tripo3d|\.glb|\.gltf|download|gallery|3d-model/i.test(u) && r.request().resourceType() !== 'image') {
      let ct = r.headers()['content-type'] || '';
      let body = '';
      if (/json|text/.test(ct)) { try { body = (await r.text()).slice(0, 8000); } catch (e) {} }
      log.push({ status: r.status(), url: u, ct, body });
    }
  });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(20000);
  try { fs.writeFileSync('body.txt', await page.evaluate(() => document.body.innerText)); } catch (e) { log.push({ bodyErr: String(e) }); }
  try { await page.screenshot({ path: 'shot.png', fullPage: false }); } catch (e) {}
  const cands = page.locator('button, a');
  const n = await cands.count();
  log.push({ buttons: n });
  for (let i = 0; i < n; i++) {
    const el = cands.nth(i);
    let t = '';
    try { t = ((await el.innerText({ timeout: 800 })) || '').trim(); } catch (e) {}
    if (t) log.push({ btn: t.slice(0, 60) });
    if (t && /download|下载|export|导出|\.glb|\.stl|3mf/i.test(t) && t.length < 50) {
      log.push({ click: t });
      const dlPromise = page.waitForEvent('download', { timeout: 25000 }).catch(e => null);
      try { await el.click({ timeout: 3000 }); } catch (e) { log.push({ clickErr: String(e).slice(0, 200) }); }
      const dl = await dlPromise;
      if (dl) {
        try { await dl.saveAs('model_download.bin'); log.push({ saved: 'model_download.bin', suggested: dl.suggestedFilename() }); } catch (e) { log.push({ saveErr: String(e).slice(0, 200) }); }
        break;
      }
      await page.waitForTimeout(2500);
      try { fs.writeFileSync('body2.txt', await page.evaluate(() => document.body.innerText)); } catch (e) {}
      try { await page.screenshot({ path: 'shot2.png', fullPage: false }); } catch (e) {}
    }
  }
  fs.writeFileSync('netlog.json', JSON.stringify(log, null, 1));
  await b.close();
})().catch(e => { try { fs.writeFileSync('error.txt', String(e && e.stack || e)); } catch (_) {} process.exit(1); });
