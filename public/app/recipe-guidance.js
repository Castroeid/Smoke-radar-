(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./recipe-quality.js"));
  else root.RecipeGuidance = factory(root.RecipeQuality);
})(typeof window !== "undefined" ? window : this, function (Quality) {
  "use strict";
  // Editorial paraphrases, checked against these pages on 2026-11-24.
  // The model never supplies a citation, URL, tip text, or an endorsement.
  const SOURCES = Object.freeze({
    chuck: { name: "ThermoWorks", title: "Smoked Chuck Roast — tenderness", url: "https://blog.thermoworks.com/smoked-chuck-roast-a-cheaper-cut-shines/" },
    grillGas: { name: "Weber", title: "Direct and Indirect Cooking on a Gas Barbecue", url: "https://contact-emea.weber.com/hc/en-us/articles/39518225669789-Direct-and-Indirect-Cooking-on-a-Gas-Barbecue" },
    grillCharcoal: { name: "Weber", title: "Charcoal Grilling Methods", url: "https://contact-emea.weber.com/hc/en-us/articles/360000623338-Charcoal-Grilling-Methods" },
    barbecue: { name: "Food Standards Scotland", title: "Barbecue food safety", url: "https://www.foodstandards.gov.scot/consumer-advice/food-safety/in-the-kitchen/parties-and-events/barbecue-food-safety" },
    basic: { name: "Food Standards Agency", title: "Cooking your food — cooking without a thermometer", url: "https://www.gov.uk/government/publications/cooking-your-food/cooking-your-food" },
    sousVide: { name: "Douglas Baldwin", title: "A Practical Guide to Sous Vide Cooking — Table 5.1 and tough meat", url: "https://douglasbaldwin.com/sous-vide.html" },
    hygiene: { name: "FoodSafety.gov", title: "4 Steps to Food Safety", url: "https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety" },
    temperature: { name: "FoodSafety.gov", title: "Safe Minimum Internal Temperatures", url: Quality.SOURCE_URL },
    marinade: { name: "FDA", title: "Handling Food Safely While Eating Outdoors", url: "https://www.fda.gov/food/buy-store-serve-safe-food/handling-food-safely-while-eating-outdoors" },
    grill: { name: "Weber", title: "Grill Owner’s Guide — Tips & Hints, p. 11", url: "https://digital-assets.weber.com/documents/48990_121219.pdf?fm=pdf#page=11" },
    slicing: { name: "Institute of Culinary Education", title: "How to Find the Grain and Slice Steak Like a Chef", url: "https://www.ice.edu/blog/how-find-grain-and-slice-steak-chef" },
    brisket: { name: "Weber", title: "Beginner Brisket — tenderness guidance", url: "https://www.weber.com/IE/en/recipes/beef/beginner-brisket/weber-175674.html" },
    ribs: { name: "ThermoWorks", title: "Whole Braised Short Ribs: Temperatures for Tenderness", url: "https://www.thermoworks.com/blogs/thermoblog/whole-braised-short-ribs" },
    braising: { name: "RICARDO — Christina Blais", title: "How to Perfect the Art of Braising", url: "https://www.ricardocuisine.com/en/articles/food-chemistry/643-how-to-perfect-the-art-of-braising" },
    oven: { name: "King Arthur Baking", title: "Recipe Success Guide — preheating", url: "https://www.kingarthurbaking.com/recipes/resources/recipe-success-guide" },
    bbq: { name: "Good Food", title: "Barbecue sauce — simmering technique", url: "https://www.bbcgoodfood.com/recipes/barbecue-sauce" },
    vinaigrette: { name: "Good Food", title: "Classic vinaigrette — mixing technique", url: "https://www.bbcgoodfood.com/recipes/classic-vinaigrette" },
    smokedRibs: { name: "Weber", title: "Smoked Beef Short Ribs", url: "https://www.weber.com/GB/en/recipes/beef/smoked-beef-short-ribs-with-bourbon-glaze/weber-2513232.html" },
    picanha: { name: "Weber", title: "Grilled Picanha", url: "https://www.weber.com/FR/fr/recettes/b%C5%93uf/picanha-de-boeuf/weber-2008501.html" },
    flank: { name: "Weber", title: "Flank Steak with Caramelized Shallots", url: "https://www.weber.com/US/en/recipes/red-meat/flank-steak/weber-2071716.html" },
    ribeye: { name: "Weber", title: "Classic Rib Eye", url: "https://www.weber.com/US/en/recipes/red-meat/classic-boneless-rib-eye/weber-2389994.html" },
    reverseSear: { name: "Weber", title: "Grilled Steaks: The Reverse Sear", url: "https://www.weber.com/JP/en/blog/tips-techniques/grilled-steaks-the-reverse-sear/weber-30978.html" },
    tenderloin: { name: "Beef. It’s What’s For Dinner.", title: "Two Steppin’ Tenderloin", url: "https://www.beefitswhatsfordinner.com/recipes/recipe/3938/two-steppin-tenderloin" },
    skillet: { name: "Beef. It’s What’s For Dinner.", title: "Skillet Cooking Guidelines", url: "https://www.beefitswhatsfordinner.com/cooking/skillet-cooking-basics/skillet-cooking-time-guidelines" }
  });
  // These editorial summaries are passed to the model before generation.
  function recipeReference({ cutId, cut, methodId, method } = {}) {
    const meat = `${cutId || ""} ${cut || ""}`, heat = methodId || method || "";
    const smoke = /smok|עישון|מעשנה/i.test(heat);
    const grill = /grill|bbq|גריל|מנגל/i.test(heat);
    const pot = /long_cook|brais|stew|קדירה|בישול ארוך/i.test(heat);
    const oven = /oven|תנור/i.test(heat);
    const pan = /pan|cast.iron|מחבת/i.test(heat);
    const brisket = /brisket|בריסקט/i.test(meat), ribs = /short.ribs|asado|אסאדו|שפונדרה/i.test(meat);
    const chuck = /chuck|אונטרי[יב]|כתף|צוואר/i.test(meat);
    const lean = /flank|rump|שייטל|פלנק/i.test(meat), filet = /file[tt]|fillet|tenderloin|פילה/i.test(meat);
    const picanha = /picanha|פיקניה/i.test(meat), strip = /sirloin|striploin|סינטה/i.test(meat);
    if (brisket && smoke) return ["brisket", "Smoke the brisket intact over low indirect heat. Let the crust set before deciding whether to wrap. Probe the thickest section for tenderness and slice across the grain after resting."];
    if (ribs && smoke) return ["smokedRibs", "Use thick short ribs over steady indirect smoke. Describe the form and cut direction to order, probe the meat away from bone and, if using a glaze, apply it later. Avoid the whole-brisket trimming and slicing routine."];
    if (chuck && smoke) return ["chuck", "Treat chuck as a compact roast. Check the tough seams for tenderness and choose slicing or shredding before setting the endpoint."];
    if (ribs && (pot || oven)) return ["ribs", "Brown thick short ribs and braise them covered in liquid until probe-tender. Use the cut and bone to determine the shape and serving method."];
    if ((brisket || chuck) && (pot || oven)) return ["braising", brisket ? "Braise the brisket in a single piece when practical and slice across the grain after resting in its juices." : "Brown chuck in batches, then use a gentle covered braise; use the cooking liquid to build the sauce and check that the connective tissue has softened."];
    if (picanha && (grill || smoke || oven || pan)) return ["picanha", "Keep a useful fat cap and say how to render it over the selected heat without flare-ups. Decide on whole roast versus steaks and give the grain direction for that form."];
    if (lean && (grill || smoke || oven || pan)) return ["flank", "For this lean, long-grained cut, use a short cook for thin pieces and slice thinly across the visible grain. If smoking, use a brief smoke stage followed by a finish only if the selected equipment can support it; never treat this like brisket."];
    if (filet && oven) return ["tenderloin", "Use even portions and a controlled roast, checking the small lean center early. Scale the technique to medallions versus a whole fillet."];
    if ((filet || strip || /ribeye|אנטריקוט/i.test(meat)) && (smoke || /reverse.sear|ריברס/i.test(heat))) return ["reverseSear", "A thick steak gets gentle indirect heat followed by brief high heat when supported by the chosen equipment. For ribeye let the marbled center warm evenly; for striploin render the fat edge; for fillet check the lean center early. Do not import temperatures from the source."];
    if (pan && (filet || strip || /ribeye|אנטריקוט/i.test(meat))) return ["skillet", filet ? "For lean medallions, sear in batches and check the center early." : strip ? "Render the fat edge before searing the broad faces." : "Account for marbling and manage excess rendered fat while searing the broad faces."];
    if (/ribeye|אנטריקוט/i.test(meat) && grill) return ["ribeye", "Use the steak thickness to decide between direct grilling alone or a gentler finish; use the marbling and surface browning to drive the sequence."];
    if (pot) return ["braising", "Brown in batches and maintain a gentle covered simmer; adjust the size of pieces and the readiness cue to the selected cut."];
    return null;
  }
  const TIPS = Object.freeze({
    chuck: { source: "chuck", he: "בנתח לבישול ארוך בודקים גם רכות בכמה מקומות. אם השיפוד עדיין נתקל בהתנגדות, ממשיכים בבישול גם כשהזמן המשוער הסתיים.", en: "For a slow-cooking cut, check tenderness in several places. Continue cooking if a probe still meets resistance, even after the estimated time." },
    grillGas: { source: "grillGas", he: "בבישול עקיף מכבים את המבער שמתחת לבשר ומשאירים מקור חום לצדו. סוגרים את מכסה הגריל כדי שהחום יקיף את המזון.", en: "For indirect cooking, turn off the burner below the food and keep heat beside it. Close the grill lid so heat circulates around the food." },
    grillCharcoal: { source: "grillCharcoal", he: "לצלייה עקיפה מסדרים את הגחלים בצד ומשאירים שטח ללא גחלים מתחת למזון. בישול ממושך כזה נעשה עם מכסה המנגל סגור.", en: "For indirect cooking, bank the coals to one side and leave none directly below the food. Keep the barbecue lid closed during this longer cook." },
    charcoalReady: { source: "barbecue", he: "ממתינים לגחלים זוהרות עם אפר אפור. להבות עלולות להשחיר את החוץ לפני שהמרכז מוכן; מזיזים את הבשר כשיש התלקחות.", en: "Wait for glowing coals with grey ash. Flames can blacken the outside before the centre is cooked; move the meat away from flare-ups." },
    barbecueFinish: { source: "barbecue", he: "אפשר לבשל תחילה בתנור ולסיים במנגל לטעם הצלוי. הבישול המקדים צריך להגיע למוכנות; הצריבה האחרונה נועדה להשחמה.", en: "You can cook in the oven first and finish on the barbecue for grilled flavour. Complete the initial cooking; the final sear is for browning." },
    basic: { source: "basic", he: "בלי מדחום משלבים כמה בדיקות: פותחים את החלק העבה ובודקים אדים גם במרכז ובישול לכל העובי. זמן או צבע לבדם אינם מספיקים; אין בכך מדידה של מידת עשייה מדויקת.", en: "Without a thermometer, combine checks: cut into the thickest part and check for steam at the centre and cooking throughout. Time or colour alone is insufficient; this does not measure precise doneness." },
    sousVide: { source: "sousVide", he: "זמן סו־ויד תלוי גם בעובי ובטמפרטורת ההתחלה. לוח הזמנים כאן מיועד לבשר מופשר מהמקרר, בשכבה אחת ובאמבט מבוקר; אין להעתיק אותו לבשר קפוא או עבה יותר.", en: "Sous-vide time also depends on thickness and starting temperature. This schedule is for thawed, refrigerated meat in a single layer in a controlled bath; do not reuse it for frozen or thicker meat." },
    sousVideBag: { source: "sousVide", he: "שקית צפה או בשר חופף מתחממים אחרת. הוציאו אוויר, השאירו את הבשר שקוע ואת המים חופשיים לזרום מסביב.", en: "Floating bags and overlapping pieces heat differently. Remove air, keep the meat submerged and leave room for water circulation." },
    sousVideSear: { source: "sousVide", he: "ייבוש יסודי לפני הצריבה מאפשר להשחים את המשטח מהר, בלי להאריך את הבישול במחבת.", en: "Dry the surface thoroughly before searing so it browns quickly without a long additional pan cook." },
    clean: { source: "hygiene", he: "אחרי מגע בבשר נא, שטפו ידיים וכלים לפני המשך העבודה עם אוכל מוכן.", en: "After handling raw meat, wash hands and utensils before handling ready-to-eat food." },
    produce: { source: "hygiene", he: "שטפו ירקות במים זורמים לפני החיתוך, והשתמשו בקרש נפרד מזה של הבשר הנא.", en: "Rinse produce under running water before cutting; use a separate board from raw meat." },
    thermometer: { source: "hygiene", he: "מדדו בחלק העבה ביותר, בלי לגעת בעצם או בשומן. זמן וצבע לבדם אינם בדיקת מוכנות בטוחה.", en: "Measure in the thickest part, away from bone and fat. Time and colour alone cannot establish safe doneness." },
    chill: { source: "hygiene", he: "שאריות יש להעביר לכלים רדודים ולמקרר בתוך שעתיים, או שעה כשחם מ־32°C.", en: "Refrigerate leftovers in shallow containers within two hours, or one hour above 32°C." },
    keepCold: { source: "hygiene", he: "עד ההגשה, שמרו מזון מתכלה במקרר שמכוון ל־4°C או פחות.", en: "Until serving, keep perishable food in a refrigerator set to 4°C or below." },
    marinate: { source: "marinade", he: "משרים במקרר. אם רוצים להשתמש במרינדה גם כרוטב, שומרים מנה נקייה בנפרד לפני הכנסת הבשר הנא.", en: "Marinate in the refrigerator. Reserve a clean portion for sauce before adding raw meat." },
    serve: { source: "marinade", he: "להגשה השתמשו בצלחת ובמלקחיים נקיים, שלא נגעו בבשר הנא מאז שנשטפו.", en: "Serve with a clean plate and tongs that have not touched raw meat since washing." },
    space: { source: "grill", he: "בגריל, צפיפות על הרשת מאריכה את הצלייה. השאירו מרווחים ועבדו בכמה סבבים לפי הצורך.", en: "On a grill, crowding the grate increases cooking time. Leave space and cook in batches if needed." },
    rest: { source: "temperature", he: "בנתחים שלמים של בקר, טלה ועגל נדרשות לפחות 3 דקות מנוחה אחרי ההגעה לטמפרטורת הליבה הדרושה; גם כשהמדחום מראה שהבשר מוכן, אין לדלג על המנוחה.", en: "Whole beef, lamb and veal cuts need at least three minutes rest after reaching the required internal temperature; do not skip resting just because the thermometer says the meat is ready." },
    slice: { source: "slicing", he: "לאחר המנוחה, זהו את כיוון הסיבים ופרסו בניצב להם. קיצור הסיבים מקל על הלעיסה.", en: "After resting, identify the grain and slice across it. Shorter muscle fibres make the meat easier to chew." },
    brisket: { source: "brisket", he: "בבריסקט בבישול ארוך, בודקים גם רכות: הגעה לטמפרטורה לבדה אינה מבטיחה שהנתח התרכך.", en: "For slow-cooked brisket, also test tenderness: reaching a temperature alone does not guarantee a tender cut." },
    ribs: { source: "ribs", he: "בצלעות בבישול ארוך, בדקו בכמה נקודות שהמדחום נכנס בקלות; סביב 95°C הוא נקודת בדיקה לרכות, לא הבטחה.", en: "For slow-braised short ribs, check that a probe enters easily in several places. Around 95°C is a tenderness checkpoint, not a guarantee." },
    brown: { source: "braising", he: "בהשחמה לפני בישול ארוך, עבדו בסבבים עם מרווח בין הקוביות. צפיפות גורמת לבשר להתבשל בנוזלים במקום להשחים.", en: "When browning before braising, work in batches with space between cubes. Crowding makes the meat simmer in liquid instead of brown." },
    simmer: { source: "braising", he: "בבישול מכוסה בנוזלים, שמרו על בעבוע עדין ומכסה שסוגר היטב. רתיחה חזקה עלולה לייבש את הבשר.", en: "For covered braising, maintain a gentle simmer and a close-fitting lid. Vigorous boiling can dry the meat." },
    braiseRest: { source: "braising", he: "בשר שעבר בישול ארוך נוטה להתייבש כשהוא חשוף לאוויר; השאירו אותו בנוזלי הבישול בזמן המנוחה.", en: "Braised meat tends to dry when exposed to air; leave it in its cooking liquid while resting." },
    preheat: { source: "oven", he: "אפשר לבדוק במדחום תנור נפרד שהחום בפועל הגיע לטמפרטורה שבמתכון; התצוגה המובנית לא תמיד מדויקת בזמן החימום המקדים.", en: "An independent oven thermometer can confirm the recipe temperature has been reached; the built-in display may be unreliable during preheating." },
    rub: { source: "brisket", he: "ערבבו את התבלינים היבשים לפני מריחתם, ופזרו את התערובת באופן אחיד על שני צדי הבשר.", en: "Mix dry seasonings before applying them, then distribute the mixture evenly over both sides of the meat." },
    bbqReduce: { source: "bbq", he: "ברוטב ברביקיו מבושל, מסמיכים בבעבוע עדין אחרי הרתיחה. המרקם הוא סימן חשוב לצד משך הבישול המשוער.", en: "For cooked barbecue sauce, reduce to a gentle simmer after boiling and cook until thickened. Watch consistency as well as the estimated time." },
    dressing: { source: "vinaigrette", he: "ברוטב על בסיס שמן וחומץ, אפשר לנער את המרכיבים בצנצנת סגורה עד שהם מתערבבים היטב.", en: "For an oil-and-vinegar dressing, shake the ingredients in a closed jar until well combined." }
  });
  const WARNINGS = {
    thickness: ["עובי הנתח חסר", "בלי עובי אי אפשר להתאים היטב את משך הבישול. התחילו למדוד מוקדם והסתמכו על טמפרטורת הליבה וסימני המוכנות.", "Piece thickness is missing", "Without thickness, timing is less reliable. Start checking early and use the internal target and readiness cues."],
    equipment: ["רשימת הציוד חסרה", "המחולל לא השלים את רשימת הציוד. עברו על כל השלבים מראש וודאו שיש כלי בישול מתאים ומדחום מזון.", "Equipment list is missing", "The equipment list was not completed. Read all steps first and have the specified cookware and a food thermometer ready."],
    readiness: ["תיאור המרקם חסר", "לא הושלם הסבר על המרקם הרצוי. טמפרטורת הליבה היא הנחיית בישול, אך אינה מבטיחה מרקם מוצלח.", "Texture cue is missing", "The desired texture was not described. The internal target is cooking guidance, not a guarantee of texture."],
    timing: ["פירוט הזמנים אינו מלא או אינו עקבי", "יש חוסר או סתירה בין זמני השלבים לסיכום. לכן הסיכום אינו מוצג כזמן כולל; בדקו מוכנות במדחום ובסימנים שבמתכון.", "Timing is incomplete or inconsistent", "Step timings and the summary are missing or disagree. The total is withheld; use the thermometer and the recipe’s readiness cues."],
    sauces: ["לא התקבל מתכון לרוטב", "המנה העיקרית מוצגת, אך המחולל לא השלים רוטב. אין צורך ברוטב כדי להכין את המנה.", "No sauce recipe was returned", "The main dish is shown, but the sauce was not completed. A sauce is not required to make the main dish."],
    sides: ["לא התקבל מתכון לתוספת", "המנה העיקרית מוצגת, אך המחולל לא השלים תוספת. היא אינה כלולה בכמויות ובשלבים שמופיעים כאן.", "No side recipe was returned", "The main dish is shown, but a side was not completed. No side is included in these quantities or steps."]
  };
  const REASONS = {
    service_unavailable: ["שירות היצירה לא החזיר מתכון כרגע. כדי שאפשר יהיה להמשיך, מוצג מתכון בסיסי מהתבניות שלנו.", "The generator did not return a recipe. A basic recipe from our templates is shown so you can continue."],
    incomplete: ["גם אחרי ניסיון תיקון נשארו חוסרים מהותיים או סתירות במתכון. במקומו מוצג מתכון בסיסי שלם.", "Essential omissions or contradictions remained after a repair attempt. A complete basic recipe is shown instead."],
    safety: ["המתכון שנוצר לא עמד בבדיקות הטמפרטורה או ההכנה שהוגדרו. ההוראות הבעייתיות הוחלפו במתכון בסיסי אחר.", "The generated recipe did not meet the configured temperature or preparation checks. Those instructions were replaced with a different basic recipe."],
    network: ["לא התקבלה תשובה מהשרת. מוצג מתכון בסיסי ששמור באתר, ואפשר לנסות שוב כדי לקבל מתכון מותאם.", "The server did not respond. A basic recipe included with the site is shown; retry for a customised recipe."]
  };
  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function generation(value) {
    if (value?.kind === "guided" && ["basic", "sous_vide"].includes(value.mode)) return { kind: "guided", mode: value.mode };
    if (!value || value.kind !== "baseline" || !Object.hasOwn(REASONS, value.reason)) {
      const reference = value?.reference;
      return value?.kind === "ai" && typeof reference === "string" && Object.hasOwn(SOURCES, reference)
        ? { kind: "ai", reference }
        : { kind: "ai" };
    }
    return { kind: "baseline", reason: value.reason,
      profile: ["braise", "steak", "poultry", "ground"].includes(value.profile) ? value.profile : "steak",
      method: ["oven", "pan", "grill"].includes(value.method) ? value.method : "pan" };
  }
  function tipFor(step, { phase, recipe, context = {}, section = "main", part } = {}, language = "en") {
    const s = String(step || ""), safety = Quality.safetyReference(recipe, context), cooking = Quality.cookingReference(context);
    const partText = `${part?.title || part?.name || ""} ${(part?.ingredients || []).join(" ")}`;
    const protocol = recipe?.main?.metadata?.cooking_protocol;
    if (section === "main" && ["basic_v1", "basic_v2", "sous_vide_v1"].includes(protocol)) {
      let id = "clean";
      if (protocol === "sous_vide_v1") id = /מייבשים|pat thoroughly dry/i.test(s) ? "sousVideSear" : /אוטמים|seal following/i.test(s) ? "sousVideBag" : /אמבט|bath/i.test(s) ? "sousVide" : /מגישים|serve/i.test(s) ? "serve" : "clean";
      else {
        const method = recipe?.main?.metadata?.cooking_method;
        if (/השחמה בלבד|browning finish/i.test(s)) id = "barbecueFinish";
        else if (/ממתינים לגחלים|wait for glowing coals/i.test(s)) id = "charcoalReady";
        else if (/מבער.*כבוי|ללא מבער דולק|burner off|no lit burner/i.test(s)) id = method === "bbq" ? "grillCharcoal" : "grillGas";
        else if (phase === "rest") id = /נוזלי הבישול|cooking liquid/i.test(s) ? "braiseRest" : "serve";
        else id = /פותחים|פותחים את החלק|cut open|cut into/i.test(s) ? "basic" : /בעבוע|simmer|bubbling/i.test(s) ? "simmer" : phase === "cook" ? "basic" : "clean";
      }
      const tip = TIPS[id];
      return { id, text: tip[language === "he" ? "he" : "en"], source: SOURCES[tip.source], general: id === "clean" };
    }
    let id = "clean", general = true;
    if (/שארי|leftovers/i.test(s)) { id = "chill"; general = false; }
    else if (/השר|משר|מרינדה|marinat/i.test(s)) { id = "marinate"; general = false; }
    else if (/מקרר|refrigerat/i.test(s) && /אחס|שמר|שומרים|store|keep/i.test(s)) { id = "keepCold"; general = false; }
    else if (/מחממים.*תנור|preheat.*oven/i.test(s)) { id = "preheat"; general = false; }
    else if (section === "main" && /תבלינים|תערובת תיבול|תערובת התיבול|dry rub|seasoning mixture/i.test(s) && /מערבבים|מעסים|מורחים|mix|rub|coat/i.test(s)) { id = "rub"; general = false; }
    else if (section === "main" && phase === "rest" && /נוזלי הבישול|cooking liquid/i.test(s)) { id = "braiseRest"; general = false; }
    else if (section === "main" && /מנוחה|לנוח|מניחים.*לנוח|\brest\b/i.test(s) && safety.restMinutes) { id = "rest"; general = false; }
    else if (section === "main" && /פורסים|פרסו|פריסה|\bslic(?:e|ing)\b/i.test(s) && safety.minimumC === 63) { id = "slice"; general = false; }
    else if (/מדחום|ליבה|thermometer|internal|probe/i.test(s)) { id = "thermometer"; general = false; }
    else if (section === "main" && phase === "cook" && /משחימ|השחמ|brown/i.test(s) && /קוביות|סבבים|cubes|batches/i.test(s)) { id = "brown"; general = false; }
    else if (section === "main" && phase === "cook" && /בעבוע|רתיחה|simmer|boil/i.test(s) && /מכס|מכוס|cover/i.test(s)) { id = "simmer"; general = false; }
    else if (section === "main" && cooking && phase === "cook" && /תנור|מבשלים|רכות|oven|tender|cook/i.test(s)) { id = cooking.name.endsWith("Chuck") ? "chuck" : cooking.name.startsWith("Weber") ? "brisket" : "ribs"; general = false; }
    else if (/ירקות|מלפפו|עגבני|תפוחי (?:ה)?אדמה|בצל|גזר|vegetable|cucumber|tomato|potato|onion|carrot/i.test(s) && /חותכ|שטפ|שוטפ|קוצצ|cut|chop|rinse|wash/i.test(s)) { id = "produce"; general = false; }
    else if (section !== "main" && /ברביקיו|barbecue|bbq/i.test(partText) && /מבשלים|מרתיח|מסמיך|סמיך|cook|boil|simmer|thick/i.test(s)) { id = "bbqReduce"; general = false; }
    else if (section !== "main" && /חומץ|vinegar/i.test(partText) && /שמן|oil/i.test(partText) && !/קטשופ|barbecue|bbq|ketchup/i.test(partText) && /מערבבים|טורפים|mix|whisk|shake/i.test(s)) { id = "dressing"; general = false; }
    else if (/הגש|מגיש|serve|serving/i.test(s)) { id = "serve"; general = false; }
    else if (section === "main" && phase === "cook" && /grill|bbq|גריל|ברביקיו/i.test(`${context.methodId || ""} ${context.method || ""}`)) { id = "space"; general = false; }
    else if (section === "main" && phase === "cook") { id = "thermometer"; general = false; }
    const tip = TIPS[id], source = SOURCES[tip.source];
    return { id, text: tip[language === "he" ? "he" : "en"], source, general };
  }
  function stepHTML(step, options, language = "en") {
    const tip = tipFor(step, options, language), he = language === "he";
    return `<details class="recipe-step-tip"><summary>${he ? (tip.general ? "תזכורת להכנה" : "טיפ לשלב") : (tip.general ? "Preparation reminder" : "Step tip")}</summary><div class="recipe-tip-content"><p>${escape(tip.text)}</p><a href="${escape(tip.source.url)}" target="_blank" rel="noopener noreferrer">${he ? "מקור: " : "Source: "}${escape(tip.source.name)}<span class="sr-only"> — ${escape(tip.source.title)}</span></a></div></details>`;
  }
  function effectiveContext(recipe, context = {}) {
    const g = generation(recipe?.generation);
    // A substituted method must be assessed and labelled as the actual recipe.
    if (g.kind !== "baseline") return context;
    const title = recipe?.main?.title || "";
    const cutId = /untrib|אונטריב|אונטרייב/i.test(title) ? "chuck_roll" : /shaitel|rump|שייטל/i.test(title) ? "rump" : /brisket|בריסקט/i.test(title) ? "brisket" : /short ribs|אסאדו|שפונדרה/i.test(title) ? "short_ribs" : g.profile === "braise" ? "chuck" : "";
    return { ...context, userQuestion: "", cutId, cut: title, methodId: g.method, method: g.method };
  }
  function notes(recipe, context = {}, language = "en") {
    const he = language === "he", report = Quality.review(recipe, effectiveContext(recipe, context)), g = generation(recipe?.generation);
    const result = report.warnings.map(code => ({ code, title: WARNINGS[code][he ? 0 : 2], text: WARNINGS[code][he ? 1 : 3] }));
    if (g.kind === "guided") {
      result.push({ code: "equipment_path", title: he ? "התאמה לציוד" : "Equipment adaptation", text: he ? (g.mode === "basic" ? "החיתוך והבישול מותאמים לכלים רגילים ולבשר מבושל לכל עוביו. בדיקות האדים והמרקם הן חלופה מעשית לפי הנחיות FSA, ולא מדידת טמפרטורה או הבטחה למידת עשייה מדויקת." : "זמני האמבט מבוססים על מדריך Douglas Baldwin ומותאמים לנתח ולעובי שנבחרו. הם דורשים מכשיר מבוקר, בשר מופשר מהמקרר ועובי שאינו עולה על הרשום. זמן האמבט הוא משך מלא שאין לקצר; שאר זמני העבודה משוערים.") : (g.mode === "basic" ? "Cut size and cooking are adapted to ordinary cookware and meat cooked throughout. Steam and texture checks follow practical FSA guidance; they are not a temperature measurement or a promise of precise doneness." : "Bath times are based on Douglas Baldwin’s guide and adapted to the selected cut and thickness. They require a controlled circulator, thawed refrigerated meat and the stated maximum thickness. Do not shorten the full bath time; other preparation times are estimates.") });
      if (context.userQuestion) result.push({ code: "custom_request", title: he ? "הבקשה החופשית" : "Custom request", text: he ? "במסלול הזה הותאמו הנתח, התיבול, הכמות והציוד. הבקשה החופשית הקודמת לא יושמה; בדקו במיוחד התאמה לאלרגיות ולהגבלות תזונה." : "This path adapts cut, seasoning, quantity and equipment. The previous custom request was not applied; check allergies and dietary restrictions in particular." });
    }
    if (g.kind === "baseline") {
      result.unshift({ code: "replacement", title: he ? "למה מוצג מתכון חלופי?" : "Why a replacement recipe?", text: REASONS[g.reason][he ? 0 : 1] });
      result.push({ code: "preferences", title: he ? "מה השתנה?" : "What changed?", text: he ? "זו גרסה בסיסית בתיבול מלח ופלפל. השיטה והחיתוך המחייבים הם אלה שמופיעים במתכון; סגנון הטעמים והבקשה האישית לא יושמו. בדקו התאמה למגבלות תזונה לפני ההכנה." : "This is a basic salt-and-pepper recipe. Follow its stated method and cut preparation; the requested flavour and custom instructions were not applied. Check dietary suitability before cooking." });
    }
    for (const section of ["sauces", "sides"]) {
      const replacement = generation(recipe?.sectionGenerations?.[section]);
      if (replacement.kind !== "baseline") continue;
      result.push({ code: `replacement_${section}`, title: he ? (section === "sauces" ? "הרוטב הוחלף בגרסה בסיסית" : "התוספת הוחלפה בגרסה בסיסית") : (section === "sauces" ? "The sauce was replaced with a basic version" : "The side was replaced with a basic version"), text: he ? "הניסיון ליצור מחדש את החלק הזה לא החזיר מתכון מתאים. מוצגת חלופה מתבנית קבועה, שאינה מיישמת את בקשת הטעמים או הבקשה האישית. המנה העיקרית נשארה כפי שהייתה." : "Regenerating this section did not return a suitable recipe. A fixed-template alternative is shown; requested flavours and custom instructions are not applied to it. The main dish was kept unchanged." });
    }
    return result;
  }
  function reviewHTML(recipe, context = {}, language = "en") {
    const he = language === "he", g = generation(recipe?.generation);
    if (recipe?.recipeVersion !== Quality.VERSION) return `<details class="recipe-quality"><summary>${he ? "פרטים והערות למתכון" : "Recipe details and notes"}</summary><div class="recipe-quality-content"><p>${he ? "למתכון הזה אין בדיקת שלמות עדכנית. יצירה מחדש תפעיל את הבדיקות החדשות." : "This recipe has no current completeness check. Regenerate to apply the new checks."}</p></div></details>`;
    const report = Quality.review(recipe, effectiveContext(recipe, context)), m = recipe.main?.metadata || {};
    const details = notes(recipe, context, language);
    const guided = g.kind === "guided";
    const provenance = guided ? (he ? "מתכון מתבנית שהותאמה לנתח, לתיבול ולציוד שבחרת. המתכון טרם נוסה במטבח." : "An authored template adapted to your cut, seasoning and equipment. Not kitchen-tested.") : (he ? (g.kind === "baseline" ? "מתכון מתבנית קבועה. המתכון טרם נוסה במטבח." : "נוצר בעזרת AI. המתכון טרם נוסה במטבח.") : (g.kind === "baseline" ? "A fixed-template recipe. Not kitchen-tested." : "AI-generated. Not kitchen-tested."));
    return `<details class="recipe-quality"><summary>${he ? "פרטים והערות למתכון" : "Recipe details and notes"}</summary><div class="recipe-quality-content">
      <strong class="recipe-caveat-label">${he ? (g.kind === "baseline" ? "מתכון בסיסי חלופי" : "מתכון עם הערות הכנה") : (g.kind === "baseline" ? "Basic alternative recipe" : "Recipe with preparation notes")}</strong>
      <p>${provenance}</p>
      ${g.reference ? `<p><strong>${he ? "השראה לשיטת ההכנה" : "Cooking technique inspiration"}</strong> · ${sourceLink(SOURCES[g.reference])}</p>` : ""}
      ${details.length ? `<ul class="recipe-caveats">${details.map(n => `<li><strong>${escape(n.title)}</strong><p>${escape(n.text)}</p></li>`).join("")}</ul>` : ""}
      <h4>${he ? "מה נבדק?" : "What was checked?"}</h4>
        <p>${guided ? (he ? "יש להתאים את הבשר לחיתוך ולציוד המפורטים במתכון ולבצע את בדיקות המוכנות שבשלבים." : "Match the stated cut size and equipment, and follow the readiness checks in the steps.") : he ? "המשקל, עובי הנתח והציוד בפועל עשויים להיות שונים מההנחות במתכון. לכן הזמנים הם הערכה למנה העיקרית בלבד, וצריך לבדוק טמפרטורה ומוכנות בזמן הבישול." : "Actual weight, thickness and equipment may differ from this recipe’s assumptions. Times estimate the main dish only; check temperature and readiness during cooking."}</p>
        <p>${he ? (report.passed ? "הבדיקה האוטומטית לא זיהתה חוסרים בכמויות, במספר המנות, בסכום הזמנים וברשימות המרכיבים והשלבים. " : "הבדיקה האוטומטית מצאה את החוסרים שמפורטים למעלה. ") : (report.passed ? "Automated checks found no omissions in quantities, servings, time totals or ingredient and step lists. " : "Automated checks found the omissions listed above. ")}${he ? "זו אינה בדיקת טעם, בדיקת כל הקשרים בין המרכיבים לשלבים או אישור מקצועי." : "This is not a taste test, a check of every ingredient-to-step relationship, or professional approval."}</p>
        <p>${he ? "הטיפים ליד השלבים נבחרים מאוסף מקורות שנבדקו. הקישור תומך בטיפ בלבד, לא במתכון כולו; אין כאן טענה שהמתכון נוסה או אושר בידי המקור." : "Step tips are selected from a checked source collection. Each link supports that tip only, not the whole recipe; no source is claimed to have tested or approved this recipe."}</p>
      <p><strong>${he ? "הנחות המתכון:" : "Recipe assumptions:"}</strong> ${Number.isFinite(m.meat_weight_g) ? `${m.meat_weight_g} ${he ? "גרם בסך הכול" : "g total"}` : "—"} · ${Number.isFinite(m.piece_thickness_cm) ? `${m.piece_thickness_cm} ${he ? "ס״מ עובי" : "cm thick"}` : (he ? "עובי לא צוין" : "thickness unspecified")}</p>
      <p><strong>${he ? "ציוד:" : "Equipment:"}</strong> ${(recipe.main?.equipment || []).map(escape).join(" · ") || "—"}</p>
      <p>${Number.isFinite(m.target_internal_c) ? `<strong>${he ? "טמפרטורת ליבה במתכון:" : "Internal target:"}</strong> ${escape(m.target_internal_c)}°C. ` : ""}${escape(m.doneness_cue)}</p>
      <a href="${guided ? (g.mode === "basic" ? SOURCES.basic.url : SOURCES.sousVide.url) : Quality.SOURCE_URL}" target="_blank" rel="noopener noreferrer">${guided ? (he ? "מקור להנחיות השיטה: " : "Method guidance: ") + (g.mode === "basic" ? "Food Standards Agency" : "Douglas Baldwin") : (he ? "טבלת טמפרטורות לבישול — FoodSafety.gov" : "Cooking temperature chart — FoodSafety.gov")}</a>
    </div></details>`;
  }
  function sourceLink(source) {
    return `<a href="${escape(source.url)}" target="_blank" rel="noopener noreferrer">${escape(source.name)} · ${escape(source.title)}</a>`;
  }
  function mountSourceLibrary(doc) {
    const button = doc.querySelector("[data-recipe-sources]");
    const dialog = doc.querySelector("#recipe-sources-dialog");
    if (!button || !dialog) return;
    button.addEventListener("click", () => {
      const he = doc.documentElement.lang === "he";
      dialog.innerHTML = `<form method="dialog" class="recipe-source-header"><h2 id="recipe-sources-title">${he ? "איך המתכונים נוצרים?" : "How recipes are made"}</h2><button type="submit" autofocus aria-label="${he ? "סגירה" : "Close"}">×</button></form>
        <p>${he ? "שרת ה־AI מתאים מתכונים לנתח ולשיטת הבישול שבחרתם. כשיש התאמה, הוא מקבל השראה ממתכון שפורסם או ממדריך בישול מתוך הרשימה שבדקנו. ליד המתכון אפשר לראות את מקור ההשראה שנבחר." : "An AI server adapts recipes to your cut and cooking method. When a reference matches, the server uses guidance from a published recipe or cooking guide in this reviewed collection. The selected reference appears in the recipe notes."}</p>
        <p>${he ? "למסלולים מודרכים ולמתכוני גיבוי יש הוראות מוכנות מראש. מתכונים שנוצרו ב־AI עוברים בדיקות אוטומטיות של שלמות ועקביות. את הגרסאות באפליקציה טרם ניסינו במטבח." : "Guided methods and alternatives use authored instructions. AI recipes go through automated checks for completeness and consistency. The app’s versions have yet to be kitchen-tested."}</p>
        <h3>${he ? "מקורות לבישול ולבטיחות מזון" : "Cooking and food safety sources"}</h3>
        <ul>${Object.values(SOURCES).map(source => `<li>${sourceLink(source)}</li>`).join("")}</ul>`;
      dialog.showModal();
    });
  }
  if (typeof document !== "undefined") mountSourceLibrary(document);
  return { SOURCES, TIPS, generation, effectiveContext, notes, tipFor, stepHTML, reviewHTML, recipeReference };
});
