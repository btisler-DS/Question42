import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const { Q42_ORIGIN:origin, Q42_BROWSER_MODULE, Q42_CHROME, Q42_AXE, Q42_REPORT_DIR:out, Q42_COMMIT, Q42_SOURCE_SHA256 } = process.env;
assert.match(origin ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(Q42_COMMIT ?? '', /^[a-f0-9]{40}$/);
assert.match(Q42_SOURCE_SHA256 ?? '', /^[a-f0-9]{64}$/);
const gateway = '/api/observatory/';
const get = (path, options) => fetch(origin + path, options);
const json = async path => {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  return response.json();
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const { chromium } = await import(pathToFileURL(Q42_BROWSER_MODULE));
const browser = await chromium.launch({ executablePath:Q42_CHROME });
const checks = [];
await mkdir(out,{recursive:true});
try {
  const initial = await json(gateway + 'actual/manifest');
  assert.equal(initial.release,'actual-v1-0');
  assert.deepEqual(await json(gateway + 'actual/export'),{questions:[],responses:[]});
  assert.equal((await json('/api/questions')).questions.length,0);
  assert.equal((await get('/api/questions?id=isolated-example')).status,404);
  checks.push('Historical test pair is retained by the database fixture and excluded from the live collection and initial release.');

  const page = await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  const question = '  How does Café e\u0301 ask about shared resources?\nQualification context.  ';
  const answer = '  Start with a shared notebook.\nThen check it.  ';
  const response = '  I would keep a dated log.\nSecond line.  ';
  const author = '  Isolated reviewer  ';
  await page.goto(origin);
  const checkNotice = async locator => {
    const notice = await page.locator(locator).innerText();
    for (const phrase of ['open-science research project','publicly available and downloadable','name, nickname or anonymously',
      'cannot be edited or removed','download and retain copies']) assert.ok(notice.includes(phrase),phrase);
  };
  await checkNotice('#question-notice');
  await page.locator('#question').fill(question);
  await page.locator('#answer').fill(answer);
  await page.locator('#author').fill(author);
  await page.locator('#category').selectOption('Personally');
  const posted = async (path,name) => {
    const [result] = await Promise.all([page.waitForResponse(r => new URL(r.url()).pathname === path && r.request().method() === 'POST'),
      page.getByRole('button',{name,exact:true}).click()]);
    assert.equal(result.status(),201,await result.text());
    return result.json();
  };
  const { question:q } = await posted('/api/questions','Record my question');
  await page.locator('#reply-body').waitFor();
  await checkNotice('#response-notice');
  await page.locator('#reply-author').fill('');
  await page.locator('#reply-body').fill(response);
  const { response:r } = await posted('/api/responses','Record response');
  await page.getByText('Response recorded.').waitFor();
  const day = q.createdAt.slice(0,10);
  const filters = '?' + new URLSearchParams({category:'Personally',search:'shared resources',from:day,through:day});
  const latest = await get(gateway + 'actual/manifest' + filters,{redirect:'manual'});
  assert.equal(latest.status,307);
  assert.equal(new URL(latest.headers.get('location'),origin).pathname,gateway + 'actual-v1-2/manifest');
  assert.equal(new URL(latest.headers.get('location'),origin).search,filters);
  const base = gateway + 'actual-v1-2/';
  const manifest = await json(base + 'manifest' + filters);
  const exportResponse = await get(base + 'export' + filters);
  assert.equal(exportResponse.status,200);
  const bytes = Buffer.from(await exportResponse.arrayBuffer());
  assert.equal(digest(bytes),manifest.selectionSha256);
  assert.equal(digest(bytes),manifest.sha256);
  const raw = JSON.parse(bytes);
  assert.deepEqual(raw,{ questions:[{questionId:q.id,originalQuestion:question,proposedSolution:answer,
    displayName:author,category:'Personally',submittedAt:q.createdAt}],responses:[{responseId:r.id,
    sourceQuestionId:q.id,responseText:response,displayName:'Anonymous',submittedAt:r.createdAt}] });
  assert.deepEqual(Object.keys(raw.questions[0]),manifest.questionFields);
  assert.deepEqual(Object.keys(raw.responses[0]),manifest.responseFields);
  const schema = await json('/observatory-reference/observation-schema.json');
  assert.equal(schema.additionalProperties,false);
  assert.deepEqual(schema.required,['questions','responses']);
  assert.deepEqual(schema.$defs.question.required,manifest.questionFields);
  assert.deepEqual(schema.$defs.response.required,manifest.responseFields);
  assert.equal(schema.$defs.question.additionalProperties,false);
  assert.equal(schema.$defs.response.additionalProperties,false);
  const isoTime = new RegExp(schema.$defs.time.pattern);
  assert.match(q.createdAt,isoTime);
  assert.match(r.createdAt,isoTime);
  assert.doesNotMatch(q.createdAt.replace('.',':'),isoTime);
  assert.deepEqual((await json(base + 'questions' + filters)).items,raw.questions);
  assert.deepEqual((await json(base + 'responses' + filters + '&questionId=' + q.id)).items,raw.responses);
  assert.deepEqual(await json(base + 'export?category=Art'),{questions:[],responses:[]});
  assert.equal((await get(base + 'export',{method:'POST'})).status,405);
  checks.push('Both participant forms record exact text, chosen display names, timestamps, IDs and the response association. Pinned filtered API and raw export agree and match the eleven-field schema.');

  for (const width of [1440,390,320]) {
    await page.setViewportSize({width,height:1000});
    await page.goto(origin + '/research-observatory?dataset=actual-v1-2');
    await page.getByText('Participant observations',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Explore this dataset'}).click();
    await page.getByRole('button',{name:/How does Café/}).click();
    await page.getByText(/I would keep a dated log/).waitFor();
    await page.addScriptTag({path:Q42_AXE});
    const violations = await page.evaluate(async () => (await axe.run()).violations.map(({id,nodes}) => ({id,targets:nodes.map(node => node.target)})));
    assert.deepEqual(violations,[],`Participant Conversation ${width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if(width!==320) await page.screenshot({path:join(out,`participant-conversation-${width}.png`),fullPage:true});
  }
  const [download] = await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download selected observations'}).click()]);
  assert.equal(download.suggestedFilename(),'actual-v1-2-observations.json');
  const chunks = [];
  for await(const item of await download.createReadStream()) chunks.push(item);
  assert.deepEqual(Buffer.concat(chunks),bytes);
  const independent = await browser.newPage();
  await independent.goto(origin + '/research-observatory/data-access');
  assert.equal(await independent.getByRole('link',{name:'Current participant manifest'}).getAttribute('href'),gateway+'actual/manifest');
  assert.equal((await json(gateway + 'reference-100-v1/manifest')).counts.questions,100);
  const extra = await get('/api/questions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    question:'Independent qualification addition',requestId:randomUUID(),category:'Art',answer:'',author:''})});
  assert.equal(extra.status,201);
  assert.equal((await json(gateway + 'actual/manifest')).release,'actual-v1-3');
  assert.equal(digest(Buffer.from(await (await get(base + 'export')).arrayBuffer())),manifest.sha256);
  checks.push('Independent browsers can inspect exact originals and download matching bytes. The 1440, 390 and 320 pixel Conversation views pass automated accessibility and layout checks.');
  checks.push('A subsequent contribution advances the alias and leaves pinned bytes unchanged. The synthetic release remains separate.');
  await writeFile(join(out,'participant-pipeline.json'),JSON.stringify({commit:Q42_COMMIT,sourceArchiveSha256:Q42_SOURCE_SHA256,
    checkedAt:new Date().toISOString(),browser:browser.version(),checks,isolatedRelease:{id:manifest.release,sha256:manifest.sha256}},null,2));
  console.log(`Passed ${checks.length} groups of participant pipeline checks.`);
} finally {
  await browser.close();
}
