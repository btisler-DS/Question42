import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const { Q42_BROWSER_MODULE, Q42_CHROME, Q42_AXE, Q42_REPORT_DIR, Q42_ORIGIN,
  Q42_RUN_ID, Q42_COMMIT, Q42_SOURCE_SHA256 } = process.env;
if (![Q42_BROWSER_MODULE, Q42_CHROME, Q42_AXE, Q42_REPORT_DIR].every(Boolean) || !/^http:\/\/127\.0\.0\.1:\d+$/.test(Q42_ORIGIN ?? '')) {
  throw new Error('Provide explicit local browser tools, output path and loopback origin.');
}
if (!/^[\w.-]+$/.test(Q42_RUN_ID ?? '') || !/^[0-9a-f]{40}$/.test(Q42_COMMIT ?? '') || !/^[0-9a-f]{64}$/.test(Q42_SOURCE_SHA256 ?? '')) {
  throw new Error('Provide the qualification run ID, candidate commit, and source archive SHA-256.');
}
const { chromium } = await import(pathToFileURL(Q42_BROWSER_MODULE));
await mkdir(Q42_REPORT_DIR, { recursive: true });
const browser = await chromium.launch({ executablePath: Q42_CHROME, headless: true });
const require = createRequire(import.meta.url);
const summary = { run: {
  id: Q42_RUN_ID, commit: Q42_COMMIT, sourceArchiveSha256: Q42_SOURCE_SHA256, mode: 'optimized build, isolated loopback',
  origin: Q42_ORIGIN, startedAt: new Date().toISOString(), node: process.version, next: require('next/package.json').version,
  browser: browser.version(), platform: process.platform, arch: process.arch,
}, checks: [], performance: [] };
const origin = Q42_ORIGIN;
const headers = { 'Content-Type':'application/json' };
const reach = pathname => fetch(origin + pathname);
const digest = value => createHash('sha256').update(value).digest('hex');
const result = async pathname => {
  const response = await reach(pathname);
  assert.equal(response.status, 200, pathname);
  return response.json();
};
async function send(route, value) {
  const response = await fetch(origin + route, { method:'POST', headers, body:JSON.stringify(value) });
  return { status:response.status, body:await response.json() };
}
async function axe(page, label) {
  await page.addScriptTag({ path:Q42_AXE });
  const violations = await page.evaluate(async () => (await axe.run()).violations.map(({id,nodes}) => ({id,targets:nodes.map(node=>node.target)})));
  assert.deepEqual(violations, [], label);
  summary.checks.push(label + ' automated accessibility scan');
}
const timing = async (action, repetitions=3) => {
  const values = [];
  for (let index=0;index<repetitions;index++) {
    const began = performance.now();
    await action();
    values.push(performance.now()-began);
  }
  return values.sort((a,b)=>a-b).map(value=>Number(value.toFixed(1)));
};
try {
  const before = (await result('/api/questions?id=isolated-example')).question;
  const content = '  What is preserved through an independent submission?\nContext: Café e\u0301.  ';
  const q = { question:content, answer:'  Try the second route.  ',author:'  Example writer  ',category:'',requestId:randomUUID() };
  const first = await send('/api/questions',q), retry = await send('/api/questions',q);
  const second = await send('/api/questions',{ ...q, requestId:randomUUID(), category:'Personally' });
  for (const response of [first,retry,second]) assert.equal(response.status,201,JSON.stringify(response.body));
  const a = first.body.question, b = second.body.question;
  assert.equal(a.id,retry.body.question.id);
  assert.notEqual(a.id,b.id);
  assert.equal(a.question,content);
  assert.equal(a.answer,q.answer);
  assert.equal(a.author,q.author);
  assert.equal(a.category,'');
  assert.equal(b.category,'Personally');
  const exchangeKeys = ['id','question','answer','author','category','createdAt','responseCount'];
  assert.deepEqual(Object.keys(a),exchangeKeys);
  assert.deepEqual(Object.keys(before),exchangeKeys);
  assert.ok((await result('/api/questions')).questions.every(row=>Object.keys(row).join()===exchangeKeys.join()));
  assert.equal((await send('/api/questions',{ ...q,requestId:randomUUID(),relatedTo:a.id })).status,400);
  const response = { questionId:a.id, body:'  Who should ask another question?\nI would ask the librarian.  ', author:'', requestId:randomUUID() };
  const added = await send('/api/responses',response);
  assert.equal(added.status,201,JSON.stringify(added.body));
  assert.equal(added.body.response.body,response.body);
  assert.equal(added.body.response.author,'Anonymous');
  assert.equal(added.body.response.questionId,a.id);
  assert.deepEqual(Object.keys(added.body.response),['id','questionId','author','body','createdAt']);
  assert.deepEqual(Object.keys((await result('/api/responses?questionId=isolated-example')).responses[0]),
    ['id','questionId','author','body','createdAt']);
  assert.equal((await send('/api/responses',{ ...response,requestId:randomUUID(),questionId:'missing' })).status,404);
  assert.equal((await send('/api/responses',{ ...response,requestId:randomUUID(),relativeConnection:'invalid' })).status,400);
  assert.equal((await result('/api/responses?questionId='+a.id)).responses[0].id,added.body.response.id);
  assert.equal((await result('/api/responses?questionId='+b.id)).responses.length,0);
  assert.deepEqual((await result('/api/questions?id=isolated-example')).question,before);
  assert.equal((await reach('/api/observatory/public/export')).status,404);
  assert.equal((await fetch(origin+'/api/observatory/reference-100-v1/export',{method:'POST'})).status,405);
  assert.equal((await fetch(origin+'/api/questions',{method:'PATCH'})).status,405);
  assert.equal((await fetch(origin+'/api/responses',{method:'DELETE'})).status,405);
  assert.equal((await reach('/api/observatory/reference-100-v1/overview?from=2024-02-31')).status,400);
  for (const [path, target] of [
    ['/research-explorer?dataset=synthetic-100&guide=convergence','/research-observatory'],
    ['/research-explorer/methodology','/research-observatory/library'],
  ]) {
    const redirect = await fetch(origin+path,{redirect:'manual'});
    assert.equal(redirect.status,308);
    assert.equal(redirect.headers.get('location'),target);
  }
  for (const method of ['GET','POST']) {
    const retired = await fetch(origin+'/api/research-explorer',{method});
    assert.equal(retired.status,410);
    assert.deepEqual(Object.keys(await retired.json()),['error','observatory','referenceManifest']);
  }
  assert.equal((await reach('/research-explorer-guide/complete-field.png')).status,404);
  summary.checks.push('Legacy URLs lead to the current Observatory and library, retired snapshot stops at 410, and old illustration files are outside public routes');
  summary.checks.push('HTTP writes, separate identical submissions, retry, exact content, legacy row preservation, association, and access boundary');

  for (const size of [100,1000,10000]) {
    const base = `/api/observatory/reference-${size}-v1`;
    const qkeys = ['questionId','originalQuestion','proposedSolution','displayName','category','submittedAt'];
    const rkeys = ['responseId','sourceQuestionId','responseText','displayName','submittedAt'];
    const full = await (await reach(base+'/export')).text();
    const manifest = await result(base+'/manifest');
    const raw = JSON.parse(full);
    assert.equal(digest(full),manifest.sha256);
    assert.equal(raw.questions.length,size);
    assert.deepEqual(Object.keys(raw),['questions','responses']);
    assert.ok(raw.questions.every(row=>Object.keys(row).join()===qkeys.join()));
    assert.ok(raw.responses.every(row=>Object.keys(row).join()===rkeys.join()));
    assert.ok(raw.questions.every(row=>row.questionId!==a.id && row.questionId!==b.id && row.questionId!=='isolated-example'));
    const cohort = '?category=Unrecorded&from=2024-01-08';
    const selection = await result(base+'/manifest'+cohort);
    const selectedRaw = await (await reach(base+'/export'+cohort)).text();
    assert.equal(digest(selectedRaw),selection.selectionSha256);
    const selected = JSON.parse(selectedRaw);
    for (const kind of ['questions','responses']) {
      const paged = [];
      for (let offset=0; offset!==null;) {
        const page = await result(base+'/'+kind+cohort+'&limit=500&offset='+offset);
        paged.push(...page.items);
        offset = page.nextOffset;
      }
      assert.deepEqual(paged,selected[kind]);
    }
    const relations = await result(base+'/relations');
    assert.equal(relations.nodes.length,size);
    assert.equal(relations.recordedAssociations,raw.responses.length);
    const metrics = { questions:size,responses:raw.responses.length, fullExportBytes:Buffer.byteLength(full),
      selectedQuestions:selected.questions.length, selectedResponses:selected.responses.length,
      filterMs:await timing(()=>result(base+'/overview'+cohort)),
      api500Ms:await timing(()=>result(base+'/questions?limit=500')),
      mapDataMs:await timing(()=>result(base+'/relations')),
      exportMs:await timing(async()=>assert.equal((await (await reach(base+'/export')).arrayBuffer()).byteLength,Buffer.byteLength(full))),
    };
    const scale = await browser.newPage({ viewport:{width:1440,height:960} });
    await scale.goto(origin+`/research-observatory?dataset=reference-${size}-v1`);
    await scale.getByRole('button',{name:'Explore this dataset'}).click();
    const started = performance.now();
    await scale.getByRole('button',{name:'Relational',exact:true}).click();
    await scale.getByText(new RegExp(`^${size.toLocaleString('en-US')} displayed question marks`)).waitFor();
    const canvas = scale.getByRole('img',{name:'Question Field'});
    await canvas.waitFor();
    await scale.waitForFunction(()=>document.querySelector('canvas')?.width > 300);
    metrics.browserRelationalMs = Number((performance.now()-started).toFixed(1));
    await scale.getByRole('combobox',{name:'Coordinate system'}).selectOption('measurement');
    await scale.getByText(/The horizontal axis measures UTC/).waitFor();
    if(size===10000) await scale.screenshot({path:join(Q42_REPORT_DIR,'relational-10000.png')});
    await scale.close();
    summary.performance.push(metrics);
    console.log('Verified scale',size,JSON.stringify(metrics));
  }

  for(const width of [1440,390,320]) {
    const page = await browser.newPage({viewport:{width,height:930},acceptDownloads:true,reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin);
    const nav = page.getByRole('navigation',{name:'Main navigation'});
    const labels = ['Question42 Exchange','The 2002 project','Research Observatory'];
    assert.deepEqual(await nav.getByRole('link').allTextContents(),labels);
    assert.equal(await page.getByLabel('Category (optional)').inputValue(),'');
    assert.equal(await page.getByText('Researchers may download and retain copies of the public dataset.').count(),1);
    assert.equal(await page.getByText('Research attributes & relationships').count(),0);
    assert.equal(await page.getByRole('button',{name:'Question field view'}).count(),0);
    assert.deepEqual(await page.locator('#begin-inquiry :is(input,textarea,select)').evaluateAll(nodes=>nodes.map(node=>node.id)),
      ['question','answer','author','category']);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await axe(page,`Exchange ${width}px`);
    if(width!==320) await page.locator('#begin-inquiry').screenshot({path:join(Q42_REPORT_DIR,`question-form-${width}.png`)});

    const source = page.getByRole('button',{name:before.question,exact:true});
    await source.focus(); await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox',{name:'Your response'}).waitFor();
    assert.equal(await dialog.getByText('Researchers may download and retain copies of the public dataset.').count(),1);
    assert.equal(await dialog.getByText('Relative connection (optional)').count(),0);
    assert.equal(await dialog.getByText('Historical research attributes').count(),0);
    assert.equal(await dialog.getByText(/Archived qualifier|Archived response connection/).count(),0);
    assert.deepEqual(await dialog.locator('form :is(input,textarea,select)').evaluateAll(nodes=>nodes.map(node=>node.id)),
      ['reply-author','reply-body']);
    assert(await dialog.evaluate(element=>element.contains(document.activeElement)));
    await page.keyboard.press('Tab');
    assert(await dialog.evaluate(element=>element.contains(document.activeElement)));
    await axe(page,`Response dialog ${width}px`);
    if(width!==320) await dialog.locator('form').screenshot({path:join(Q42_REPORT_DIR,`response-form-${width}.png`)});
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await source.evaluate(element=>element===document.activeElement),true);

    await nav.getByRole('link',{name:'The 2002 project'}).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/2002-project');
    assert.deepEqual(await nav.getByRole('link').allTextContents(),labels);
    await nav.getByRole('link',{name:'Research Observatory'}).focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/research-observatory');
    assert.deepEqual(await nav.getByRole('link').allTextContents(),labels);
    await page.getByText('Original questions',{exact:true}).waitFor();
    await axe(page,`Catalogue ${width}px`);
    if(width!==320) await page.screenshot({path:join(Q42_REPORT_DIR,`catalogue-${width}.png`)});
    await page.getByRole('button',{name:'Explore this dataset'}).focus();
    await page.keyboard.press('Enter');
    await page.getByLabel('Question submitted from').fill('2024-01-08');
    await page.getByLabel('Question submitted through').fill('2024-02-09');
    await page.getByRole('button',{name:'Apply cohort a',exact:true}).click();
    await page.getByText('71 questions and 238 responses in Cohort A.').waitFor();
    const question = page.getByRole('button',{name:'Where could we show drawings by people who have never exhibited?'}).first();
    await question.waitFor();
    if (width===1440) await page.screenshot({path:join(Q42_REPORT_DIR,'corpus-1440.png')});
    await question.focus(); await page.keyboard.press('Enter');
    await page.getByText('How will artists get their work back?').waitFor();
    if (width===1440) await page.screenshot({path:join(Q42_REPORT_DIR,'conversation-1440.png')});
    await page.getByRole('button',{name:'Temporal',exact:true}).click();
    await page.getByRole('table',{name:'Questions and responses by activity date'}).waitFor();
    if (width===1440) await page.screenshot({path:join(Q42_REPORT_DIR,'temporal-1440.png')});
    await page.getByRole('button',{name:'Comparative',exact:true}).click();
    await page.getByText('Reference study within Cohort A').waitFor();
    await page.getByRole('table',{name:/Follow-up cutoff/}).waitFor();
    await page.getByLabel('Follow-up window').selectOption('1');
    await page.getByRole('row',{name:/With proposed solution.*52/}).waitFor();
    await axe(page,`Comparative ${width}px`);
    const link = page.getByRole('link',{name:'Download selected observations'});
    const [download] = await Promise.all([page.waitForEvent('download'),link.click()]);
    const parts = [];
    for await (const part of await download.createReadStream()) parts.push(part);
    const literal = Buffer.concat(parts);
    const displayedManifest = await result(await page.getByRole('link',{name:'Selection manifest'}).getAttribute('href'));
    assert.equal(digest(literal),displayedManifest.selectionSha256);
    assert.deepEqual(displayedManifest.selectionCounts,{questions:71,responses:238});
    if(width!==320) await page.screenshot({path:join(Q42_REPORT_DIR,`comparison-${width}.png`)});
    await page.getByRole('button',{name:'Relational',exact:true}).click();
    await page.getByText(/Ordinary layout coordinates/).waitFor();
    await page.getByRole('checkbox',{name:'Show derived category connections'}).check();
    await page.getByText('Derived overlay results').waitFor();
    await page.getByRole('combobox',{name:'Coordinate system'}).selectOption('measurement');
    await page.getByText(/The horizontal axis measures UTC/).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Verified browser width',width);
  }
  const library = await browser.newPage({viewport:{width:1440,height:980}});
  await library.goto(origin+'/research-observatory/library');
  await library.getByRole('heading',{name:'Discovery journal'}).waitFor();
  await axe(library,'Open Research Library');
  await library.screenshot({path:join(Q42_REPORT_DIR,'open-research-library.png')});
  const notebook = await result('/observatory-reference/response-follow-up.ipynb');
  assert.doesNotMatch(JSON.stringify(notebook),/127\.0\.0\.1|localhost|\b884[0-9]\b/i);
  for (const width of [1440,390]) {
    await library.setViewportSize({width,height:930});
    await library.goto(origin+'/research-observatory/data-access');
    await library.getByRole('heading',{name:'Read-only API'}).waitFor();
    assert.equal(await library.getByRole('link',{name:'Machine-readable schema'}).getAttribute('href'),'/observatory-reference/observation-schema.json');
    await axe(library,`Research data access ${width}px`);
    await library.screenshot({path:join(Q42_REPORT_DIR,`data-access-${width}.png`)});
    await library.goto(origin+'/participation');
    await library.getByRole('heading',{name:'Participation and data use'}).waitFor();
    await library.getByText('Researchers may download and retain copies of the public dataset.').waitFor();
    await axe(library,`Participation and data use ${width}px`);
    await library.screenshot({path:join(Q42_REPORT_DIR,`participation-${width}.png`)});
  }
  summary.checks.push('Public notebook has no development address and the access and participation documentation are reachable');
  summary.checks.push('Catalogue, all five views, navigation, keyboard modal behavior, and browser export fingerprint at all three widths');
  summary.run.finishedAt = new Date().toISOString();
  await writeFile(join(Q42_REPORT_DIR,'browser-and-performance.json'),JSON.stringify(summary,null,2)+'\n');
} finally {
  await browser.close();
}
