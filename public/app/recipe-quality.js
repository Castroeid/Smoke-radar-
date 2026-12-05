(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./recipe-protocols.js"), require("./produce-quantities.js"));
  else root.RecipeQuality = factory(root.RecipeProtocols, root.ProduceQuantities);
})(typeof window !== "undefined" ? window : this, function (Protocols, Produce) {
  "use strict";
  const VERSION = 3;
  const SOURCE_URL = "https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures";
  const text = value => typeof value === "string" && value.trim().length > 0;
  const list = value => Array.isArray(value) ? value : [];
  const strings = value => Array.isArray(value) && value.every(text);
  const number = (value, min, max) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
  const quantity = new RegExp(String.raw`^\s*(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[¼½¾])\s*(?:kg|g|grams?|kilograms?|ml|l|liters?|litres?|tbsp|tsp|tablespoons?|teaspoons?|cups?|cloves?|pieces?|units?|bunch(?:es)?|ק[״"']?ג|גרם|מ[״"']?ל|ליטר(?:ים)?|כפות|כף|כפיות|כפית|כוסות|כוס|שיני|שן|יחידות|יחידה|צרורות|צרור|${Produce.countNoun})(?:[\s,]|$)`, "i");

  // Reference guidance, not a certification or a pasteurisation model.
  function safetyReference(recipe, context = {}) {
    const ingredients = [recipe?.main, ...list(recipe?.sauces), ...list(recipe?.sides)]
      .flatMap(part => list(part?.ingredients)).join(" ");
    const input = `${context.meatType || ""} ${context.userQuestion || ""} ${ingredients}`;
    if (/\b(chicken|turkey|poultry)\b|עוף|הודו/i.test(input)) return { minimumC: 74, restMinutes: 0, url: SOURCE_URL };
    if (/\b(ground|minced)\s+(beef|lamb|veal|pork|meat)\b|\b(burger|sausage)\b|(?:בשר|בקר|טלה|עגל)\s+טחו[ןנ]|המבורגר|קבב|נקניק/i.test(input)) return { minimumC: 71, restMinutes: 0, url: SOURCE_URL };
    return { minimumC: 63, restMinutes: 3, url: SOURCE_URL };
  }

  function cookingReference(context = {}) {
    const cut = `${context.cutId || ""} ${context.cut || ""}`;
    const method = `${context.methodId || ""} ${context.method || ""}`;
    if (!/oven|roast|smok|long|low|brais|תנור|מעשנ|עישון|ארוך|איטי/i.test(method)) return null;
    if (/chuck_roll|chuck roll|untrib|אונטריב|אונטרייב/i.test(cut)) return { minimumC: 90, maximumC: 99, name: "ThermoWorks — Chuck", url: "https://blog.thermoworks.com/smoked-chuck-roast-a-cheaper-cut-shines/" };
    if (/brisket|בריסקט/i.test(cut)) return { minimumC: 90, maximumC: 99, name: "Weber — Brisket", url: "https://www.weber.com/IE/en/recipes/beef/beginner-brisket/weber-175674.html" };
    if (/asado|short.?ribs|אסאדו|שפונדרה/i.test(cut)) return { minimumC: 90, maximumC: 99, name: "ThermoWorks — Braised Short Ribs", url: "https://www.thermoworks.com/blogs/thermoblog/whole-braised-short-ribs" };
    return null;
  }

  function stepTotals(timing) {
    if (!Array.isArray(timing) || !timing.length || timing.some(t => !["prep", "cook", "rest"].includes(t?.phase) || !number(t.minutes, 0, 4320) || !Number.isInteger(t.minutes))) return null;
    const result = { prep_minutes: 0, cook_minutes: 0, rest_minutes: 0, total_minutes: 0 };
    for (const step of timing) { result[`${step.phase}_minutes`] += step.minutes; result.total_minutes += step.minutes; }
    return result;
  }

  function durationBounds(instruction) {
    let min = 0, max = 0, found = false;
    const pattern = /(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?\s*(minutes?|mins?\b|hours?|hrs?\b|דקות|דקה|שעות|שעה)/gi;
    for (const match of String(instruction).matchAll(pattern)) {
      if (/(?:כל|every)\s*$/i.test(instruction.slice(Math.max(0, match.index - 10), match.index))) continue;
      const after = instruction.slice(match.index + match[0].length, match.index + match[0].length + 25);
      const sides = /^\s*(?:מכל צד|לכל צד|per side|each side)/i.test(after) ? 2 : 1;
      const factor = (/hour|hr|שעות|שעה/i.test(match[3]) ? 60 : 1) * sides;
      min += Number(match[1].replace(",", ".")) * factor;
      max += Number((match[2] || match[1]).replace(",", ".")) * factor;
      found = true;
    }
    return found ? { min, max } : null;
  }

  function prepareDraft(recipe) {
    if (!recipe?.main) return recipe;
    let main = recipe.main;
    // Keep the generated action and its duration together. The public recipe
    // shape stays compatible with saved recipes and both existing renderers.
    if (Array.isArray(main.steps) && main.steps.length && main.steps.every(s => s && typeof s === "object" && !Array.isArray(s))) {
      main = { ...main, steps: main.steps.map(s => s.text), step_timing: main.steps.map(s => ({ phase: s.phase, minutes: s.minutes })) };
    }
    const totals = stepTotals(main.step_timing);
    if (main !== recipe.main) recipe = { ...recipe, main };
    if (!totals) return recipe;
    // Totals come from the ordered steps, not a separately generated summary.
    return { ...recipe, main: { ...main, metadata: { ...main.metadata, ...totals } } };
  }

  function check(recipe, context = {}) {
    const issues = [];
    if (!recipe || typeof recipe !== "object" || Array.isArray(recipe)) return { passed: false, issues: ["recipe: missing object"] };
    function part(item, name, minSteps) {
      if (!item || !text(item.title || item.name)) issues.push(`${name}: missing title`);
      if (!strings(item?.ingredients) || item.ingredients.length < 2 || item.ingredients.length > 30) {
        issues.push(`${name}: ingredients must be a complete list`);
      } else {
        item.ingredients.forEach((line, i) => {
          const amount = line.match(/^\s*(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?/);
          const positive = amount ? Number(amount[1].replace(",", ".")) > 0 && (!amount[2] || Number(amount[2]) > 0) : /^\s*[¼½¾]/.test(line);
          if (!quantity.test(line) || !positive) issues.push(`${name}.ingredients[${i}]: positive numeric amount and explicit unit required`);
          if (context.requireProduceCounts && Produce.needsCount(line)) issues.push(`${name}.ingredients[${i}]: give a count of whole fresh produce, including produce to slice or dice`);
          const liquidUnit = /^\s*(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[¼½¾])\s*(?:ml|l|liters?|litres?|מ[״"']?ל|ליטר(?:ים)?)(?:\s|$)/i.test(line);
          const vegetable = /מלפפו|עגבני|בצל|גזר|תפוחי?\s+אדמה|חסה|\b(cucumbers?|tomato(?:es)?|onions?|carrots?|potato(?:es)?|lettuce)\b/i.test(line);
          const liquidForm = /מיץ|מחית|רסק|רוטב|ציר|\b(juice|puree|purée|paste|sauce|stock|broth)\b/i.test(line);
          if (liquidUnit && vegetable && !liquidForm) issues.push(`${name}.ingredients[${i}]: solid vegetables require weight, count or cup measures, not ml/l; reserve ml/l for an explicitly named juice, puree or sauce`);
        });
      }
      if (!strings(item?.steps) || item.steps.length < minSteps || item.steps.length > 20) issues.push(`${name}: preparation steps are incomplete`);
    }
    part(recipe.main, "main", 3);
    for (const name of ["sauces", "sides"]) {
      if (!Array.isArray(recipe[name]) || recipe[name].length < 1 || recipe[name].length > 3) issues.push(`${name}: include 1-3 complete recipes`);
      else recipe[name].forEach((item, i) => part(item, `${name}[${i}]`, 2));
    }
    const m = recipe.main?.metadata || {};
    const totals = stepTotals(recipe.main?.step_timing);
    if (!totals || recipe.main.step_timing.length !== list(recipe.main?.steps).length) issues.push("main.step_timing: provide phase (prep/cook/rest) and nonnegative integer minutes for every step");
    else for (const key of Object.keys(totals)) if (m[key] !== totals[key]) issues.push(`main.metadata.${key}: must equal the sum of step_timing`);
    list(recipe.main?.steps).forEach((s, i) => {
      const bounds = durationBounds(s), minutes = recipe.main?.step_timing?.[i]?.minutes;
      if (bounds && (minutes < bounds.min - 1 || minutes > bounds.max + 1)) issues.push(`main.steps[${i}]: text states ${bounds.min}-${bounds.max} minutes but minutes is ${typeof minutes === "number" ? minutes : "missing"}; remove durations from text and give the correct total in minutes, counting both sides and all cooking stages`);
    });
    const servings = Number(m.servings);
    if (!Number.isInteger(servings) || servings < 1 || servings > 20 || (context.servings !== undefined && servings !== Number(context.servings))) issues.push("main.metadata.servings: must match requested servings");
    for (const key of ["prep_minutes", "cook_minutes", "rest_minutes", "total_minutes"]) {
      if (!number(m[key], key === "cook_minutes" || key === "total_minutes" ? 1 : 0, 4320) || !Number.isInteger(m[key])) issues.push(`main.metadata.${key}: integer minutes required`);
    }
    if (m.total_minutes !== m.prep_minutes + m.cook_minutes + m.rest_minutes) issues.push("main.metadata: total must equal prep (including marinating) + cook + rest");
    if (!number(m.meat_weight_g, servings * 50, servings * 1000)) issues.push("main.metadata.meat_weight_g: specify a plausible total weight for the servings");
    if (!number(m.piece_thickness_cm, 0.5, 30)) issues.push("main.metadata.piece_thickness_cm: specify the assumed thickness");
    const first = recipe.main?.ingredients?.[0];
    const weight = typeof first === "string" ? first.match(/^\s*(\d+(?:[.,]\d+)?)\s*(kg|g|grams?|kilograms?|ק[״"']?ג|גרם)(?=\s)/i) : null;
    const grams = weight ? Number(weight[1].replace(",", ".")) * (/kg|kilograms?|ק/i.test(weight[2]) ? 1000 : 1) : NaN;
    if (!Number.isFinite(grams) || Math.abs(grams - m.meat_weight_g) > 0.01) issues.push("main.ingredients[0]: meat amount in g/kg must equal meat_weight_g");
    const safety = safetyReference(recipe, context);
    const controlled = Protocols.requested(context);
    const protocolMatches = controlled && Protocols.matches(recipe.main, context);
    if (controlled && !protocolMatches) issues.push("safety: cooking protocol does not match the selected equipment, cut, thickness and complete authored schedule");
    const cooking = controlled ? null : cookingReference(context);
    if (!protocolMatches) {
      if (cooking && (!number(m.target_internal_c, cooking.minimumC, cooking.maximumC) || !/probe|fork|שיפוד|מזלג|מדחום/i.test(m.doneness_cue || ""))) issues.push(`main.metadata: slow-cooked cut requires a ${cooking.minimumC}-${cooking.maximumC} C tenderness target AND a probe/fork tenderness cue; minimum food-safety temperature alone does not tenderize this cut`);
      if (!number(m.target_internal_c, safety.minimumC, 110)) issues.push(`main.metadata.target_internal_c: must be at least ${safety.minimumC} C`);
      if (safety.restMinutes && !number(m.rest_minutes, safety.restMinutes, 4320)) issues.push(`main.metadata.rest_minutes: at least ${safety.restMinutes} minutes required`);
      if (!text(m.doneness_cue)) issues.push("main.metadata.doneness_cue: describe how to check readiness with a thermometer and texture");
      const stepsText = list(recipe.main?.steps).join(" ");
      if (number(m.target_internal_c, safety.minimumC, 110) && !new RegExp(`(?:^|[^\\d])${String(m.target_internal_c).replace(".", "\\.")}\\s*(?:°\\s*[cC]|מעלות)`).test(stepsText)) issues.push("main.steps: include the same internal temperature target as metadata, with degrees C");
      const firstRest = list(recipe.main?.step_timing).findIndex(t => t?.phase === "rest");
      if (firstRest >= 0 && number(m.target_internal_c, safety.minimumC, 110)) {
        const targetPattern = new RegExp(`(?:^|[^\\d])${String(m.target_internal_c).replace(".", "\\.")}\\s*(?:°\\s*[cC]|מעלות)`);
        if (!list(recipe.main?.steps).slice(0, firstRest).some(s => targetPattern.test(s))) issues.push("main.steps: check internal temperature before removing from heat and resting, not only afterwards");
      }
      for (const match of stepsText.matchAll(/(?:internal|ליבה|פנימי[ת]?)[^.!?\n]{0,45}?(\d+(?:\.\d+)?)\s*(?:°\s*C|מעלות)/gi)) {
        if (Number(match[1]) < safety.minimumC) issues.push("main.steps: internal temperature contradicts minimum guidance");
      }
    }
    if (protocolMatches && !text(m.doneness_cue)) issues.push("main.metadata.doneness_cue: describe readiness");
    if (!strings(recipe.main?.equipment) || !recipe.main.equipment.length) issues.push("main.equipment: list required equipment");
    if (context.dietaryPreference && recipe.dietaryPreference !== context.dietaryPreference) issues.push("dietaryPreference: must match the request");
    const allIngredients = [recipe.main, ...list(recipe.sauces), ...list(recipe.sides)].flatMap(p => list(p?.ingredients)).join(" ");
    if (context.dietaryPreference === "kosher" && /\b(butter|cream|yogurt|cheese|parmesan|milk)\b|חמאה|שמנת|יוגורט|גבינ|חלב(?! קוקוס| סויה| שקדים)/i.test(allIngredients)) issues.push("dietaryPreference: use a complete non-dairy formulation, not a word substitution");
    // These processes need a validated protocol, not a generated time/temperature guess.
    const instructions = [recipe.main, ...list(recipe.sauces), ...list(recipe.sides)].flatMap(p => list(p?.steps)).join(" ");
    if ((/\b(sous.?vide)\b|סו[סז]?[־ -]*ויד/i.test(`${allIngredients} ${instructions}`) && !(protocolMatches && context.methodId === "sous_vide")) || /\b(cold.?smok|curing salt|sodium nitrite|prague powder)\b|עישון קר|מלח כבישה|ניטריט/i.test(`${allIngredients} ${instructions}`)) issues.push("safety: specialised preservation or pasteurisation protocol required");
    return { passed: issues.length === 0, issues, version: VERSION, safety, cooking };
  }

  function review(recipe, context = {}) {
    const report = check(recipe, context);
    // Only an explicit allowlist of nonessential omissions can pass as caveats.
    // Unknown/new failures remain blocking rather than silently becoming advice.
    const advisoryCode = issue => {
      if (/piece_thickness_cm/.test(issue)) return "thickness";
      if (/^main\.equipment/.test(issue)) return "equipment";
      if (/doneness_cue:/.test(issue)) return "readiness";
      if (/^(sauces|sides): include/.test(issue)) {
        const name = issue.startsWith("sauces") ? "sauces" : "sides";
        return list(recipe?.[name]).length > 3 ? null : name;
      }
      if (/^main\.step_timing|^main\.steps\[\d+\]: text states|^main\.metadata\.(prep|cook|rest|total)_minutes: (integer|must equal)|^main\.metadata: total must equal/.test(issue)) return "timing";
      return null;
    };
    const warnings = [...new Set(report.issues.map(advisoryCode).filter(Boolean))];
    const blocking = report.issues.filter(issue => !advisoryCode(issue));
    // Missing subrecipes can be omitted; malformed supplied subrecipes cannot.
    return { ...report, warnings, blocking, usable: blocking.length === 0 };
  }

  function minutes(value, language) {
    if (!number(value, 0, 4320)) return "";
    if (value >= 600) return `${Math.floor(value / 60)} ${language === "he" ? "שעות" : "hours"}${value % 60 ? ` ${value % 60} ${language === "he" ? "דקות" : "min"}` : ""}`;
    return `${value} ${language === "he" ? "דקות" : "min"}`;
  }
  function normalize(recipe, language = "en") {
    // Call after review().usable. Missing optional fields stay missing.
    const m = recipe.main.metadata;
    const part = item => ({ name: item.name || item.title, title: item.title || item.name, description: item.description || "", ingredients: [...item.ingredients], steps: [...item.steps] });
    const metadata = { ...m, servings: String(m.servings), prep_time: minutes(m.prep_minutes, language), cook_time: minutes(m.cook_minutes, language), rest_time: minutes(m.rest_minutes, language), total_time: minutes(m.total_minutes, language) };
    return {
      recipeVersion: VERSION, dietaryPreference: recipe.dietaryPreference,
      main: { ...part(recipe.main), metadata, step_timing: list(recipe.main.step_timing).map(t => ({ phase: t?.phase, minutes: number(t?.minutes, 0, 4320) ? t.minutes : null })), equipment: list(recipe.main.equipment).filter(text), chefTips: strings(recipe.main.chefTips) ? [...recipe.main.chefTips] : [],
        prepTime: metadata.prep_time, cookTime: metadata.cook_time, totalTime: metadata.total_time, difficulty: m.difficulty || "" },
      sauces: list(recipe.sauces).map(part), sides: list(recipe.sides).map(part),
      drinkPairings: list(recipe.drinkPairings).filter(d => text(d?.name)).map(d => ({ name: d.name, description: d.description || "" }))
    };
  }
  return { VERSION, SOURCE_URL, INGREDIENT_PATTERN: quantity.source, check, review, normalize, safetyReference, cookingReference, prepareDraft };
});
