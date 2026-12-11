/**
 * patch-topics-es.js
 * Traduce los `topic` de un _es.json existente usando tópicos únicos
 * (evita re-traducir todas las preguntas).
 *
 * Uso:  node patch-topics-es.js ab900
 *       node patch-topics-es.js all
 */

const { chromium } = require('playwright');
const fs   = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'public', 'data');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function translateText(page, text) {
  if (!text || !text.trim()) return text;
  const url = `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(text)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try { await page.waitForSelector('.ryNqvb', { timeout: 8000 }); } catch { await sleep(1500); }
  const result = await page.evaluate(() => {
    const el = document.querySelector('.ryNqvb') || document.querySelector('.lRu31');
    return el ? el.innerText.trim() : '';
  });
  return result || text;
}

async function patchExam(examKey, page) {
  const esFile = path.join(DATA_DIR, `exam_${examKey}_es.json`);
  if (!fs.existsSync(esFile)) {
    console.log(`  ⏭  ${examKey}: no tiene _es.json, saltando`);
    return;
  }

  const esData = JSON.parse(fs.readFileSync(esFile, 'utf-8'));
  const questions = esData.questions || [];

  // Recopilar tópicos únicos en inglés (los que aún no están traducidos)
  const uniqueTopics = [...new Set(questions.map(q => q.topic).filter(Boolean))];
  const needsTranslation = uniqueTopics.filter(t => /[a-zA-Z]{5,}/.test(t)); // tiene palabras en inglés

  if (needsTranslation.length === 0) {
    console.log(`  ✅  ${examKey}: tópicos ya traducidos`);
    return;
  }

  console.log(`  🌐  ${examKey}: ${needsTranslation.length} tópicos únicos a traducir`);

  const topicMap = {};
  for (const topic of needsTranslation) {
    process.stdout.write(`    "${topic.slice(0, 60)}"... `);
    try {
      topicMap[topic] = await translateText(page, topic);
      console.log(`→ "${topicMap[topic].slice(0, 60)}"`);
    } catch (e) {
      topicMap[topic] = topic;
      console.log(`⚠ (error: ${e.message.slice(0, 40)})`);
    }
    await sleep(600);
  }

  // Aplicar traducciones a todas las preguntas
  esData.questions = questions.map(q => ({
    ...q,
    topic: q.topic ? (topicMap[q.topic] || q.topic) : q.topic,
  }));

  fs.writeFileSync(esFile, JSON.stringify(esData, null, 2), 'utf-8');
  console.log(`  ✅  ${examKey}: tópicos actualizados en ${path.basename(esFile)}`);
}

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.log('Uso: node patch-topics-es.js <exam_key|all>');
    process.exit(0);
  }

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
