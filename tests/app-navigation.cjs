const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const fixture = require('./fixtures/recipe.cjs');
const Quality = require('../public/app/recipe-quality.js');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch { /* Optional UI QA dependency. */ }
const settle = () => new Promise(resolve => setImmediate(resolve));
async function setup() {
  const dom = new JSDOM(fs.readFileSync('public/app/index.html', 'utf8'), {
    url: 'https://smoke-radar.onrender.com/app/', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window, d = w.document;
  const style = d.createElement("style"); style.textContent = fs.readFileSync("public/app/app.css", "utf8"); d.head.append(style);
  const execute = code => vm.runInContext(code, dom.getInternalVMContext());
  const recipe = Quality.normalize(fixture(), 'he');
  w.scrollTo = () => {};
  w.fetch = async url => ({ ok: true, json: async () => url.includes('recipe-account-config') ? { enabled: false } : { structuredRecipe: recipe } });
  w.Image = class { set src(value) { queueMicrotask(() => this.onload?.()); } };
  for (const file of ['hot-topics.js', 'produce-quantities.js', 'recipe-protocols.js', 'recipe-quality.js', 'recipe-guidance.js', 'recipe-fallback.js', 'recipe-store.js', 'butcher-guide.js', 'app.js']) execute(fs.readFileSync(`public/app/${file}`, 'utf8'));
  await settle();
  const screen = () => d.getElementById('app').dataset.step;
  const click = id => { const e = d.getElementById(id); assert.ok(e, id); e.click(); };
  return { dom, w, d, execute, recipe, screen, click };
}

test('the single generate button returns to the generator with its choices intact, then home', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    for (const button of ['nextBtn']) {
      c.d.querySelector('[data-choice="feel"]').click();
      const cut = c.d.getElementById('cutId'); cut.value = 'brisket'; cut.dispatchEvent(new c.w.Event('change'));
      const question = c.d.getElementById('userQuestion'); question.value = 'עם מעט חריפות'; question.dispatchEvent(new c.w.Event('input'));
      c.click(button); await settle(); await settle();
      assert.equal(c.screen(), 'recipe');
      c.click('backBtn');
      assert.equal(c.screen(), 'preferences');
      assert.equal(c.d.getElementById('cutId').value, 'brisket');
      assert.equal(c.d.getElementById('userQuestion').value, 'עם מעט חריפות');
      assert.equal(c.d.getElementById('generateRecipeBtn'), null);
      assert.equal(c.d.getElementById('nextBtn').textContent, 'צור מתכון');
      assert.equal(c.d.getElementById('cookExpertBtn'), null);
      c.click('backBtn'); assert.equal(c.screen(), 'landing');
    }
  } finally { c.dom.window.close(); }
});

test('basic cookware and sous vide change the request, recipe, tips and saved choices', { skip: !JSDOM }, async () => {
  const c = await setup();
  const { requestContext } = require('../lib/recipe-generation.js');
  const Fallback = require('../public/app/recipe-fallback.js');
  try {
    let request;
    c.w.fetch = async url => {
      request = requestContext(Object.fromEntries(new URL(url, c.w.location.href).searchParams));
      return { ok: true, json: async () => ({ structuredRecipe: Fallback.create(request) }) };
    };
    const select = (id, value) => { const input = c.d.getElementById(id); input.value = value; input.dispatchEvent(new c.w.Event('change')); };
    c.d.querySelector('[data-choice="feel"]').click();
    select('cutId', 'picanha'); select('equipmentMode', 'basic');
    assert.equal(c.d.getElementById('methodId').value, 'grill', 'retain a still-compatible selected method');
    select('methodId', 'pan_sear');
    assert.equal(c.d.getElementById('methodId').value, 'pan_sear');
    assert.equal(c.d.querySelector('#methodId option[value="sous_vide"]'), null);
    assert.equal(c.d.getElementById('thicknessField').hidden, true);
    assert.equal(c.w.getComputedStyle(c.d.getElementById('thicknessField')).display, 'none');
    assert.equal(c.d.getElementById('userQuestion').disabled, true);
    assert.equal([...c.d.querySelectorAll('button')].filter(b => b.textContent === 'צור מתכון' && !b.hidden).length, 1);
    c.click('nextBtn'); await settle(); await settle();
    assert.equal(request.equipmentMode, 'basic');
    assert.equal(c.execute('state.recipe.main.metadata.cooking_protocol'), 'basic_v1');
    assert.match(c.d.querySelector('.recipe-cooking-facts').textContent, /רצועות דקות/);
    assert.doesNotMatch(c.d.querySelector('.recipe-cooking-facts').textContent, /מדחום|undefined/);
    assert.equal(c.d.getElementById('variationBtn').hidden, true);
    assert.equal(c.d.querySelector('details.recipe-quality').open, false);
    c.click('regenBtn'); assert.equal(c.screen(), 'preferences');
    select('equipmentMode', 'standard'); select('methodId', 'sous_vide'); select('thicknessCm', '4');
    assert.equal(c.d.getElementById('thicknessField').hidden, false);
    assert.notEqual(c.w.getComputedStyle(c.d.getElementById('thicknessField')).display, 'none');
    c.click('nextBtn'); await settle(); await settle();
    assert.equal(request.methodId, 'sous_vide'); assert.equal(request.thicknessCm, 4);
    assert.match(c.d.querySelector('.recipe-cooking-facts').textContent, /טמפרטורת האמבט/);
    assert.match(c.d.getElementById('screenContent').textContent, /אין לקצר/);
    await c.execute('saveCurrentRecipe()');
    c.click('homeBtn'); c.click('openSavedRecipesBtn'); c.d.querySelector('[data-open-recipe]').click();
    assert.equal(c.execute('state.preferences.thicknessCm'), 4);
    assert.equal(c.execute('state.recipe.main.metadata.bath_minutes'), 120);
    assert.equal(c.execute('state.recipe.generation.kind'), 'guided');
    assert.equal(c.execute('RecipeQuality.review(state.recipe, state.preferences).passed'), true);
  } finally { c.dom.window.close(); }
});

test('home is hidden on landing and available elsewhere without deleting recipe or preferences; no numbered progress remains', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    c.execute(`state.recipe = ${JSON.stringify(c.recipe)}; state.shopping = buildShoppingList(state.recipe); state.butcherLoaded = true;`);
    for (const screen of ['landing', 'saved', 'hot', 'preferences', 'expert', 'cook', 'recipe', 'shopping', 'butcher', 'butcherGuide']) {
      c.execute(`currentStep = STEPS.indexOf('${screen}'); render();`);
      assert.equal(c.d.getElementById('homeBtn').getAttribute('aria-label'), 'חזרה למסך הבית');
      assert.equal(c.d.getElementById('homeBtn').hidden, screen === 'landing');
      assert.equal(c.d.getElementById('progressText'), null);
      assert.equal(c.d.querySelector('.progress-wrap'), null);
      assert.doesNotMatch(c.d.getElementById('appHeader').textContent, /\d+\s*\/\s*\d+/);
      if (screen !== 'landing') c.click('homeBtn');
      assert.equal(c.screen(), 'landing');
      assert.equal(c.d.getElementById('homeBtn').hidden, true);
      assert.equal(c.execute('state.recipe.main.title'), c.recipe.main.title);
      assert.equal(c.execute('state.preferences.cutId'), 'ribeye');
    }
    c.execute('state.lang = "en"; render();');
    assert.equal(c.d.getElementById('homeBtn').textContent, 'Home');
  } finally { c.dom.window.close(); }
});

test('butcher guide updates the copied request without changing the recipe, and Back follows its entry route', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    let copied;
    Object.defineProperty(c.w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
    c.execute(`state.recipe = ${JSON.stringify(c.recipe)};`);
    c.click('openButcherGuide');
    assert.equal(c.screen(), 'butcherGuide');
    assert.equal(c.d.querySelector('.butcher-guide-notes').open, false);
    assert.equal(c.d.getElementById('nextBtn').classList.contains('hidden'), true);
    assert.match(c.d.getElementById('butcherRequestText').textContent, /המבורגר.*800.*אונטריב/);
    const select = (id, value) => { const e = c.d.getElementById(id); e.value = value; e.dispatchEvent(new c.w.Event('change')); };
    select('butcherGoal', 'stir_fry');
    const servings = c.d.getElementById('butcherServings');
    servings.value = '6'; servings.dispatchEvent(new c.w.Event('input'));
    c.click('copyButcherRequest'); await settle();
    assert.match(copied, /6 מנות.*1200.*שייטל.*13.*רצועות/);
    servings.value = ''; servings.dispatchEvent(new c.w.Event('input'));
    assert.match(c.d.getElementById('butcherRequestText').textContent, /6 מנות.*1200/);
    select('butcherServings', '25'); assert.equal(servings.value, '20');
    select('butcherServings', '6');
    assert.equal(c.execute('state.preferences.servings'), 4);
    assert.equal(c.execute('state.recipe.main.title'), c.recipe.main.title);
    c.click('guideFindButchers'); assert.equal(c.screen(), 'butcher');
    assert.equal(c.d.getElementById('nextBtn').textContent, 'סיום');
    c.click('openButcherGuide'); c.click('backBtn'); assert.equal(c.screen(), 'landing', 'reopening from finder does not create a Back loop');
    c.click('openButchersBtn');
    c.execute('state.butcherError = "location_denied"; render();');
    c.click('openButcherGuide'); assert.equal(c.screen(), 'butcherGuide', 'guide is usable without location');
    assert.equal(c.d.getElementById('butcherGoal').value, 'stir_fry');
    c.click('guideFindButchers'); c.click('backBtn'); assert.equal(c.screen(), 'landing', 'finder-origin path still returns home');
    c.execute('currentStep = STEPS.indexOf("shopping"); render();');
    c.click('openButcherGuide'); c.click('backBtn'); assert.equal(c.screen(), 'shopping');
    c.click('openButcherGuide');
    c.w.navigator.clipboard.writeText = async () => { throw Error('blocked'); };
    c.click('copyButcherRequest'); await settle();
    assert.equal(c.d.getElementById('butcherManualCopy').hidden, false);
    assert.match(c.d.getElementById('butcherManualCopy').value, /שייטל/);
    c.execute('state.lang = "en"; render();');
    assert.match(c.d.getElementById('butcherRequestText').textContent, /Shaitel.*Israeli no. 13/);
  } finally { c.dom.window.close(); }
});

test('shaitel and untrib selections generate and reopen with their own names and compatible methods', { skip: !JSDOM }, async () => {
  const c = await setup();
  const { requestContext } = require('../lib/recipe-generation.js');
  const Fallback = require('../public/app/recipe-fallback.js');
  try {
    let request;
    c.w.fetch = async url => { request = requestContext(Object.fromEntries(new URL(url, c.w.location.href).searchParams)); return { ok: true, json: async () => ({ structuredRecipe: Fallback.create(request) }) }; };
    for (const [id, name, method] of [['rump', 'שייטל', 'grill'], ['chuck_roll', 'אונטריב', 'long_cook']]) {
      c.click('homeBtn'); c.d.querySelector('[data-choice="feel"]').click();
      const select = (key, value) => { const e = c.d.getElementById(key); e.value = value; e.dispatchEvent(new c.w.Event('change')); };
      select('cutId', id); select('equipmentMode', 'basic'); select('methodId', method);
      c.click('nextBtn'); await settle(); await settle();
      assert.equal(request.cutId, id); assert.equal(request.cut, name);
      assert.match(c.d.querySelector('h2').textContent, new RegExp(name));
      assert.equal(c.execute('RecipeQuality.review(state.recipe, state.preferences).passed'), true);
      await c.execute('saveCurrentRecipe()');
      c.click('homeBtn'); c.click('openSavedRecipesBtn'); c.d.querySelector('[data-open-recipe]').click();
      assert.equal(c.execute('state.preferences.cutId'), id);
      assert.match(c.d.querySelector('h2').textContent, new RegExp(name));
    }
  } finally { c.dom.window.close(); }
});

test('basic mode exposes grill, charcoal and oven choices with cut-specific help and retains the chosen method', { skip: !JSDOM }, async () => {
  const c = await setup();
  const Fallback = require('../public/app/recipe-fallback.js');
  const { requestContext } = require('../lib/recipe-generation.js');
  try {
    let request;
    c.w.fetch = async url => {
      request = requestContext(Object.fromEntries(new URL(url, c.w.location.href).searchParams));
      return { ok: true, json: async () => ({ structuredRecipe: Fallback.create(request) }) };
    };
    const select = (id, value) => { const input = c.d.getElementById(id); input.value = value; input.dispatchEvent(new c.w.Event('change')); };
    const options = () => [...c.d.querySelectorAll('#methodId option')].map(x => x.value);
    c.d.querySelector('[data-choice="feel"]').click(); select('equipmentMode', 'basic');
    assert.deepEqual(options(), ['pan_sear', 'grill', 'bbq', 'oven']);
    select('methodId', 'bbq'); select('cutId', 'picanha');
    assert.equal(c.d.getElementById('methodId').value, 'bbq');
    assert.match(c.d.getElementById('methodId').selectedOptions[0].textContent, /מנגל פחמים/);
    select('cutId', 'brisket');
    assert.deepEqual(options(), ['long_cook', 'oven', 'grill', 'bbq', 'bbq_finish']);
    assert.equal(c.d.getElementById('methodId').value, 'bbq');
    assert.match(c.d.getElementById('methodHelperText').textContent, /חום עקיף.*מכסה/);
    c.click('nextBtn'); await settle(); await settle();
    assert.equal(request.methodId, 'bbq');
    assert.match(c.d.querySelector('.recipe-cooking-facts').textContent, /מנגל פחמים עם מכסה/);
    assert.equal(c.execute('state.recipe.main.metadata.cooking_method'), 'bbq');
    await c.execute('saveCurrentRecipe()');
    c.click('homeBtn'); c.click('openSavedRecipesBtn'); c.d.querySelector('[data-open-recipe]').click();
    assert.equal(c.execute('state.preferences.methodId'), 'bbq');
    assert.equal(c.execute('RecipeQuality.review(state.recipe, state.preferences).passed'), true);
    c.click('regenBtn'); select('methodId', 'bbq_finish');
    assert.match(c.d.getElementById('methodHelperText').textContent, /לא צריך מכסה/);
    select('cutId', 'ribeye');
    assert.equal(c.d.getElementById('methodId').value, 'pan_sear', 'reset only an incompatible choice');
  } finally { c.dom.window.close(); }
});

test('saved recipes return to their entry screen through shopping and butcher routes', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    c.execute(`state.recipe = ${JSON.stringify(c.recipe)}; state.shopping = buildShoppingList(state.recipe); state.butcherLoaded = true;`);
    await c.execute('saveCurrentRecipe()');
    c.click('openButchersBtn'); assert.equal(c.screen(), 'butcher');
    c.click('backBtn'); assert.equal(c.screen(), 'landing');
    c.click('openSavedRecipesBtn');
    c.d.querySelector('[data-open-recipe]').click();
    assert.equal(c.screen(), 'recipe');
    c.click('nextBtn'); assert.equal(c.screen(), 'shopping');
    c.click('nextBtn'); assert.equal(c.screen(), 'butcher');
    c.click('backBtn'); assert.equal(c.screen(), 'shopping');
    c.click('backBtn'); assert.equal(c.screen(), 'recipe');
    c.click('backBtn'); assert.equal(c.screen(), 'saved');
    c.click('homeBtn');
    c.click('openLastRecipeBtn');
    c.click('backBtn'); assert.equal(c.screen(), 'landing');
  } finally { c.dom.window.close(); }
});

test('expert back respects its entry screen and a late expert answer cannot replace home', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    assert.match(c.d.getElementById('openExpertBtn').textContent, /שאל את המומחה/);
    c.click('openExpertBtn'); assert.equal(c.screen(), 'expert');
    assert.ok(c.d.getElementById('expertQuestion'));
    assert.ok(c.d.getElementById('nextBtn').classList.contains('hidden'));
    c.click('backBtn'); assert.equal(c.screen(), 'landing');
    c.d.querySelector('[data-choice="feel"]').click();
    c.click('toExpertBtn'); assert.equal(c.screen(), 'expert');
    c.click('backBtn'); assert.equal(c.screen(), 'preferences');
    c.execute('currentStep = STEPS.indexOf("cook"); render();');
    c.click('cookExpertBtn');
    c.click('backBtn'); assert.equal(c.screen(), 'cook');
    c.click('homeBtn');
    c.click('openExpertBtn');
    let finishAnswer;
    c.w.fetch = () => new Promise(resolve => { finishAnswer = () => resolve({ ok: true, json: async () => ({ kind: 'answer', answer: 'קדירה מתאימה לבישול ממושך.', cutId: null, methodId: null }) }); });
    c.d.getElementById('expertQuestion').value = 'איזה בשר מתאים לקדירה?';
    c.click('expertSubmitBtn');
    assert.ok(finishAnswer);
    c.click('homeBtn'); finishAnswer(); await settle(); await settle();
    assert.equal(c.screen(), 'landing');
    assert.ok(c.d.querySelector('[data-choice="feel"]'));
    assert.equal(c.d.getElementById('expertQuestion'), null);
    c.click('openExpertBtn');
    assert.match(c.d.getElementById('expertAnswer').textContent, /קדירה/);
    assert.equal(c.d.getElementById('expertBackBtn').textContent, 'חזרה למסך הבית');
    c.click('expertBackBtn'); assert.equal(c.screen(), 'landing');
  } finally { c.dom.window.close(); }
});

test('expert sends the actual question, distinguishes clarifications, escapes text and keeps follow-ups', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    const calls = [];
    let output = { kind: 'clarification', answer: 'מה תרצה לדעת על שייטל?', cutId: null, methodId: null };
    c.w.fetch = async (url, options) => { calls.push({ url, options, body: JSON.parse(options.body) }); return { ok: true, json: async () => output }; };
    c.d.querySelector('[data-choice="feel"]').click(); c.click('toExpertBtn');
    const send = async question => { c.d.getElementById('expertQuestion').value = question; c.click('expertSubmitBtn'); await settle(); await settle(); };
    await send('שייטל');
    assert.equal(calls[0].url, '/api/ask-expert'); assert.equal(calls[0].options.method, 'POST');
    assert.equal(calls[0].body.question, 'שייטל');
    assert.equal(c.d.getElementById('expertUseBtn'), null);
    assert.match(c.d.getElementById('expertAnswer').textContent, /כדי שאוכל לעזור/);
    assert.equal(c.d.getElementById('expertQuestion').value, '');
    assert.equal(c.d.querySelector('label[for="expertQuestion"]').textContent, 'שאלת המשך');
    assert.equal(c.d.getElementById('expertSubmitBtn').textContent, 'שלח שאלת המשך');
    assert.equal(c.d.getElementById('expertAnswer').nextElementSibling.id, 'expertForm');
    output = { kind: 'answer', answer: 'הכנה במחבת:\nמייבשים <b>את הנתח</b>.', cutId: 'rump', methodId: 'pan_sear' };
    await send('איך מכינים אותו במחבת?');
    assert.deepEqual(calls[1].body.history, [
      { role: 'user', content: 'שייטל' },
      { role: 'assistant', content: 'מה תרצה לדעת על שייטל?' }
    ]);
    assert.match(c.d.getElementById('expertAnswer').textContent, /<b>את הנתח<\/b>/);
    assert.equal(c.d.querySelector('#expertAnswer b'), null);
    assert.ok(c.d.getElementById('expertUseBtn'));
    const conversation = c.d.getElementById('screenContent');
    assert.match(conversation.textContent, /מה תרצה לדעת על שייטל/);
    const followUp = 'ואיך יודעים שהוא מוכן?';
    const fetchAnswer = c.w.fetch;
    c.w.fetch = async (url, options) => {
      calls.push({ body: JSON.parse(options.body) });
      return { ok: false };
    };
    await send(followUp);
    assert.equal(c.d.getElementById('expertQuestion').value, followUp);
    assert.ok(c.d.getElementById('expertError'));
    assert.match(c.d.getElementById('expertAnswer').textContent, /הכנה במחבת/);
    c.w.fetch = fetchAnswer;
    output = { kind: 'answer', answer: 'בודקים עם מדחום.', cutId: null, methodId: null };
    await send(followUp);
    assert.deepEqual(calls[3].body, calls[2].body);
    assert.deepEqual(calls[3].body.history.map(turn => turn.content), [
      'שייטל', 'מה תרצה לדעת על שייטל?', 'איך מכינים אותו במחבת?', 'הכנה במחבת:\nמייבשים <b>את הנתח</b>.'
    ]);
    assert.match(c.d.getElementById('expertAnswer').textContent, /בודקים עם מדחום/);
    assert.equal(c.d.getElementById('expertQuestion').value, '');
    c.click('expertAnotherBtn');
    assert.equal(c.d.getElementById('expertQuestion').value, '');
    assert.equal(c.d.getElementById('expertAnswer'), null);
    output = { kind: 'out_of_scope', answer: 'עונה על בשר וגריל בלבד.', cutId: 'picanha', methodId: 'grill' };
    await send('מה מזג האוויר? " onfocus="alert(1)');
    assert.equal(c.d.getElementById('expertQuestion').getAttribute('onfocus'), null);
    assert.equal(c.d.getElementById('expertUseBtn'), null);
    assert.equal(calls[4].body.history.length, 0);
  } finally { c.dom.window.close(); }
});

test('expert prevents duplicate sends and preserves the question on failure for retry', { skip: !JSDOM }, async () => {
  const c = await setup();
  try {
    let reject, calls = 0;
    c.w.fetch = () => { calls++; return new Promise((resolve, fail) => { reject = fail; }); };
    c.d.querySelector('[data-choice="feel"]').click(); c.click('toExpertBtn');
    c.d.getElementById('expertQuestion').value = 'איך מכינים רוסטביף?'; c.click('expertSubmitBtn');
    assert.equal(c.d.getElementById('expertSubmitBtn').disabled, true);
    c.d.getElementById('expertForm').dispatchEvent(new c.w.Event('submit', { cancelable: true }));
    assert.equal(calls, 1);
    reject(Error('offline')); await settle(); await settle();
    assert.equal(c.d.getElementById('expertQuestion').value, 'איך מכינים רוסטביף?');
    assert.equal(c.d.getElementById('expertUseBtn'), null);
    assert.match(c.d.getElementById('expertError').textContent, /לא התקבלה תשובה/);
    assert.doesNotMatch(c.d.getElementById('expertError').textContent, /פיקניה/);
    assert.equal(c.d.getElementById('expertSubmitBtn').disabled, false);
    assert.equal(c.execute('expertState.history.length'), 0);
  } finally { c.dom.window.close(); }
});
