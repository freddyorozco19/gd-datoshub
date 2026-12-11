/**
 * patch-options-es.js
 * Re-traduce las opciones que quedaron en inglés en un _es.json.
 * Usa saltos de línea como separador (más robusto que caracteres especiales).
 *
 * Uso:  node patch-options-es.js ab900
 *       node patch-options-es.js all
 */

const { chromium } = require('playwright');
const fs   = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'public', 'data');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const isEnglish = t => /[a-zA-Z]{5,}/.test(t || '');

async function translateBlock(page, lines) {
  const text = lines.join('\n');
  if (!text.trim()) return lines;

  const url = `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(text)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try { await page.waitForSelector('.ryNqvb', { timeout: 8000 }); } catch { await sleep(1500); }

  const result = await page.evaluate(() => {
    const el = document.querySelector('.ryNqvb') || document.querySelector('.lRu31');
    return el ? el.innerText.trim() : '';
  });

  if (!result) return lines;
  const translated = result.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  // Si coincide el número de líneas, perfecto; si no, devolvemos lo que haya y rellenamos con originales
  return lines.map((orig, i) => translated[i] || orig);
}

async function patchExam(examKey, page) {
  const srcFile = path.join(DATA_DIR, `exam_${examKey}.json`);
  const esFile  = path.join(DATA_DIR, `exam_${examKey}_es.json`);
  if (!fs.existsSync(esFile)) { console.log(`  ⏭  ${examKey}: sin _es.json`); return; }

  const src   = JSON.parse(fs.readFileSync(srcFile, 'utf-8'));
  const esData = JSON.parse(fs.readFileSync(esFile, 'utf-8'));

  const srcMap = {};
  src.questions.forEach(q => { srcMap[q.number] = q; });

  let patchedCount = 0;

  for (const q of esData.questions) {
    if (!q.options?.length) continue;
    const srcQ = srcMap[q.number];
    if (!srcQ) continue;

    // Detectar opciones sin traducir (idénticas al original o con palabras inglesas)
    const needsPatch = q.options.some((opt, i) => opt === srcQ.options?.[i] && isEnglish(opt));
    if (!needsPatch) continue;

    process.stdout.write(`  Q${q.number} (${q.options.length} opts)... `);
    try {
      const translated = await translateBlock(page, q.options);
      q.options = translated;
      patchedCount++;
      console.log('✓');
    } catch (e) {
      console.log(`⚠ ${e.message.slice(0, 50)}`);
    }
    await sleep(700);
  }

  if (patchedCount > 0) {
    fs.writeFileSync(esFile, JSON.stringify(esData, null, 2), 'utf-8');
    console.log(`  ✅  ${examKey}: ${patchedCount} preguntas parcheadas`);
  } else {
    console.log(`  ✅  ${examKey}: opciones ya traducidas`);
  }
}

async function main() {
  const arg = process.argv[2];
  if (!arg) { console.log('Uso: node patch-options-es.js <exam_key|all>'); process.exit(0); }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'es-CO',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  await page.goto('https://translate.google.com', { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  try {
    const btn = page.locator('button:has-text("Accept all"), button:has-text("Aceptar todo")').first();
    if (await btn.isVisible({ timeout: 3000 })) { await btn.click(); await sleep(800); }
  } catch {}

  if (arg === 'all') {
    const files = fs.readdirSync(DATA_DIR)
      .filter(f => f.endsWith('_es.json') && !f.includes('_links'))
      .map(f => f.replace(/^exam_/, '').replace(/_es\.json$/, ''));
    for (const key of files) {
      console.log(`\n📄  ${key}`);
      await patchExam(key, page);
    }
  } else {
    console.log(`\n📄  ${arg}`);
    await patchExam(arg, page);
  }

  await browser.close();
  console.log('\n🎉  Listo.');
}

main().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
