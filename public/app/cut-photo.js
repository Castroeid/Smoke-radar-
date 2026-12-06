window.CutPhoto = (() => {
  const text = {
    he: {
      prompt: "צלמו עד 4 תמונות של אותו נתח באור טוב: הצד הבשרני, צד השומן, הקצוות והתווית אם קיימת. אפשר להתחיל בתמונה אחת ולהוסיף זוויות לאחר הזיהוי.",
      camera: "הוסף צילום במצלמה", gallery: "הוסף מהגלריה", preview: "תמונה שנבחרה לניתוח", remove: "הסר תמונה", limit: "אפשר להוסיף עד 4 תמונות שונות.",
      stage: "מה מצב הנתח?", unknown: "לא בטוח", raw: "לפני בישול", cooked: "מבושל ומוכן להגשה",
      trimStage: "באיזה שלב של הקיצוב צולמו התמונות?", trimUnknown: "לא בטוח / לא רלוונטי", trimBefore: "לפני קיצוב / ניקוי", trimDuring: "במהלך הקיצוב", trimAfter: "אחרי קיצוב / ניקוי", trimMixed: "תמונות לפני ואחרי קיצוב", trimHelp: "גם שומן, קרומים ושרירים שהוסרו בקיצוב יכולים להשפיע על הזיהוי.",
      analyze: "זהה נתח והצע רעיונות", disclosure: "בלחיצה על הזיהוי יישלחו התמונות המוקטנות ל־OpenAI. התוצאה היא הערכה ולא אישור של סוג הנתח או בטיחותו.",
      preparing: "מכין את התמונה…", analyzing: "בודק את התמונה…", choose: "בחרו תמונה כדי להתחיל.",
      fileError: "לא הצלחנו לפתוח את התמונה. נסו לצלם שוב או לבחור קובץ JPG או PNG.",
      tooLarge: "התמונה גדולה מדי. נסו גרסה קטנה יותר.", busy: "הזיהוי עמוס כרגע. אפשר לנסות שוב בעוד רגע.",
      unavailable: "הזיהוי לא זמין כרגע. אפשר לנסות שוב או לבחור את הנתח ידנית.",
      suggested: "זיהוי משוער", uncertain: "קשה לזהות את הנתח מהתמונה", not_meat: "לא זוהה נתח בשר",
      ideas: "מה אפשר להכין?", serving: "רעיונות להגשה", recipe: "המשך למתכון עם הנתח הזה",
      manual: "יודעים איזה נתח זה? בחירה ידנית", manualLabel: "נתח בקר", placeholder: "בחרו נתח",
      manualCooked: "אם הנתח כבר מבושל ונפרס דק, אפשר להגיש אותו בכריך עם חרדל ומלפפון חמוץ. אם הוא מתפרק לסיבים, נסו אותו על תפוחי אדמה צלויים עם בצל.",
      manualRaw: "אפשר לבחור ציוד ושיטת בישול במחולל המתכונים.",
      stageHint: "בחרו למעלה אם הנתח לפני בישול או כבר מבושל כדי להמשיך.",
      activeCut: "הנתח שבחרתם", alternatives: "נתחים אפשריים נוספים (לא זיהוי ודאי)", nextPhoto: "מה כדאי לצלם עכשיו?", butchery: "הכוונה לקיצוב — רק לאחר אימות מול הקצב", confirm: "זה הנתח שלי", reject: "הזיהוי לא נכון / לא בטוח", selected: "בחר נתח זה", caution: "אין לחתוך לפי הערכה חזותית בלבד. אם לא בטוחים, עוצרים ומוודאים עם הקצב."
    },
    en: {
      prompt: "Add up to 4 photos of the same cut in good light: meat side, fat side, ends and the label if available. Start with one and add views after analysis.",
      camera: "Add camera photo", gallery: "Add from gallery", preview: "Selected cut photo", remove: "Remove photo", limit: "Add up to 4 different photos.",
      stage: "How is the meat prepared?", unknown: "Not sure", raw: "Before cooking", cooked: "Fully cooked, ready to serve",
      trimStage: "At what trimming stage were the photos taken?", trimUnknown: "Not sure / not applicable", trimBefore: "Before trimming", trimDuring: "During trimming", trimAfter: "After trimming", trimMixed: "Before and after trimming photos", trimHelp: "Fat, membranes and muscles removed during trimming can affect identification.",
      analyze: "Identify cut and suggest ideas", disclosure: "Choosing Identify sends resized photos to OpenAI. The result is an estimate, not confirmation of the cut or its safety.",
      preparing: "Preparing photo…", analyzing: "Checking the photo…", choose: "Choose a photo to start.",
      fileError: "Could not open this image. Take another photo or choose a JPG or PNG.",
      tooLarge: "This image is too large. Try a smaller copy.", busy: "Photo analysis is busy. Try again shortly.",
      unavailable: "Photo analysis is unavailable. Try again or choose the cut manually.",
      suggested: "Possible cut", uncertain: "The cut is hard to identify from this photo", not_meat: "No meat cut identified",
      ideas: "What could I make?", serving: "Serving ideas", recipe: "Continue to a recipe with this cut",
      manual: "Know the cut? Choose manually", manualLabel: "Beef cut", placeholder: "Choose a cut",
      manualCooked: "If the cooked meat slices thinly, try a sandwich with mustard and pickles. For pull-apart meat, serve it over roasted potatoes with onions.",
      manualRaw: "Choose your equipment and cooking method in the recipe generator.",
      stageHint: "Choose before cooking or fully cooked above to continue.", activeCut: "Your selected cut", alternatives: "Other possible cuts (not confirmed)", nextPhoto: "What should you photograph next?", butchery: "Butchery guidance — verify with your butcher first", confirm: "This is my cut", reject: "Incorrect / not sure", selected: "Choose this cut", caution: "Do not cut based on a visual estimate alone. If unsure, stop and check with your butcher."
    }
  };

  async function resize(file, tooLarge) {
    if (file.size > 25 * 1024 * 1024) throw Error(tooLarge);
    if (file.type && (!file.type.startsWith("image/") || file.type === "image/svg+xml")) throw Error("format");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(Error("format"));
        image.src = url;
      });
      const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.82, 0.62]) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= 1024 * 1024) return blob;
      }
      throw Error(tooLarge);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function mount(root, lang, catalog, openRecipe) {
    const t = text[lang] || text.he;
    root.innerHTML = `<section class="card cut-photo">
      <p>${t.prompt}</p>
      <div class="cut-photo-actions">
        <button type="button" class="btn btn-choice" id="cutCameraBtn">${t.camera}</button>
        <button type="button" class="btn btn-ghost" id="cutGalleryBtn">${t.gallery}</button>
      </div>
      <input type="file" id="cutCamera" accept="image/*" capture="environment" hidden>
      <input type="file" id="cutGallery" accept="image/*" multiple hidden>
      <div id="cutPreview" data-ph-no-capture class="ph-no-capture" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"></div>
      <p class="small" id="cutPhotoCount" aria-live="polite">0 / 4</p>
      <div class="field"><label for="cutStage">${t.stage}</label>
        <select id="cutStage"><option value="unknown">${t.unknown}</option><option value="raw">${t.raw}</option><option value="cooked">${t.cooked}</option></select>
      </div>
      <div class="field" id="cutTrimmingField"><label for="cutTrimming">${t.trimStage}</label>
        <select id="cutTrimming"><option value="unknown">${t.trimUnknown}</option><option value="before">${t.trimBefore}</option><option value="during">${t.trimDuring}</option><option value="after">${t.trimAfter}</option><option value="mixed">${t.trimMixed}</option></select>
        <small>${t.trimHelp}</small>
      </div>
      <small>${t.disclosure}</small>
      <button type="button" class="btn btn-primary" id="cutAnalyze" disabled>${t.analyze}</button>
      <p class="small" role="status" aria-live="polite" id="cutStatus">${t.choose}</p>
      <section id="cutAnswer" aria-live="polite" hidden>
        <h2 id="cutName"></h2><p id="cutObservation"></p>
        <div id="cutAlternatives"></div><div id="cutNextPhoto"></div><div id="cutButchery"></div>
        <button type="button" class="btn btn-choice" id="cutConfirm" hidden>${t.confirm}</button>
        <button type="button" class="btn btn-ghost" id="cutReject" hidden>${t.reject}</button>
        <h3 id="ideasTitle"></h3><ul id="cutIdeas"></ul>
      </section>
      <details id="manualCutDetails"><summary>${t.manual}</summary>
        <div class="field"><label for="photoCutId">${t.manualLabel}</label><select id="photoCutId"></select></div>
      </details>
      <p id="cutAdvice" class="small" hidden></p>
      <button id="photoRecipe" type="button" class="btn btn-primary" hidden>${t.recipe}</button>
    </section>`;
    const byId = id => root.querySelector("#" + id);
    const stage = byId("cutStage"), trimming = byId("cutTrimming"), analyze = byId("cutAnalyze"), status = byId("cutStatus");
    const answer = byId("cutAnswer"), manual = byId("photoCutId"), recipe = byId("photoRecipe");
    const preview = byId("cutPreview"), advice = byId("cutAdvice");
    let photos = [], preparing = false, prediction = null, controller = null, generation = 0, rejected = false;
    let predictionStage = null;
    manual.add(new Option(t.placeholder, ""));
    for (const cut of catalog) manual.add(new Option(cut.labels[lang], cut.id));

    function selectedCut() {
      return manual.value;
    }
    function updateAction() {
      const selected = selectedCut();
      recipe.hidden = !selected || stage.value !== "raw";
      advice.hidden = !selected || (!manual.value && stage.value !== "unknown" && predictionStage === stage.value);
      if (!advice.hidden) {
        const label = catalog.find(cut => cut.id === selected)?.labels[lang];
        const message = stage.value === "unknown" ? t.stageHint : stage.value === "cooked" ? t.manualCooked : t.manualRaw;
        advice.textContent = manual.value ? t.activeCut + " · " + label + ". " + message : message;
      }
      answer.hidden = !prediction || rejected || (Boolean(manual.value) && manual.value !== prediction.cutId);
      byId("cutConfirm").hidden = !prediction?.cutId || Boolean(manual.value);
      byId("cutReject").hidden = !prediction || prediction.status === "not_meat" || rejected;
      const showIdeas = predictionStage === stage.value && Boolean(prediction?.ideas.length);
      byId("cutIdeas").hidden = !showIdeas;
      byId("ideasTitle").hidden = !showIdeas;
    }
    function clearResult() {
      prediction = null;
      rejected = false;
      manual.value = "";
      updateAction();
    }
    function invalidate() {
      generation++;
      controller?.abort();
      controller = null;
    }
    const track = name => window.SmokeAnalytics?.action("cutPhoto", name);
    function updatePhotoControls() {
      analyze.disabled = preparing || Boolean(controller) || photos.length === 0;
      byId("cutCameraBtn").disabled = preparing || photos.length >= 4;
      byId("cutGalleryBtn").disabled = preparing || photos.length >= 4;
      byId("cutPhotoCount").textContent = photos.length + " / 4";
    }
    function renderPreviews() {
      preview.replaceChildren();
      photos.forEach((photo, i) => {
        const wrap = document.createElement("div");
        const image = document.createElement("img");
        image.src = photo.url;
        image.alt = t.preview + " " + (i + 1);
        image.className = "ph-no-capture";
        image.setAttribute("data-ph-no-capture", "");
        image.style.cssText = "width:100%;height:110px;object-fit:contain;border-radius:8px";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn btn-ghost";
        remove.textContent = t.remove + " " + (i + 1);
        remove.disabled = preparing;
        remove.onclick = () => {
          invalidate();
          URL.revokeObjectURL(photo.url);
          photos = photos.filter(item => item !== photo);
          clearResult();
          track("photo_removed");
          status.textContent = photos.length ? "" : t.choose;
          renderPreviews();
        };
        wrap.append(image, remove);
        preview.append(wrap);
      });
      updatePhotoControls();
    }
    function releasePreview() {
      for (const photo of photos) URL.revokeObjectURL(photo.url);
      photos = [];
      preview.replaceChildren();
    }
    async function selectFile(input) {
      const files = Array.from(input.files || []);
      input.value = "";
      if (!files.length || preparing) return;
      if (files.length > 4 - photos.length) { status.textContent = t.limit; return; }
      invalidate();
      const turn = generation;
      clearResult();
      preparing = true;
      status.textContent = t.preparing;
      renderPreviews();
      try {
        for (const file of files) {
          const blob = await resize(file, t.tooLarge);
          if (generation !== turn) return;
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(",")[1]);
            reader.onerror = () => reject(Error("format"));
            reader.readAsDataURL(blob);
          });
          if (generation !== turn) return;
          if (photos.some(photo => photo.base64 === base64)) {
            status.textContent = t.limit;
            continue;
          }
          photos.push({ base64, url: URL.createObjectURL(blob) });
          track("photo_added");
        }
        if (status.textContent === t.preparing) status.textContent = "";
      } catch (error) {
        if (generation === turn) status.textContent = error.message === t.tooLarge ? t.tooLarge : t.fileError;
      } finally {
        if (generation === turn) { preparing = false; renderPreviews(); }
      }
    }
    function chooseCut(id, action) {
      if (!catalog.some(cut => cut.id === id)) return;
      manual.value = id;
      byId("manualCutDetails").open = true;
      track(action);
      updateAction();
    }
    function renderDetail(id, heading, content) {
      const target = byId(id);
      target.replaceChildren();
      if (!content) return;
      const title = document.createElement("h3");
      title.textContent = heading;
      const body = document.createElement("p");
      body.textContent = content;
      target.append(title, body);
    }
    for (const id of ["cutCamera", "cutGallery"]) {
      const input = byId(id);
      byId(id + "Btn").onclick = () => input.click();
      input.onchange = () => selectFile(input);
    }
    function contextChanged() {
      if (controller) invalidate();
      // Preserve an explicit user selection when they change the preparation stage.
      // The old context-specific AI answer is no longer valid.
      byId("cutTrimmingField").hidden = stage.value === "cooked";
      prediction = null;
      predictionStage = null;
      rejected = false;
      updatePhotoControls();
      if (photos.length && !preparing) status.textContent = "";
      updateAction();
    }
    stage.onchange = contextChanged;
    trimming.onchange = contextChanged;
    manual.onchange = () => {
      if (manual.value) track(prediction?.cutId ? (manual.value === prediction.cutId ? "confirmed" : "corrected") : "manual_selected");
      updateAction();
    };
    byId("cutConfirm").onclick = () => { if (prediction?.cutId) chooseCut(prediction.cutId, "confirmed"); };
    byId("cutReject").onclick = () => {
      rejected = true;
      manual.value = "";
      byId("manualCutDetails").open = true;
      track("rejected");
      updateAction();
      manual.focus();
    };
    recipe.onclick = () => {
      if (stage.value === "raw" && selectedCut()) { const inferred = manual.value === prediction?.cutId && ["beef", "lamb", "veal"].includes(prediction.species); track("recipe_opened"); openRecipe(selectedCut(), inferred ? prediction.species : "beef"); }
    };
    analyze.onclick = async () => {
      if (!photos.length || controller || preparing) return;
      window.SmokeAnalytics?.action("cutPhoto", "analysis_requested");
      invalidate();
      const turn = generation;
      controller = new AbortController();
      updatePhotoControls();
      clearResult();
      status.textContent = t.analyzing;
      try {
        const params = new URLSearchParams({ lang, stage: stage.value, trimming: stage.value === "cooked" ? "unknown" : trimming.value });
        const response = await fetch("/api/identify-cut?" + params, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({images: photos.map(photo => photo.base64)}), signal: controller.signal
        });
        if (!response.ok) {
          const errors = { 400: t.fileError, 413: t.tooLarge, 415: t.fileError, 429: t.busy };
          throw Error(errors[response.status] || t.unavailable);
        }
        const result = await response.json();
        if (generation !== turn) return;
        window.SmokeAnalytics?.action("cutPhoto", "analyzed");
        prediction = result;
        track(result.status === "suggested" ? "result_suggested" : result.status === "uncertain" ? "result_uncertain" : "result_not_meat");
        predictionStage = stage.value;
        byId("cutName").textContent = result.status === "suggested" ? t.suggested + " · " + result.cutName : t[result.status];
        byId("cutObservation").textContent = result.observation;
        const alternatives = byId("cutAlternatives");
        alternatives.replaceChildren();
        if (result.alternatives?.length) {
          const heading = document.createElement("h3"); heading.textContent = t.alternatives; alternatives.append(heading);
          for (const item of result.alternatives) {
            const row = document.createElement("div");
            const label = document.createElement("p"); label.textContent = item.name + (item.reason ? " — " + item.reason : "");
            row.append(label);
            if (catalog.some(cut => cut.id === item.cutId)) {
              const button = document.createElement("button"); button.type = "button"; button.className = "btn btn-ghost"; button.textContent = lang === "he" ? "בחר " + item.name : "Choose " + item.name;
              button.onclick = () => chooseCut(item.cutId, prediction?.cutId ? "corrected" : "candidate_selected"); row.append(button);
            }
            alternatives.append(row);
          }
        }
        renderDetail("cutNextPhoto", t.nextPhoto, result.nextPhoto);
        renderDetail("cutButchery", t.butchery, result.butchery ? result.butchery + " " + t.caution : "");
        const list = byId("cutIdeas");
        list.replaceChildren();
        for (const idea of result.ideas) {
          const li = document.createElement("li");
          li.textContent = idea;
          list.append(li);
        }
        byId("ideasTitle").textContent = stage.value === "cooked" ? t.serving : t.ideas;
        updateAction();
        status.textContent = "";
        answer.scrollIntoView?.({ block: "nearest" });
      } catch (error) {
        if (generation === turn) { track("analysis_failed"); status.textContent = [t.fileError, t.tooLarge, t.busy].includes(error.message) ? error.message : t.unavailable; }
      } finally {
        if (generation === turn) {
          controller = null;
          updatePhotoControls();
        }
      }
    };
    const cleanup = () => { invalidate(); releasePreview(); };
    cleanup.refresh = updateAction;
    return cleanup;
  }
  return { mount };
})();
