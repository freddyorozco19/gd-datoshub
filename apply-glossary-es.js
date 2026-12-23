// Re-traduce SOLO los campos cuyo texto en inglés contiene términos del glosario.
const fs = require('fs');
const { chromium } = require('playwright');
const src = fs.readFileSync('./translate-exam-es.js', 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const body = src.slice(src.indexOf('// ── Glosario'), src.indexOf('// ── Traducir una pregunta'));
const mod = new Function('sleep', 'require', body + '\nreturn { translateText, GLOSSARY_RE };')(sleep, require);
const has = t => typeof t === 'string' && (mod.GLOSSARY_RE.lastIndex = 0, mod.GLOSSARY_RE.test(t));
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await (await browser.newContext({ locale: 'en-US' })).newPage();
  const tr = t => mod.translateText(page, t);
  for (const f of fs.readdirSync('public/data').filter(n => /^exam_.*_es\.json$/.test(n))) {
    const enP = 'public/data/' + f.replace('_es.json', '.json'), esP = 'public/data/' + f;
    if (!fs.existsSync(enP)) continue;
    const en = JSON.parse(fs.readFileSync(enP, 'utf8')), es = JSON.parse(fs.readFileSync(esP, 'utf8'));
    let n = 0;
    for (let i = 0; i < en.questions.length; i++) {
      const q = en.questions[i], e = es.questions[i];
      if (!e) continue;
      const fix = async (obj, key, enVal) => { if (has(enVal)) { obj[key] = await tr(enVal); n++; await sleep(600); } };
      await fix(e, 'topic', q.topic);
      await fix(e, 'questionText', q.questionText);
      await fix(e, 'explanation', q.explanation);
      for (let k = 0; k < (q.options || []).length; k++) await fix(e.options, k, q.options[k]);
      for (let k = 0; k < (q.dropdownOptions || []).length; k++) if (e.dropdownOptions) await fix(e.dropdownOptions, k, q.dropdownOptions[k]);
      for (let s = 0; s < (q.statements || []).length; s++) {
        if (!e.statements?.[s]) continue;
        await fix(e.statements[s], 'text', q.statements[s].text);
        for (let k = 0; k < (q.statements[s].options || []).length; k++) if (e.statements[s].options) await fix(e.statements[s].options, k, q.statements[s].options[k]);
      }
    }
    fs.writeFileSync(esP, JSON.stringify(es, null, 2));
    console.log(f, 'campos re-traducidos:', n);
  }
  await browser.close();
})();
