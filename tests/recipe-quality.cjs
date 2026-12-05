const { test } = require("node:test");
const assert = require("node:assert/strict");
const Quality = require("../public/app/recipe-quality.js");
const Store = require("../public/app/recipe-store.js");
const Guidance = require("../public/app/recipe-guidance.js");
const Protocols = require("../public/app/recipe-protocols.js");
const { createRecipeHandler, requestContext } = require("../lib/recipe-generation.js");
const fixture = require("./fixtures/recipe.cjs");
const context = { language: "he", servings: 4, meatType: "beef", dietaryPreference: "kosher" };

test("complete recipe preserves instructions and numeric metadata through normalization and storage", () => {
  const raw = fixture();
  assert.deepEqual(Quality.check(raw, context).issues, []);
  const value = Quality.normalize(raw, "he");
  assert.deepEqual(value.main.steps, raw.main.steps);
  assert.equal(value.main.totalTime, "290 דקות");
  const saved = Store.normalize({ id: "checked", title: value.main.title, ...value, drinks: value.drinkPairings, preferences: context });
  assert.equal(saved.main.metadata.cook_minutes, 240);
  assert.deepEqual(saved.main.equipment, raw.main.equipment);
  assert.deepEqual(Quality.check(saved, context).issues, []);
});

test("missing lists, quantities, units, steps and equipment cannot receive a completeness result", () => {
  for (const mutate of [
    r => r.main.ingredients = [], r => r.main.steps = [], r => r.main.equipment = [],
    r => r.main.ingredients.push("מלח לפי הטעם"), r => r.main.ingredients.push("1 מלח"),
    r => r.main.ingredients.push("0 גרם מלח"), r => r.main.ingredients.push("1/0 כף שמן"),
    r => delete r.sides[0].ingredients, r => r.sauces[0].steps = [], r => r.sides = {}, r => r.sauces = null
  ]) { const r = fixture(); mutate(r); assert.equal(Quality.check(r, context).passed, false); }
});

test("serving mismatch, missing weight, conflicting weight and time arithmetic fail", () => {
  for (const mutate of [
    r => r.main.metadata.servings = 2,
    r => r.main.metadata.total_minutes = 260,
    r => delete r.main.metadata.piece_thickness_cm,
    r => r.main.metadata.meat_weight_g = 1500,
    r => r.main.metadata.cook_minutes = "240",
    r => r.main.metadata.rest_minutes = -3
  ]) { const r = fixture(); mutate(r); assert.equal(Quality.check(r, context).passed, false); }
});

test("solid vegetable measurements cannot masquerade as liquid units, while juices and purees remain valid", () => {
  for (const line of ['1 מ"ל מלפפון', '1 מל cucumber', '100 ml carrots', '2 ליטר תפוחי אדמה']) {
    const r = fixture(); r.sides[0].ingredients.push(line);
    assert.equal(Quality.check(r, context).passed, false, line);
  }
  for (const line of ['1 יחידה מלפפון', '200 גרם מלפפון', '1 כוס מלפפון קצוץ', '30 מ"ל מיץ מלפפון', '200 ml tomato puree']) {
    const r = fixture(); r.sides[0].ingredients.push(line);
    assert.equal(Quality.check(r, context).passed, true, line);
  }
});

test("total time comes from every step, including additional finishing and resting", () => {
  const r = fixture();
  r.main.steps.splice(3, 0, "מסירים את הכיסוי ומשחימים בתנור.");
  r.main.step_timing.splice(3, 0, { phase: "cook", minutes: 30 });
  assert.equal(Quality.check(r, context).passed, false);
  const calculated = Quality.prepareDraft(r);
  assert.equal(calculated.main.metadata.cook_minutes, 270);
  assert.equal(calculated.main.metadata.total_minutes, 320);
  assert.equal(Quality.check(calculated, context).passed, true);
  calculated.main.steps[3] += " במשך 30 דקות.";
  assert.equal(Quality.check(calculated, context).passed, true);
  calculated.main.steps[3] += " ועוד 30 דקות.";
  assert.equal(Quality.check(calculated, context).passed, false, "every finishing stage must be counted");
});

test("generated step objects retain each action and its duration without parallel-array drift", () => {
  const r = fixture();
  const originalSteps = [...r.main.steps], originalTiming = structuredClone(r.main.step_timing);
  r.main.steps = r.main.steps.map((text, i) => ({ text, ...r.main.step_timing[i] }));
  delete r.main.step_timing;
  delete r.main.metadata.total_minutes;
  const prepared = Quality.prepareDraft(r);
  assert.deepEqual(prepared.main.steps, originalSteps);
  assert.deepEqual(prepared.main.step_timing, originalTiming);
  assert.equal(prepared.main.metadata.total_minutes, 290);
  assert.equal(Quality.check(prepared, context).passed, true);
  delete r.main.steps[1].minutes;
  assert.equal(Quality.check(Quality.prepareDraft(r), context).passed, false, "missing timing is not invented");
});

test("slow brisket and short ribs cannot use the safety minimum as their tenderness target", () => {
  for (const cutId of ["brisket", "short_ribs", "asado"]) {
    const r = fixture();
    const c = { ...context, cutId, methodId: "oven" };
    assert.equal(Quality.check(r, c).passed, true);
    r.main.metadata.target_internal_c = 63;
    r.main.steps[2] = "מודדים טמפרטורת ליבה של 63°C ובודקים רכות.";
    assert.equal(Quality.check(r, c).passed, false);
    assert.equal(Quality.check(r, { ...context, cutId: "ribeye", methodId: "grill" }).passed, true);
  }
});

test("temperature guidance distinguishes whole cuts, ground meat, poultry and ground pepper", () => {
  const r = fixture();
  r.main.ingredients.push("1 tsp ground black pepper");
  assert.equal(Quality.safetyReference(r).minimumC, 63);
  for (const [meat, expected] of [["1000 g ground beef", 71], ["1000 גרם בשר טחון", 71], ["1000 g chicken", 74]]) {
    r.main.ingredients[0] = meat;
    assert.equal(Quality.safetyReference(r).minimumC, expected);
  }
  r.main.metadata.target_internal_c = 63;
  assert.equal(Quality.check(r, context).passed, false);
});

test("contradictory internal temperatures and a missing temperature in the steps fail", () => {
  const r = fixture(); r.main.metadata.target_internal_c = 63;
  assert.equal(Quality.check(r, context).passed, false);
  r.main.steps[2] = "מודדים טמפרטורת ליבה של 63°C.";
  assert.equal(Quality.check(r, context).passed, true);
  r.main.steps.push("טמפרטורת ליבה של 54°C מספיקה.");
  assert.equal(Quality.check(r, context).passed, false);
});

test("kosher requests reject dairy rather than swapping words in a recipe", () => {
  const r = fixture(); r.sauces[0].ingredients.push("50 גרם חמאה");
  assert.equal(Quality.check(r, context).passed, false);
  assert.equal(Quality.check(r, { ...context, dietaryPreference: "non_kosher" }).passed, false);
  r.dietaryPreference = "non_kosher";
  assert.equal(Quality.check(r, { ...context, dietaryPreference: "non_kosher" }).passed, true);
});

async function run(outputs, query = {}) {
  const calls = [];
  const client = { chat: { completions: { create: async args => {
    calls.push(structuredClone(args));
    const value = outputs[calls.length - 1];
    if (value instanceof Error) throw value;
    return { choices: [{ message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] };
  } } } };
  const response = { statusCode: 200, headers: {}, set(k,v) { this.headers[k] = v; return this; }, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await createRecipeHandler({ client, isConfigured: () => true })({ query: { lang: "he", servings: "4", ...query } }, response);
  return { calls, response };
}

test("request sends actual servings and custom instructions to the model", async () => {
  const r = fixture(); r.main.metadata.servings = 6;
  const { response, calls } = await run([r], { servings: "6", method: "תנור", userQuestion: "בלי השריה" });
  assert.equal(response.statusCode, 200);
  const sent = JSON.parse(calls[0].messages[1].content);
  assert.equal(sent.servings, 6); assert.equal(sent.userQuestion, "בלי השריה"); assert.equal(sent.method, "תנור");
  assert.equal(response.headers["Cache-Control"], "no-store");
});

test("structured model output is validated and returned in the existing client recipe format", async () => {
  const r = fixture();
  r.main.steps = r.main.steps.map((text, i) => ({ text, ...r.main.step_timing[i] }));
  delete r.main.step_timing;
  const { response, calls } = await run([r]);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.structuredRecipe.main.steps, fixture().main.steps);
  assert.deepEqual(response.body.structuredRecipe.main.step_timing, fixture().main.step_timing);
  assert.equal(calls[0].response_format.type, "json_schema");
  assert.equal(calls[0].response_format.json_schema.strict, true);
});

test("editorial technique is selected before generation and survives saving without model URLs", async () => {
  const query = { cutId: "brisket", methodId: "smoking" };
  const r = fixture();
  r.main.title = "בריסקט ללא עצם מעושן";
  r.main.ingredients[0] += " בלי עצם";
  r.main.description = "https://example.invalid/recipe";
  const clean = structuredClone(r);
  clean.main.description = "מתכון לבדיקה";
  const { response, calls } = await run([r, clean], query);
  assert.match(calls[0].messages[0].content, /Let the crust set/);
  assert.match(calls[1].messages.at(-1).content, /remove URLs/);
  const recipe = response.body.structuredRecipe;
  assert.deepEqual(recipe.generation, { kind: "ai", reference: "brisket" });
  assert.equal(recipe.main.ingredients[0], "1000 גרם בריסקט");
  assert.equal(recipe.main.title, "בריסקט מעושן");
  const saved = Store.normalize({ id: "sources", title: recipe.main.title, ...recipe, preferences: query });
  assert.match(Guidance.reviewHTML(saved, query, "he"), /beginner-brisket/);
  assert.equal(Guidance.recipeReference({ cutId: "short_ribs", methodId: "smoking" })[0], "smokedRibs");
  assert.equal(Guidance.recipeReference({ cutId: "short_ribs", methodId: "oven" })[0], "ribs");
  assert.equal(Guidance.recipeReference({ cutId: "ribeye", methodId: "smoking" })[0], "reverseSear");
  assert.deepEqual(Guidance.generation({ kind: "ai", reference: "https://example.invalid" }), { kind: "ai" });
});

test("butcher names retain meaningful bone choices and existing guided recipes keep passing", () => {
  assert.equal(Protocols.butcherLabel("500 g boneless picanha", { cutId: "picanha" }), "500 g picanha");
  assert.equal(Protocols.butcherLabel("500 g boneless short ribs", { cutId: "short_ribs" }), "500 g boneless short ribs");
  assert.equal(Protocols.butcherLabel("500 גרם פיקניה ללא עצם", { cutId: "picanha", userQuestion: "בלי עצם" }), "500 גרם פיקניה ללא עצם");
  const guided = { language: "en", cutId: "picanha", methodId: "sous_vide", servings: 4 };
  const main = Protocols.createMain(guided);
  assert.doesNotMatch(main.ingredients[0], /boneless/);
  main.ingredients[0] += " boneless";
  assert.equal(Protocols.matches(main, guided), true);
  main.ingredients[0] += " boneless";
  assert.equal(Protocols.matches(main, guided), false);
});

test("malformed output gets one bounded repair, then a clearly identified complete alternative", async () => {
  const result = await run(["{broken", fixture()]);
  assert.equal(result.response.statusCode, 200);
  assert.equal(result.calls.length, 2);
  assert.deepEqual(result.response.body.structuredRecipe.main.steps, fixture().main.steps);
  assert.match(result.calls[1].messages.at(-1).content, /missing object/);
  const failed = await run([{ main: {} }, "{}"]);
  assert.equal(failed.response.statusCode, 200);
  assert.equal(failed.response.body.source, "baseline");
  assert.equal(failed.response.body.structuredRecipe.generation.kind, "baseline");
  assert.equal(Quality.check(failed.response.body.structuredRecipe, context).passed, true);
  assert.equal(failed.calls.length, 2);
});

test("API failures return an honest baseline and invalid servings make no model calls", async () => {
  const failed = await run([new Error("provider failed")]);
  assert.equal(failed.response.statusCode, 200);
  assert.equal(failed.response.body.structuredRecipe.generation.reason, "service_unavailable");
  for (const value of ["0", "21", "NaN", "2.5", ""]) {
    const result = await run([], { servings: value });
    assert.equal(result.response.statusCode, 400); assert.equal(result.calls.length, 0);
  }
  assert.equal(requestContext({}).servings, 4);
});


test("nonessential gaps return the actual AI recipe with specific caveats after bounded repair", async () => {
  const r = fixture(); delete r.main.metadata.piece_thickness_cm; delete r.main.equipment; r.sides = [];
  const { response, calls } = await run([r, r]);
  assert.equal(response.statusCode, 200); assert.equal(calls.length, 2);
  const recipe = response.body.structuredRecipe;
  assert.equal(recipe.generation.kind, "ai");
  assert.deepEqual(recipe.main.steps, r.main.steps);
  assert.equal(recipe.main.metadata.piece_thickness_cm, undefined);
  assert.deepEqual(Quality.review(recipe, context).warnings.sort(), ["equipment", "sides", "thickness"]);
});

test("usable first draft survives a failed repair call", async () => {
  const r = fixture(); delete r.main.metadata.piece_thickness_cm;
  const { response } = await run([r, new Error("unavailable")]);
  assert.equal(response.body.source, "ai");
  assert.deepEqual(response.body.structuredRecipe.main.steps, r.main.steps);
});

test("unsafe targets and preservation protocols cannot be displayed by downgrading to caveats", async () => {
  for (const mutate of [
    r => { r.main.metadata.target_internal_c = 54; r.main.steps[2] = "טמפרטורת ליבה של 54°C"; },
    r => { r.main.step_timing[3].minutes = 0; },
    r => { r.main.steps[0] += " מוסיפים מלח כבישה."; }
  ]) {
    const r = fixture(); mutate(r);
    const { response } = await run([r, r]);
    const recipe = response.body.structuredRecipe;
    assert.equal(recipe.generation.kind, "baseline");
    assert.equal(recipe.generation.reason, "safety");
    assert.doesNotMatch(recipe.main.steps.join(" "), /54°C|מלח כבישה/);
    assert.equal(Quality.review(recipe, context).usable, true);
  }
});


test("the only internal-temperature check cannot occur after resting", async () => {
  const r = fixture();
  [r.main.steps[2], r.main.steps[3]] = [r.main.steps[3], r.main.steps[2]];
  [r.main.step_timing[2], r.main.step_timing[3]] = [r.main.step_timing[3], r.main.step_timing[2]];
  assert.equal(Quality.review(r, context).usable, false);
  const result = await run([r, r]);
  assert.equal(result.response.body.structuredRecipe.generation.reason, "safety");
});

test("AI repairs weighed produce but accepts spices, processed vegetables and natural count labels", async () => {
  const counted = fixture();
  counted.main.ingredients.push("½ בצל סגול", "1 כפית פלפל", "3 גרם אבקת בצל");
  counted.sauces[0].ingredients.push("20 גרם רסק עגבניות");
  counted.sides[0].ingredients.push("2 עגבניות, חתוכות לקוביות", "3 מלפפונים");
  const weighed = structuredClone(counted);
  weighed.sides[0].ingredients.splice(-2, 2, "250 גרם עגבניות קצוצות", "1 כוס מלפפון פרוס");
  const { response, calls } = await run([weighed, counted]);
  assert.equal(calls.length, 2);
  assert.match(calls[1].messages.at(-1).content, /count of whole fresh produce/);
  assert.equal(response.body.source, "ai");
  assert.deepEqual(response.body.structuredRecipe.sides[0].ingredients, counted.sides[0].ingredients);
  const schema = new RegExp(calls[0].response_format.json_schema.schema.properties.main.properties.ingredients.items.pattern);
  for (const line of ["2 medium tomatoes, diced", "½ onion", "3 מלפפונים", "1 עגבנייה"]) assert.ok(schema.test(line), line);
});

test("authored ingredients scale as counts and historical guided onion weights still match exactly", () => {
  const Fallback = require("../public/app/recipe-fallback.js");
  for (const language of ["en", "he"]) {
    for (const servings of [1, 7, 20]) {
      const c = { ...context, language, servings, cutId: "brisket", methodId: "oven", equipmentMode: "basic" };
      const recipe = Fallback.create(c);
      const he = language === "he";
      assert.ok(recipe.sides[0].ingredients.includes(`${servings} ${he ? (servings === 1 ? "מלפפון" : "מלפפונים") : (servings === 1 ? "cucumber" : "cucumbers")}`));
      assert.deepEqual(Quality.check(recipe, { ...c, requireProduceCounts: true }).issues, []);
      const onion = recipe.main.ingredients.findIndex(line => /בצל|onion/.test(line));
      recipe.main.ingredients[onion] = `${servings * 50} ${he ? "גרם בצל" : "g onion"}`;
      assert.equal(Protocols.matches(recipe.main, c), true);
      recipe.main.ingredients[onion] = `${servings * 50 + 1} ${he ? "גרם בצל" : "g onion"}`;
      assert.equal(Protocols.matches(recipe.main, c), false);
    }
  }
});

test("saved weight estimates preserve cutting instructions and distinguish processed ingredients", () => {
  const { displaySaved } = require("../public/app/produce-quantities.js");
  assert.equal(displaySaved('½ ק״ג מלפפון חתוך לקוביות'), "כ־5 מלפפונים, לחתוך לקוביות");
  assert.equal(displaySaved("1/2 kg thinly sliced cucumbers"), "about 5 cucumbers, thinly sliced");
  assert.equal(displaySaved("350 גרם בצלים קצוצים דק"), "כ־2 בצלים, לקצוץ דק");
  for (const line of ["2 כפיות פלפל שחור", "250 גרם רסק עגבניות", "3 g onion, dried", "100 g cherry tomatoes", "35 מ״ל מיץ לימון"]) {
    assert.equal(displaySaved(line), line);
  }
});
