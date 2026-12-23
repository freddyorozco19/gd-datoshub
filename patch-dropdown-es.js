/**
 * patch-dropdown-es.js
 * Traduce las opciones de listas desplegables (dropdownOptions y statements[].options)
 * y las escribe en exam_xxx_es.json. Las respuestas siguen calificándose por posición.
 *
 * Uso:  node patch-dropdown-es.js ab730 ab731 ab900
 */
const { chromium } = require('playwright');
const fs   = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'public', 'data');
const SEP   = '\n⬥⬥⬥\n';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function translateText(page, text) {
  const url = `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(text)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try { await page.waitForSelector('.ryNqvb', { timeout: 10000 }); } catch { await sleep(2000); }
  return page.evaluate(() => {
    const el = document.querySelector('.HwtZe') || document.querySelector('.ryNqvb');
    return el ? el.innerText.trim() : '';
  });
}

async function translateAll(page, strings) {
  const out = new Map();
  for (let i = 0; i < strings.length; i += 25) {
    const chunk = strings.slice(i, i + 25);
    let parts = (await translateText(page, chunk.join(SEP))).split(/\s*⬥⬥⬥\s*/);
    if (parts.length !== chunk.length) {
      parts = [];
      for (const s of chunk) parts.push(await translateText(page, s));
    }
    chunk.forEach((s, k) => out.set(s, (parts[k] || '').trim() || s));
    await sleep(800);
  }
  return out;
}

(async () => {
  const keys = process.argv.slice(2);
  if (!keys.length) { console.log('Uso: node patch-dropdown-es.js <clave> [...]'); process.exit(1); }

  const browser = await chromium.launch({ headless: true });
  const page = await (await browser.newContext({ locale: 'es-CO' })).newPage();

  for (const key of keys) {
    const src = JSON.parse(fs.readFileSync(path.join(DATA_DIR, `exam_${key}.json`), 'utf-8'));
    const esFile = path.join(DATA_DIR, `exam_${key}_es.json`);
    const es = JSON.parse(fs.readFileSync(esFile, 'utf-8'));

    const uniq = new Set();
    for (const q of src.questions) {
      (q.dropdownOptions || []).forEach(o => uniq.add(o));
      (q.statements || []).forEach(s => (s.options || []).forEach(o => uniq.add(o)));
    }
    console.log(`${key}: traduciendo ${uniq.size} textos`);
    const tr = await translateAll(page, [...uniq]);
    const map = list => list.map(o => tr.get(o) || o);

    let patched = 0;
    for (const q of src.questions) {
      const x = es.questions.find(e => e.number === q.number);
      if (!x) continue;
      if (q.dropdownOptions) { x.dropdownOptions = map(q.dropdownOptions); patched++; }
      if (q.statements && x.statements && q.statements.some(s => s.options)) {
        x.statements = x.statements.map((s, i) => q.statements[i]?.options ? { ...s, options: map(q.statements[i].options) } : s);
        patched++;
      }
    }
    fs.writeFileSync(esFile, JSON.stringify(es, null, 2));
    console.log(`${key}: ${patched} preguntas actualizadas`);
  }
  await browser.close();
})();
