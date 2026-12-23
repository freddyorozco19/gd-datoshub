/**
 * translate-exam-es.js
 * Genera exam_xxx_es.json usando Google Translate vía Playwright (gratis, sin límite).
 *
 * Uso:
 *   node translate-exam-es.js az104          ← un examen
 *   node translate-exam-es.js dva_c02_ec     ← examen EC
 *   node translate-exam-es.js all            ← todos los que no tienen _es.json
 *
 * Requiere Playwright: ya instalado en el proyecto (scrapers).
 * Guarda progreso tras cada pregunta — si se interrumpe, retoma donde quedó.
 */

const { chromium } = require('playwright');
const fs   = require('fs');
const path = require('path');

const DATA_DIR   = path.join(__dirname, 'public', 'data');
const SLEEP_MS   = 800;   // pausa entre traducciones
const BATCH_SEP  = '\n⬥⬥⬥\n'; // separador que Google no traduce

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Google Translate: traduce un bloque de texto ──────────────────────────────
// ── Glosario: términos que no se traducen (translation-glossary.json) ─────────
const GLOSSARY = require('./translation-glossary.json').noTraducir
  .slice().sort((x, y) => y.length - x.length);
const GLOSSARY_RE = new RegExp('\\b(' + GLOSSARY.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(s?)\\b', 'gi');

async function translateText(page, text) {
  if (!text || !text.trim()) return text;
  const kept = [];
  const masked = text.replace(GLOSSARY_RE, m => { kept.push(m); return 'XGLS' + (kept.length - 1) + 'X'; });
  const out = await translateRaw(page, masked);
  return out.replace(/X\s?GLS\s?(\d+)\s?X/gi, (_, i) => kept[+i] ?? '');
}

async function translateRaw(page, text) {
  if (!text || !text.trim()) return text;

  const url = `https://translate.google.com/?sl=en&tl=es&op=translate&text=${encodeURIComponent(text)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });

  // Esperar que aparezca la traducción
  try {
    await page.waitForSelector('.ryNqvb', { timeout: 10000 });
  } catch {
    await sleep(2000);
  }

  // Extraer el texto traducido
  const result = await page.evaluate(() => {
    const el = document.querySelector('.ryNqvb') || document.querySelector('.lRu31');
    const full = document.querySelector('.HwtZe') || el;
    return full ? full.innerText.trim() : '';
  });

  return result.trim() || text;
}

// ── Traducir una pregunta completa (un solo viaje al browser por pregunta) ────
async function translateQuestion(page, q) {
  // Construir array de partes con índices registrados para recuperarlas después
  const parts = [];
  const push  = text => { const i = parts.length; parts.push(text || ''); return i; };

  const iTopic       = push(q.topic);
  const iText        = push(q.questionText);
  // la letra (A., B., …) nunca se traduce: se quita antes y se repone después
  const optLetters   = (q.options || []).map(o => (o.match(/^([A-Z][.)]\s*)/) || [''])[0]);
  const iOpts        = (q.options || []).map((o, k) => push(optLetters[k] ? o.slice(optLetters[k].length) : o));
  const caRaw        = (q.correctAnswer || '').trim();
  const iCa          = /^[A-F]{1,6}$/.test(caRaw) || q.statements?.length ? -1 : push(q.correctAnswer);
  const iExpl        = push(q.explanation);
  const iStmts       = (q.statements || []).map(s => push(s.text));

  const block      = parts.join(BATCH_SEP);
  const translated = await translateText(page, block);
  let tParts       = translated.split(/\s*⬥⬥⬥\s*/);
  // Si Google alteró los separadores, se traduce cada parte por separado
  if (tParts.length !== parts.length) {
    tParts = [];
    for (const p of parts) tParts.push(await translateText(page, p));
  }
  const get        = i => i < 0 ? '' : (tParts[i] || '').trim() || parts[i];

  const result = { ...q };

  if (q.topic)         result.topic        = get(iTopic);
  result.questionText                       = get(iText);
  if (q.options?.length) result.options    = iOpts.map((i, k) => optLetters[k] + get(i));
  if (iCa >= 0)          result.correctAnswer = get(iCa);
  if (q.explanation)     result.explanation = get(iExpl);
  if (q.statements?.length) {
    result.statements = q.statements.map((s, i) => ({ ...s, text: get(iStmts[i]) }));
  }

  return result;
}

// ── Procesar un examen ────────────────────────────────────────────────────────
async function translateExam(examKey, page) {
  const srcFile = path.join(DATA_DIR, `exam_${examKey}.json`);
  const dstFile = path.join(DATA_DIR, `exam_${examKey}_es.json`);

  if (!fs.existsSync(srcFile)) {
    console.error(`❌  No existe: exam_${examKey}.json`);
    return;
  }

  const src       = JSON.parse(fs.readFileSync(srcFile, 'utf-8'));
  const questions = src.questions || [];

  // Cargar progreso previo
  let esQuestions = [];
  if (fs.existsSync(dstFile)) {
    try {
      esQuestions = JSON.parse(fs.readFileSync(dstFile, 'utf-8')).questions || [];
      if (esQuestions.length > 0)
        console.log(`  ↩  Reanudando: ${esQuestions.length}/${questions.length} ya traducidas`);
    } catch {}
  }

  const doneNumbers = new Set(esQuestions.map(q => q.number));
  const pending     = questions.filter(q => !doneNumbers.has(q.number));

  if (pending.length === 0) {
    console.log(`  ✅  ${examKey}: ya completo (${esQuestions.length} preguntas)`);
    return;
  }

  console.log(`  🌐  Pendientes: ${pending.length} preguntas`);

  const save = () => {
    const out = {
      ...src,
      language:       'es',
      totalQuestions: esQuestions.length,
      translatedAt:   new Date().toISOString(),
      questions:      esQuestions,
    };
    fs.writeFileSync(dstFile, JSON.stringify(out, null, 2), 'utf-8');
  };

  for (let i = 0; i < pending.length; i++) {
    const q = pending[i];
    process.stdout.write(`  [${i + 1}/${pending.length}] Q${q.number}... `);

    let retries = 0;
    let ok = false;
    while (retries < 3 && !ok) {
      try {
        const translated = await translateQuestion(page, q);
        esQuestions.push(translated);
        save();
        console.log('✓');
        ok = true;
      } catch (err) {
        retries++;
        console.log(`⚠  (intento ${retries}/3: ${err.message.slice(0, 60)})`);
        await sleep(2000 * retries);
      }
    }
    if (!ok) {
      console.log(`  ⏭  Q${q.number} saltada por errores`);
    }

    await sleep(SLEEP_MS);
  }

  const final = JSON.parse(fs.readFileSync(dstFile, 'utf-8'));
  console.log(`  ✅  ${examKey}: ${final.questions.length}/${questions.length} → ${path.basename(dstFile)}`);
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.log('Uso:  node translate-exam-es.js <exam_key|all>');
    console.log('Ejemplos:');
    console.log('  node translate-exam-es.js az104');
    console.log('  node translate-exam-es.js ab900');
    console.log('  node translate-exam-es.js all');
    process.exit(0);
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'es-CO',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  // Visita inicial para aceptar cookies si aparecen
  await page.goto('https://translate.google.com', { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  try {
    const acceptBtn = page.locator('button:has-text("Accept all"), button:has-text("Aceptar todo")').first();
    if (await acceptBtn.isVisible({ timeout: 3000 })) {
      await acceptBtn.click();
      await sleep(1000);
    }
  } catch {}

  if (arg === 'all') {
    const files = fs.readdirSync(DATA_DIR)
      .filter(f => f.startsWith('exam_') && f.endsWith('.json'))
      .filter(f => !f.includes('_es') && !f.includes('_links'))
      .map(f => f.replace(/^exam_/, '').replace(/\.json$/, ''));

    // Priorizar los que tienen progreso parcial
    const withProgress = files.filter(k => fs.existsSync(path.join(DATA_DIR, `exam_${k}_es.json`)));
    const without      = files.filter(k => !fs.existsSync(path.join(DATA_DIR, `exam_${k}_es.json`)));
    const ordered      = [...withProgress, ...without];

    console.log(`📋  ${ordered.length} exámenes a procesar\n`);
    for (const key of ordered) {
      console.log(`\n📄  ${key}`);
      await translateExam(key, page);
      await sleep(2000);
    }
  } else {
    console.log(`\n📄  ${arg}`);
    await translateExam(arg, page);
  }

  await browser.close();
  console.log('\n🎉  Listo.');
}

main().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
