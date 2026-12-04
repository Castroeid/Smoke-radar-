# Recipe reliability — caveats and sourced step tips (version 3)

A completeness failure should not strand the user without a recipe. It must also
not turn an unsafe or unusable draft into a “verified” recipe by adding a badge.
The collapsed **פרטים והערות למתכון** disclosure preserves the generation type,
replacement reasons, caveats and explicit statement that the recipe has not been
kitchen-tested. Every step tip and its source are collapsed independently by default.
Weight, thickness, equipment, internal temperature and cooking instructions remain
visible; duplicate metadata cards were removed from the mobile screen. A persistent
information button opens the source catalog. Individual tip links support their
tips, and new AI recipes can also display the reference that informed the main
cooking technique.

## Response policy

1. Generate structured instructions and perform the existing checks. One bounded
   repair attempt is retained. Preserve an earlier usable draft if repair fails.
2. An explicit allowlist of optional omissions becomes explained caveats:
   missing thickness/equipment/texture cues, missing entire sauces or sides, and
   missing or conflicting timing. Suppress time summaries when timings disagree.
   Do not invent absent metadata or splice generic steps into an AI recipe.
3. Missing main instructions/amounts, malformed provided accompaniments,
   serving/weight contradictions, dietary mismatches, detected unsafe targets,
   missing required rest, and specialised curing/pasteurisation instructions
   remain blocking. Unknown future check failures default to blocking.
4. When no usable draft exists, or the model is unavailable, return a complete
   fixed-template alternative with the reason for replacement. The mobile app
   also has these templates for a failed network request after the app has loaded.
   This does not promise that a site that has never loaded works offline.
5. Alternatives adapt portions and broad meat family. Tough cuts use a covered
   oven braise with an explicit change to cubes; other cuts use a pan/grill
   template. The actual method, ingredients and preparation are visible. Flavour
   requests and custom instructions are explicitly not applied to this alternative.
   These are original house templates, not published or kitchen-tested recipes.

Main/sauce/side ingredients and instructions, numeric metadata, and replacement
provenance survive local/cloud serialization. Old saved versions do not inherit
new review labels or retroactive source attribution. Every displayed current
main/sauce/side step has either a relevant sourced tip or a clearly named general
preparation reminder. Raw AI chef tips are no longer presented as sourced advice.

## Source collection

`public/app/recipe-guidance.js` contains editorial paraphrases and an allowlist of
source URLs. The server chooses a cooking reference using the cut and method and
passes the relevant technique summary to the model. For example, smoked brisket
uses guidance on setting the bark and checking tenderness, smoked short ribs
emphasize their cut and probe placement, and thick steaks use indirect heat and a
short sear. The app stores the selected reference ID with the recipe. It resolves
links from the catalog, including when a recipe is reopened.

Tip selection uses step action, phase and cut. The app derives the tip text and
link from the same catalog. The collection is maintained in the code and does
not depend on a fresh web search per request. The sources inform techniques and
readiness checks. The app's generated quantities and instructions have yet to be
kitchen-tested.

| Source | Supported tips |
| --- | --- |
| [FoodSafety.gov: 4 Steps](https://www.foodsafety.gov/keep-food-safe/4-steps-to-food-safety) | Clean utensils, separate produce boards, thermometer placement, cold storage and leftovers |
| [FDA: outdoor food handling](https://www.fda.gov/food/buy-store-serve-safe-food/handling-food-safely-while-eating-outdoors) | Refrigerated marinating, reserve clean marinade, clean serving dishes |
| [Weber manual, page 11](https://digital-assets.weber.com/documents/48990_121219.pdf?fm=pdf#page=11) | Crowding increases grilling time |
| [Institute of Culinary Education](https://www.ice.edu/blog/how-find-grain-and-slice-steak-chef) | Slice across the grain after resting |
| [RICARDO / Christina Blais](https://www.ricardocuisine.com/en/articles/food-chemistry/643-how-to-perfect-the-art-of-braising) | Brown in batches, gentle simmer under a lid, rest braised meat in liquid |
| [King Arthur Baking](https://www.kingarthurbaking.com/recipes/resources/recipe-success-guide) | Independent thermometer during oven preheating |
| [Good Food BBQ sauce](https://www.bbcgoodfood.com/recipes/barbecue-sauce) / [vinaigrette](https://www.bbcgoodfood.com/recipes/classic-vinaigrette) | Simmer BBQ sauce to thicken; shake oil/vinegar dressings |
| Weber brisket / ThermoWorks short ribs (below) | Temperature alone does not establish tenderness |

## Temperature reference and limitations

The reference is [FoodSafety.gov's minimum internal temperature chart](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures),
accessed 2026-11-24: whole beef/lamb/veal 63°C plus at least 3 minutes rest;
ground meat 71°C; poultry 74°C. It is linked as temperature guidance, never as
the origin of or endorsement of an AI recipe. Higher tenderness targets can be
used. An internal target below the applicable baseline, a missing matching
target in the steps, or a detected contradictory internal target fails the gate.

A live preview sample exposed a separate culinary error: oven brisket described
as fall-apart tender at 63°C. The temperature check applies a conservative 90–99°C house range
and a probe/fork tenderness cue to brisket and thick short ribs/asado with slow
methods. The sources for the thermal principle are
[Weber's brisket guide](https://www.weber.com/IE/en/recipes/beef/beginner-brisket/weber-175674.html)
(90–95°C, with tenderness more important) and
[ThermoWorks' braised short ribs](https://www.thermoworks.com/blogs/thermoblog/whole-braised-short-ribs)
(around 95°C plus a tenderness check), accessed 2026-11-24. Applying that range
to generated recipes is our guardrail, not proof that a source tested or approved
the resulting recipe. This does not apply to thin quick-grilled short ribs.

These checks do **not** establish that a cooking time is physically sufficient,
that every step uses every listed ingredient, that seasoning proportions taste
good, or that every possible text contradiction is caught. The displayed weight
and thickness are generated assumptions, not measurements from the user's meat.
The prompt requests coherent methods, quantities and readiness cues; a model's
compliance with that prompt is not independent culinary validation. Generic
whole-cut rules must not be presented as a validated curing, raw-meat, cold
smoking or sous-vide protocol. Those methods need separate reviewed protocols.

## Equipment-specific paths (2026-11-24)

The app offers basic cookware without a thermometer and sous vide, alongside the
existing standard AI route. `recipe-protocols.js` supplies authored main dishes;
both server responses and network fallback use the same instructions. These paths
adapt cut, portions, seasoning and equipment, but not free-text requests. The UI
states this before generation. Their origin and limitations remain inside the
collapsed recipe notes, without a tested/verified badge.

- **Basic cookware:** tender cuts offer an ordinary pan, gas grill, charcoal
  barbecue and oven. Tough cuts offer a pot, oven, covered indirect gas/charcoal
  cooking, or an oven braise followed by an open-charcoal finish. Each choice
  changes the actual equipment and instructions; the shared method allowlist
  drives the UI and server validation. Pan strips and pot cubes remain unchanged
  as `basic_v1`, preserving saved recipes. Added methods use `basic_v2` with the
  selected `cooking_method` persisted in metadata. Tender steaks are limited to
  1.5 cm; slow-cooked pieces to 3 cm in a covered metal dish with liquid. Readiness combines steaming
  at the centre, cooking throughout and texture, with explicit continuation checks.
  This follows the [FSA's practical no-thermometer guidance](https://www.gov.uk/government/publications/cooking-your-food/cooking-your-food),
  accessed 2026-11-24. Neither colour nor elapsed time alone is treated as proof;
  no precise medium/rare result is promised. The thermometer tips from the standard
  route are not injected into these steps. The grill technique tips use
  [Weber's gas-grill guidance](https://contact-emea.weber.com/hc/en-us/articles/39518225669789-Direct-and-Indirect-Cooking-on-a-Gas-Barbecue)
  and [charcoal guidance](https://contact-emea.weber.com/hc/en-us/articles/360000623338-Charcoal-Grilling-Methods).
  Indirect cooking requires the barbecue lid and no direct heat beneath the dish;
  the UI states this before generation. For open barbecues the separate oven-first
  method follows the pre-cooking/finishing principle in
  [Food Standards Scotland's barbecue guidance](https://www.foodstandards.gov.scot/consumer-advice/food-safety/in-the-kitchen/parties-and-events/barbecue-food-safety).
  These sources were checked 2026-11-24 and do not endorse the authored recipes.
- **Sous vide:** uses [Douglas Baldwin's guide](https://douglasbaldwin.com/sous-vide.html),
  accessed 2026-11-24. Tender cuts use a 65°C bath with 75/90/105/120/150 minutes
  for maximum thickness 2/2.5/3/4/5 cm. These exceed Table 5.1's corresponding
  45/55/75/90/120-minute pasteurisation calculations for thawed meat starting at
  5°C. Tough cuts use a braise-like 80°C/24-hour adaptation of the tough-meat
  discussion; brisket uses 36 hours from the explicit 24–36-hour brisket guidance.
  These are adaptations, not a published recipe or kitchen validation. Bone-free
  pieces must be fully thawed, refrigerated, in a single layer and within the
  selected thickness. Timing starts after bath recovery; water circulation,
  submersion and uninterrupted heating are explicit. This is cook-and-serve only.
  Bath temperature is separately labelled, never reported as a measured core
  temperature. Bath duration is not multiplied or divided by portions.

The quality checker exempts only an exact match of the authored main ingredients,
steps, equipment, timing and metadata from the ordinary core-temperature gate.
An equipment flag or provenance tag alone cannot bypass checks. Preservation
instructions remain blocked. Shared quantity/dietary/timing checks still apply;
standard AI requests keep their thermometer requirements. Equipment, thickness,
bath metadata and guided provenance persist with saved recipes. Automated tests
cover tampered schedules, contradictory equipment, request validation, both
languages, serving boundaries, save/reopen and the single generation button.

## Next step toward a kitchen-tested label

Build a small fixed collection with complete quantities, weight/thickness,
equipment, temperatures and observable readiness cues. Cook each exact version
and record the date, tester, actual timing and outcome. Attribute any source
recipe accurately and distinguish adaptations. Only that tested version may carry
a kitchen-tested label; generating or changing it creates a new untested version.
User reports such as “I cooked this” should be stored separately from editorial
testing and never fabricated. No stars, confidence percentages or endorsements
are displayed without actual supporting records.

## Verification

The tests cover strict failures versus advisories, bounded repair, preserving an
initial usable draft, provider/network fallback, all baseline families across
languages/portion counts/methods, reviewed tip selection, safe links, both desktop
and mobile renderers, shopping and save/reopen preservation. Fixtures and browser
samples test software, not taste or cooking performance. Firestore security rules
are unchanged; account/storage regression tests remain part of the suite.

Desktop partial regeneration also keeps section-level replacement provenance, so a fallback sauce/side cannot be silently presented as customised AI output. A live preview sample also prompted a guard requiring the internal target before the first rest step, not only after resting.
