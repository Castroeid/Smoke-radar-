const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cutPhotoHandler } = require("../lib/cut-photo.js");
const fakeJpeg = Buffer.from([0xff, 0xd8, 0x01, 0xff, 0xd9]);
const suggestion = { presentation: "whole_cut", labelText: "אונטריב", evidence: "label", alternatives: [], nextPhoto: "", butchery: "", status: "suggested", cutName: "אונטריב", species: "beef", cutId: "chuck_roll", observation: "שם הנתח מופיע על האריזה.", ideas: ["קדירת אונטריב עם בצל"] };

async function run({ body = fakeJpeg, stage = "raw", trimming, lang = "he", type = "image/jpeg", value = suggestion, configured = true } = {}) {
  const calls = [];
  const client = { chat: { completions: { create: async request => {
    calls.push(request);
    return { choices: [{ message: { content: JSON.stringify(value) } }] };
  } } } };
  const req = { body, query: { stage, lang, ...(trimming === undefined ? {} : {trimming}) }, is: mime => type === mime };
  const res = { code: 200, set() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
  await cutPhotoHandler({ client, isConfigured: () => configured })(req, res);
  return { calls, res };
}

test("sends an image and the supplied preparation stage, and maps a supported cut", async () => {
  const { calls, res } = await run();
  assert.equal(calls.length, 1);
  const parts = calls[0].messages[1].content;
  assert.equal(parts[1].image_url.url, "data:image/jpeg;base64," + fakeJpeg.toString("base64"));
  assert.match(parts[0].text, /לפני בישול/);
  assert.equal(calls[0].store, false);
  assert.equal(res.data.status, "suggested");
  assert.equal(res.data.cutId, "chuck_roll");
  assert.equal(res.data.cutName, "אונטריב");
  assert.deepEqual(res.data.alternatives, []);
  assert.equal(res.data.butchery, "");
});

test("uncertain, unsupported species and unrelated images do not preselect a recipe", async () => {
  const cooked = await run({ stage: "cooked", value: { ...suggestion, status: "uncertain" } });
  assert.match(cooked.calls[0].messages[1].content[0].text, /כבר מבושל/);
  assert.equal(cooked.res.data.cutId, null);
  assert.equal(cooked.res.data.cutName, "");
  const other = await run({ value: { ...suggestion, species: "other" } });
  assert.equal(other.res.data.cutId, null);
  const unrelated = await run({ value: { ...suggestion, status: "not_meat" } });
  assert.deepEqual(unrelated.res.data.ideas, []);
});

test("invalid inputs and unavailable analysis never produce a guessed answer", async () => {
  for (const [args, expected] of [[{ body: Buffer.from("bad") }, 400], [{ type: "application/json" }, 400], [{ type: "image/png" }, 415],
    [{ stage: "anything" }, 400], [{ configured: false }, 503]]) {
    const { calls, res } = await run(args);
    assert.equal(calls.length, 0);
    assert.equal(res.code, expected);
  }
  assert.equal((await run({ value: { ...suggestion, ideas: [] } })).res.code, 503);
});

test("English model prose never replaces the requested Hebrew experience", async () => {
  const foreign = { ...suggestion, labelText: "Chuck roll", cutName: "Chuck roll", observation: "The label suggests chuck roll.", ideas: ["Try a sandwich."] };
  const raw = await run({ value: foreign });
  assert.equal(raw.res.data.cutName, "אונטריב");
  assert.equal(raw.res.data.cutId, "chuck_roll");
  assert(raw.res.data.ideas.every(idea => /[א-ת]/.test(idea)));
  const cooked = await run({ value: { ...foreign, status: "uncertain" }, stage: "cooked" });
  assert.equal(cooked.res.data.cutId, null);
  assert.match(cooked.res.data.ideas[0], /כריך/);
});

test("an unsupported whole-cut guess from a cooked or processed image is downgraded even if the model is confident", async () => {
  const cooked = await run({ stage: "cooked", value: { ...suggestion, labelText: "בשר בקר" } });
  assert.equal(cooked.res.data.status, "uncertain");
  assert.equal(cooked.res.data.cutId, null);
  assert.match(cooked.res.data.ideas[0], /כריך/);
  const unknown = await run({ stage: "unknown", value: { ...suggestion, labelText: "", presentation: "processed_or_cooked" } });
  assert.equal(unknown.res.data.status, "uncertain");
  const labelled = await run({ stage: "cooked", value: { ...suggestion, labelText: "נתח אונטריב" } });
  assert.equal(labelled.res.data.status, "suggested");
  assert.match(labelled.res.data.observation, /נתח אונטריב/);
});

const secondJpeg = Buffer.from([0xff, 0xd8, 0x02, 0xff, 0xd9]);
const thirdJpeg = Buffer.from([0xff, 0xd8, 0x03, 0xff, 0xd9]);
const fourthJpeg = Buffer.from([0xff, 0xd8, 0x04, 0xff, 0xd9]);
const asBody = (...images) => ({images: images.map(img => img.toString("base64"))});
const ambiguous = { ...suggestion, labelText: "", evidence: "weak", observation: "שומן חיצוני ותפרים בין שרירים אינם מספיקים לזיהוי.", alternatives: [{cutId:"rump", reason:"מבנה שרירים שיכול להתאים לשייטל."}], nextPhoto:"צלמו את קצות הנתח.", butchery:"פרקו את השרירים." };

test("single unlabelled chuck-roll guess is uncertain and retains shaitel as an alternative", async () => {
  const {res} = await run({ value: ambiguous });
  assert.equal(res.code, 200);
  assert.equal(res.data.status, "uncertain");
  assert.equal(res.data.cutId, null);
  assert(res.data.alternatives.some(x=>x.cutId==="rump"));
  assert(res.data.alternatives.some(x=>x.cutId==="chuck_roll"));
  assert.equal(res.data.butchery, "");
  assert.deepEqual(res.data.ideas, []);
});

test("four images are sent as separate views in one bounded model request", async () => {
  const {calls,res} = await run({ type:"application/json", body:asBody(fakeJpeg,secondJpeg,thirdJpeg,fourthJpeg), value:{...ambiguous, evidence:"anatomy", cutId:"rump",cutName:"שייטל",ideas:["רוסטביף"],butchery:"בדקו קווי הפרדה טבעיים מול הקצב."} });
  assert.equal(calls.length,1);
  assert.equal(calls[0].messages[1].content.filter(p=>p.type==="image_url").length,4);
  assert.equal(res.data.cutId,"rump");
  assert.equal(res.data.status,"suggested");
  assert.match(res.data.butchery,/הקצב/);
  assert(!res.data.alternatives.some(x=>x.cutId==="rump"));
});

test("weak multi-view evidence does not become a confident result", async () => {
  const {res} = await run({type:"application/json",body:asBody(fakeJpeg,secondJpeg),value:ambiguous});
  assert.equal(res.data.status,"uncertain");
  assert.equal(res.data.cutId,null);
  assert.equal(res.data.butchery,"");
});

test("reject malformed, duplicate, oversized and excessive photo sets before calling OpenAI", async () => {
  const fifth = Buffer.from([0xff,0xd8,0x05,0xff,0xd9]);
  const huge = Buffer.alloc(1024*1024+1);
  huge.writeUInt16BE(0xffd8,0); huge.writeUInt16BE(0xffd9,huge.length-2);
  for (const body of [{images:[]},{images:["not base64!"]},asBody(fakeJpeg,fakeJpeg),asBody(fakeJpeg,secondJpeg,thirdJpeg,fourthJpeg,fifth),asBody(huge)]) {
    const {calls,res} = await run({type:"application/json",body});
    assert.equal(calls.length,0);
    assert.equal(res.code,400);
  }
});

test("a cooked cut does not expose alternatives or cutting instructions", async () => {
  const {res}=await run({type:"application/json",body:asBody(fakeJpeg,secondJpeg),stage:"cooked",value:ambiguous});
  assert.equal(res.data.status,"uncertain");
  assert.deepEqual(res.data.alternatives,[]);
  assert.equal(res.data.butchery,"");
});

test("trimming stage is independent from cooking stage and sent in both languages", async () => {
  for (const [trimming, expected] of [["before", /לפני קיצוב/], ["during", /במהלך קיצוב/], ["after", /אחרי קיצוב/], ["mixed", /משלבי קיצוב שונים/], [undefined, /שלב הקיצוב לפי המשתמש: לא ידוע/]]) {
    const {calls,res} = await run({trimming});
    assert.equal(res.code, 200);
    assert.match(calls[0].messages[1].content[0].text, expected);
    assert.match(calls[0].messages[1].content[0].text, /לפני בישול/);
  }
  const english = await run({trimming:"after",lang:"en"});
  assert.match(english.calls[0].messages[1].content[0].text,/After trimming/);
  const cooked = await run({stage:"cooked",trimming:"before"});
  assert.match(cooked.calls[0].messages[1].content[0].text,/שלב הקיצוב לפי המשתמש: לא ידוע/);
});
test("invalid trimming values never reach the model", async () => {
  for (const trimming of ["unknown-cut", "", ["before","after"]]) {
    const {calls,res} = await run({trimming});
    assert.equal(res.code,400);
    assert.equal(calls.length,0);
  }
});
test("an alternative labelled flank must not carry a filet description", async () => {
  const value={...ambiguous,alternatives:[{cutId:"flank",reason:"נתח זה יכול להיות גם פילה, אך הוא רחב יותר מהפילה המוכר."},{cutId:"rump",reason:"מבנה השרירים עשוי להתאים לשייטל."}]};
  const {res}=await run({trimming:"before",value});
  assert(!res.data.alternatives.some(x=>x.cutId==="flank"));
  assert(res.data.alternatives.some(x=>x.cutId==="rump"));
  const correct=await run({value:{...ambiguous,alternatives:[{cutId:"flank",reason:"מבנה שטוח וסיבים ארוכים של פלנק."}]}});
  assert(correct.res.data.alternatives.some(x=>x.cutId==="flank"));
});
