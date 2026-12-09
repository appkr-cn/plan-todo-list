/**
 * 端到端自测：用真实 Chrome 走一遍 创建 → 打卡 → 归档 → 记录 → 设置。
 * 运行：node tools/e2e.mjs  （需要 API 已在 http://localhost:3001 启动）
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = process.env.BASE || 'http://localhost:3001';
const OUT = path.resolve('docs/screenshots');
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
let step = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`${String((step += 1)).padStart(2, '0')}. ${m}`);
function assert(cond, msg) {
  if (!cond) throw new Error(`断言失败 → ${msg}`);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  defaultViewport: { width: 430, height: 932, deviceScaleFactor: 2 },
});

const page = await browser.newPage();
page.setDefaultTimeout(10000);
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const count = (sel) => page.$$eval(sel, (els) => els.length).catch(() => 0);
const text = (sel) => page.$eval(sel, (el) => el.textContent.trim()).catch(() => '');
const clickText = async (sel, needle) => {
  const handles = await page.$$(sel);
  for (const h of handles) {
    const t = await h.evaluate((el) => el.textContent.trim());
    if (t.includes(needle)) {
      await h.click();
      return true;
    }
  }
  throw new Error(`未找到包含「${needle}」的元素 ${sel}`);
};

try {
  /* 1. 首页空状态 */
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.create-bar');
  log('首页加载完成，显示「创建日程」');
  assert((await count('.cell')) === 0, '未创建日程时不应出现状态色块');
  await shot('01-home-empty');

  /* 2. 打开创建弹窗，检查五个时段 */
  await page.click('.create-bar');
  await page.waitForSelector('.sheet');
  await wait(360);
  log('创建弹窗已打开');
  assert((await count('.pick-group')) === 5, '创建弹窗应展示 5 个时段');
  await shot('02-create-sheet');

  /* 3. 选择项目 */
  let groups = await page.$$('.pick-group');
  let chips0 = await groups[0].$$('.chip');
  await chips0[0].click();
  await chips0[1].click();
  let chips1 = await groups[1].$$('.chip');
  await chips1[0].click();
  await wait(200);
  log('已选中 早上 2 项 / 上午 1 项');
  await shot('03-create-selected');

  /* 4. 点遮罩 → 二次确认 */
  await page.mouse.click(8, 8);
  await page.waitForSelector('.confirm-text');
  const confirmText = await text('.confirm-text');
  log(`点空白处关闭触发二次确认：${confirmText}`);
  assert(confirmText.includes('草稿'), '二次确认应说明草稿保留');
  await shot('04-close-confirm');

  /* 5. 继续编辑 → 再次关闭 */
  await clickText('.confirm-actions .btn', '继续编辑');
  await page.waitForFunction(() => !document.querySelector('.confirm-text'));
  log('点「继续编辑」回到弹窗');

  await page.mouse.click(8, 8);
  await page.waitForSelector('.confirm-text');
  await clickText('.confirm-actions .btn', '关闭');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  log('再次关闭并确认，弹窗已关闭');

  /* 6. 重新打开，草稿应保留 */
  await page.click('.create-bar');
  await page.waitForSelector('.sheet');
  const restored = await count('.chip.active');
  log(`重新打开后草稿恢复 ${restored} 个选中项`);
  assert(restored === 3, '草稿应恢复 3 个已选项目');
  await shot('05-draft-restored');

  /* 7. 生成日程 */
  await clickText('.sheet-foot .btn', '生成当天日程清单');
  await page.waitForSelector('.pgroup');
  await wait(300);
  const pathname = await page.evaluate(() => location.pathname);
  log(`生成成功，跳转到 ${pathname}`);
  assert(pathname === '/schedule', '生成后应进入日程打卡页');
  const totalChecks = await count('.inline-check');
  log(`打卡清单共 ${totalChecks} 项`);
  assert(totalChecks === 3, '应按所选生成 3 个打卡项');
  await shot('06-schedule');

  /* 8. 填写时段小结 */
  await page.type('.note', '早上状态不错');
  await wait(800);
  log('时段小结已输入并触发自动保存');

  /* 9. 逐项打卡 → 全部完成后自动归档 */
  let rest = await page.$$('.inline-check:not(.done)');
  while (rest.length) {
    await rest[0].click();
    await wait(260);
    rest = await page.$$('.inline-check:not(.done)');
  }
  await page.waitForSelector('.archived');
  log('全部打卡完成，页面显示「已归入记录」');
  await shot('07-schedule-done');

  /* 10. 记录页 */
  await page.click('a[href="/records"]');
  await page.waitForSelector('.rec-row');
  await wait(400);
  const firstDate = await text('.rec-row .rec-day');
  const recCount = await count('.rec-row');
  log(`记录页共 ${recCount} 天，首条为 ${firstDate}`);
  assert(recCount >= 1, '记录页应有数据');
  await shot('08-records');

  /* 11. 记录详情 */
  await page.click('.rec-row');
  await page.waitForSelector('.detail-overall');
  await wait(420);
  const detailNote = await text('.note-readonly');
  log(`历史详情已打开，读取到小结：${detailNote || '（空）'}`);
  assert(detailNote.includes('早上状态不错'), '历史详情应保留时段小结');
  await shot('09-record-detail');
  await page.mouse.click(8, 8);
  await wait(400);

  /* 12. 首页状态色块 + 月视图 */
  await page.click('a[href="/"]');
  await page.waitForSelector('.status-bar');
  const cells = await count('.cell');
  const doneCells = await count('.cell.is-done');
  const todayDone = await count('.day.is-done');
  log(`首页状态条 ${cells} 个色块（已完成 ${doneCells}），月视图高亮 ${todayDone} 天`);
  assert(cells === 5, '首页应展示 5 个时段色块');
  assert(todayDone >= 1, '月视图应标记今天');
  await shot('10-home-active');

  /* 13. 设置 → 时段管理 */
  await page.click('a[href="/settings"]');
  await page.waitForSelector('.row');
  await shot('11-settings');

  await page.click('a[href="/settings/periods"]');
  await page.waitForSelector('.period-edit');
  const editCount = await count('.period-edit');
  log(`时段管理加载 ${editCount} 个时段`);
  assert(editCount === 5, '时段管理应有 5 个时段');
  const firstPeriod = (await page.$$('.period-edit'))[0];
  const chipsBefore = await firstPeriod.$$eval('.chip.active', (els) => els.length);
  await (await firstPeriod.$('.chips .chip')).click();
  await clickText('.sub-action', '保存');
  await page.waitForSelector('.toast');
  log(`切换一个绑定项目并保存成功（原 ${chipsBefore} 项）`);
  await shot('12-period-settings');

  /* 14. 设置 → 项目管理 增删 */
  await page.click('.sub-head .back');
  await page.waitForSelector('.row');
  await page.click('a[href="/settings/items"]');
  await page.waitForSelector('.item-card');
  await clickText('.sub-action', '新增');
  await page.waitForSelector('.field .input');
  const inputs = await page.$$('.field .input');
  await inputs[0].type('测试项目');
  await clickText('.sheet-foot .btn', '保存');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await wait(300);
  const hasNew = await page.evaluate(() =>
    [...document.querySelectorAll('.item-label')].some((el) => el.textContent.includes('测试项目'))
  );
  log(`新增项目成功：${hasNew}`);
  assert(hasNew, '项目管理应出现新增项目');
  await shot('13-item-settings');

  /* 15. 删除刚建的项目：卡片 → 编辑弹层 → 删除项目 → 确认 */
  await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.item-card')];
    const target = cards.find((r) => r.textContent.includes('测试项目'));
    target?.querySelector('.item-edit')?.click();
  });
  await page.waitForSelector('.sheet .link-danger');
  await page.click('.sheet .link-danger');
  await page.waitForSelector('.sheet .btn-danger');
  await wait(300);
  await page.click('.sheet .btn-danger');
  await page.waitForFunction(() => !document.querySelector('.sheet'));
  await wait(300);
  const gone = await page.evaluate(
    () => ![...document.querySelectorAll('.item-label')].some((el) => el.textContent.includes('测试项目'))
  );
  log(`删除项目成功：${gone}`);
  assert(gone, '新增项目应被删除');

  console.log('\n✅ 全部流程通过');
} catch (e) {
  console.error(`\n❌ ${e.message}`);
  await shot('99-failure').catch(() => {});
  process.exitCode = 1;
} finally {
  if (errors.length) {
    console.error('\n页面运行时错误：');
    errors.forEach((e) => console.error(' -', e));
    process.exitCode = 1;
  }
  await browser.close();
}
