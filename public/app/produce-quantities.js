(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ProduceQuantities = factory();
})(typeof window !== "undefined" ? window : this, function () {
  "use strict";

  // Typical piece weights are estimates for translating gram-based recipe portions.
  const produce = {
    cucumber: { grams: 100, he: ["מלפפון", "מלפפונים"], en: ["cucumber", "cucumbers"] },
    tomato: { grams: 120, he: ["עגבנייה", "עגבניות"], en: ["tomato", "tomatoes"] },
    onion: { grams: 150, he: ["בצל", "בצלים"], en: ["onion", "onions"] },
    carrot: { grams: 75, he: ["גזר", "גזרים"], en: ["carrot", "carrots"] },
    potato: { grams: 150, he: ["תפוח אדמה", "תפוחי אדמה"], en: ["potato", "potatoes"] },
    sweetPotato: { grams: 200, he: ["בטטה", "בטטות"], en: ["sweet potato", "sweet potatoes"] },
    bellPepper: { grams: 150, he: ["פלפל מתוק", "פלפלים מתוקים"], en: ["bell pepper", "bell peppers"] },
    zucchini: { grams: 200, he: ["קישוא", "קישואים"], en: ["zucchini", "zucchinis"] },
    eggplant: { grams: 350, he: ["חציל", "חצילים"], en: ["eggplant", "eggplants"] },
    lemon: { grams: 100, he: ["לימון", "לימונים"], en: ["lemon", "lemons"] },
    avocado: { grams: 150, he: ["אבוקדו", "אבוקדו"], en: ["avocado", "avocados"] }
  };
  const items = Object.values(produce);
  const nouns = items.flatMap(item => [...item.he, ...item.en]).concat([
    "עגבניה", "עגבניות שרי", "גמבה", "גמבות", "פלפל", "פלפלים", "חסה", "חסות",
    "ליים", "צנון", "צנונים", "צנונית", "צנוניות", "סלק", "סלקים", "כרוב", "כרובים",
    "כרובית", "כרוביות", "cherry tomatoes", "lettuce", "lettuces", "lime", "limes",
    "pepper", "peppers", "radish", "radishes", "beet", "beets", "cabbage", "cabbages", "cauliflower", "cauliflowers"
  ]);
  const countNoun = '(?:(?:small|medium|large|ripe|red|yellow|green|white|fresh|whole|cherry|bell) +)*(?:' + nouns.join("|") + ')';
  const produceName = new RegExp('(?:^|\\s)(?:' + nouns.join("|") + ')(?=[\\s,]|$)', 'i');
  const processed = /\b(?:juice|pur[eé]e|paste|powder|granules|flakes|dried|ground|peppercorns?|black pepper|white pepper|sauce|stock|broth|canned|pickled|oil|vinegar|zest|seasoning)\b|מיץ|מחית|רסק|אבק[הת]|פתיתי|גרג[רי]|גרוס|טחו[ןנ]|פלפל (?:שחור|לבן|אנגלי)|רוטב|ציר|שימורים|כבוש|מיובש|שמן|חומץ|גריד[הת]|תבלין/i;
  const measured = /^\s*(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?|[¼½¾])\s*(?:kg|g|kilograms?|grams?|ml|l|litres?|liters?|cups?|tsp|tbsp|teaspoons?|tablespoons?|ק[״"']?ג|גרם|מ[״"']?ל|ליטר(?:ים)?|כוסות|כוס|כפיות|כפית|כפות|כף)\s+(.+)$/i;
  function needsCount(line) {
    const name = measured.exec(line)?.[1];
    if (!name || processed.test(name)) return false;
    // Unqualified pepper is a seasoning. Sweet peppers or peppers for chopping are produce.
    if (/^(?:pepper|פלפל)$/i.test(name.trim())) return false;
    return produceName.test(name);
  }

  function fromGrams(grams, item, lang) {
    const pieces = grams / item.grams;
    const count = pieces < 1 ? Math.max(.25, Math.round(pieces * 4) / 4) : Math.round(pieces);
    const amount = ({ 0.25: "¼", 0.5: "½", 0.75: "¾" })[count] || count;
    const [singular, plural] = item[lang === "he" ? "he" : "en"];
    const noun = count <= 1 ? singular : plural;
    return `${amount} ${noun}`;
  }

  function servingIngredient(name, gramsPerServing, servings, language) {
    return fromGrams(gramsPerServing * servings, produce[name], language);
  }

  // Preserve prep notes as instructions, including when the count changes the noun to plural.
  const prepHe = /\s+(קצו(?:ץ|צים|צות|צה)|פרוס(?:ים|ות|ה)?|חתו[ךכ](?:ים|ות|ה)?|מגורר(?:ים|ות|ת)?)(?=\s|$)(.*)$/;
  const prepEn = /^(?:(finely|thinly|roughly) )?(chopped|sliced|diced|grated) (.+)$/i;
  function displaySaved(line) {
    // Convert only identifiable whole produce. A paste, powder or different size/variety
    // cannot be reliably converted using the same piece weight.
    const match = /^\s*(\d+(?:[.,]\d+)?|\d+\/\d+|[¼½¾])\s*(kg|kilograms?|g|grams?|ק[״"']?ג|גרם)\s+([^,]+?)(,\s*.*)?$/i.exec(line);
    if (!match || processed.test(match[3] + (match[4] || ""))) return line;
    let name = match[3].trim().toLowerCase();
    let prep = match[4] || "";
    const hebrewPrep = name.match(prepHe), englishPrep = name.match(prepEn);
    if (hebrewPrep) {
      const verb = { קצ: "לקצוץ", פר: "לפרוס", חת: "לחתוך", מג: "לגרר" }[hebrewPrep[1].slice(0, 2)];
      prep = `, ${verb}${hebrewPrep[2]}${prep}`;
      name = name.slice(0, hebrewPrep.index);
    } else if (englishPrep) {
      name = englishPrep[3];
      prep = `, ${[englishPrep[1], englishPrep[2]].filter(Boolean).join(" ")}${prep}`;
    }
    name = name.replace(/^עגבניה$/, "עגבנייה");
    const item = items.find(item => item.he.includes(name) || item.en.includes(name));
    if (!item) return line;
    const [numerator, denominator = 1] = match[1].replace(",", ".").split("/");
    const amount = ({ "¼": .25, "½": .5, "¾": .75 })[numerator] || Number(numerator) / Number(denominator);
    const grams = amount * (/^(?:k|ק)/i.test(match[2]) ? 1000 : 1);
    if (!Number.isFinite(grams) || grams <= 0) return line;
    const he = /[א-ת]/.test(name);
    return (he ? "כ־" : "about ") + fromGrams(grams, item, he ? "he" : "en") + prep;
  }

  return { countNoun, needsCount, servingIngredient, displaySaved };
});
