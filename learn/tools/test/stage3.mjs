// Browser test: lessons, questions, review, mock interview, progress, backup, offline.   node learn/tools/test/stage3.mjs
import fs from 'node:fs';
import { phone, check, finish, setCode } from './common.mjs';

const p = await phone();
const { page, context } = p;
await page.clock.install({ time: new Date('2027-03-01T10:00:00') });
const go = async (hash, sel) => { await page.evaluate(h => { location.hash = '#/' + h; }, hash); await page.waitForSelector(sel); await page.waitForTimeout(80); };
const text = sel => page.innerText(sel);
const stored = path => page.evaluate(async q => { const { state } = await import('./js/store.js'); return q.split('.').reduce((o, k) => o?.[k], state); }, path);

// First visit
await page.goto(p.site.url); await page.waitForSelector('.lang-pick');
await page.click('.lang-pick:has(.badge.python)'); await page.click('.page > .btn-go'); await page.waitForSelector('.week');
check('today starts with the first lesson', (await text('.here')).includes('Your first program'));
check('no streak on day one', (await text('.page')).includes('No streak yet'));

// A lesson from start to end
await page.click('.here'); await page.waitForSelector('.lesson'); const lessonText = await text('.lesson');
check('lesson has all its parts', ['Example', 'Common mistakes', 'Quick quiz', 'Exercise'].every(x => lessonText.includes(x)));
check('every code snippet has Open in IDE', await page.evaluate(() => [...document.querySelectorAll('.lesson .board')].every(b => b.innerText.includes('Open in IDE'))));
await page.click('.lesson section >> nth=0 >> .board-btn:has-text("Run")'); await page.waitForSelector('.sheet .btn-go'); await page.click('.sheet .btn-go');
await page.waitForFunction(() => document.querySelector('.lesson .console-foot .result'), null, { timeout: 60_000 });
check('example runs inside the lesson', (await text('.lesson .console-text')).startsWith('Good morning!'));
const quiz = page.locator('.question.lesson');
await quiz.nth(0).locator('.choice', { hasText: 'One Two Three'.split(' ')[1] }).first().click();
await quiz.nth(0).locator('.action-bar .btn').click(); await quiz.nth(0).locator('.verdict').waitFor();
check('a wrong quiz answer explains that answer', (await quiz.nth(0).innerText()).includes('About your answer') && (await quiz.nth(0).innerText()).includes('Python skips it'));
await page.click('text=Start the exercise'); await page.waitForSelector('.solve');
check('exercise opens with its task', (await text('.solve-task')).includes('exactly these three lines'));
await page.click('text=Show a hint'); check('hints appear one at a time', (await text('.solve-task')).includes('Hint 1') && !(await text('.solve-task')).includes('Hint 2'));
await page.click('.btn-run'); await page.waitForSelector('.test-panel .result');
check('starter code fails the tests with a clear difference', (await text('.test-panel')).includes('0 of 1 tests passed') && (await text('.test-panel')).includes('Your result'));
await setCode(page, 'print("Hi, Python!"\n'); await page.click('.btn-run'); await page.waitForFunction(() => document.querySelector('.test-panel .result')?.innerText.includes('does not run'));
check('broken code shows the error and its line', (await text('.test-panel')).includes('SyntaxError') && (await text('.test-panel')).includes('Go to line 1'), await text('.test-panel'));
await setCode(page, 'print("Hi, Python!")\nprint("I am learning.")\nprint("Let\'s go!")\n'); await page.click('.btn-run');
await page.waitForFunction(() => document.querySelector('.test-panel .result')?.innerText.includes('All tests'));
check('right code passes', true);
await page.click('.test-panel >> text=Back to the lesson'); await page.waitForSelector('.lesson');
await page.click('text=Finish lesson'); await page.waitForSelector('text=Next: Variables');
check('finishing a lesson is saved', !!(await stored('lessons.py-b01.done')));
await go('learn/python', '.listing');
check('lesson list marks it done and moves the gold line on', (await text('.is-done')).includes('Your first program') && (await text('.is-here')).includes('Variables'));
await go('today', '.week'); check('the streak starts', (await text('.page')).includes('1-day streak'));

// Every kind of question
const ask = async (id, act) => { await go('learn/python', '.listing'); await go(`question/${id}`, '.question'); await act(); await page.waitForSelector('.verdict, .points'); return text('.question'); };
const choose = t => async () => { await page.locator('.choice', { hasText: t }).first().click(); await page.click('.action-bar .btn-go'); };
let q = await ask('py-slice-negative', choose('[30, 40]\n'.trim()));
q = await ask('py-mutable-default', choose("['c']"));
check('output question: wrong answer', q.includes('Not quite') && q.includes('what most people expect') && q.includes('created once'), q.slice(0, 400));
q = await ask('py-tuple-of-one', choose('No, pair is a number')); check('does it run: right answer', q.includes('Correct'), q.slice(0, 300));
q = await ask('py-bug-range', async () => { await page.click('.line.pick >> nth=1 >> button'); await page.click('.action-bar .btn-go'); }); check('find the bug: right line and fixed program', q.includes('Correct') && q.includes('Fixed program'));
q = await ask('py-blank-enumerate', async () => { await page.fill('.field', 'range'); await page.click('.action-bar .btn-go'); }); check('fill in the blank: a known wrong answer has its reason', q.includes('needs numbers, not a list'));
q = await ask('py-recall-last', async () => { await page.fill('.field', 'xs[ -1 ]'); await page.keyboard.press('Enter'); }); check('recall: spacing does not matter', q.includes('Correct'));
q = await ask('py-recall-last', async () => { await page.fill('.field', 'list(reversed(xs))[0]'); await page.click('.action-bar .btn-go'); }); check('recall: an unlisted right answer is proven by running it', q.includes('Correct') && q.includes('gives the same result'));
q = await ask('py-is-none', choose('if x is None')); check('multiple choice', q.includes('Correct') && q.includes('Why the other answers are wrong'));
q = await ask('py-list-vs-tuple', async () => { await page.click('.action-bar .btn-go'); }); await page.click('text=I had it'); check('explain it: model answer, points, weak answers', (await text('.question')).includes('Did you mention') && (await text('.question')).includes('Weak answers'));

// Open in IDE
await go('question/py-bug-range', '.question'); await page.click('.board-btn'); await page.waitForSelector('.ide .cm-content');
check('Open in IDE brings the code along', (await text('.cm-content')).includes('range(1, 5)'));

// Missed questions come back tomorrow
await go('practice', '.chips'); check('nothing is due today', (await text('.page')).includes('Nothing to review today'));
await page.clock.setSystemTime(new Date('2027-03-02T09:00:00'));
await go('today', '.week'); await go('practice', '.chips');
const due = (await text('.page')).match(/Review (\d+) missed/)?.[1];
check('missed questions are due the next day', Number(due) >= 2, await text('.page'));
await page.click('text=/Review \\d+ missed/'); await page.waitForSelector('.session .question');
check('review set opens', (await text('.session-head')).includes(`1 of ${due}`));

// Filters and a practice set
await go('practice', '.chips');
await page.click('.chip:text-is("Python")'); await page.click('.chip:text-is("Easy")'); await page.waitForTimeout(200);
const levels = await page.evaluate(() => [...document.querySelectorAll('.question-row .soft')].map(x => x.innerText.split(', ').at(-1)));
check('filters narrow the list', levels.length > 0 && levels.every(l => l === 'easy') && await page.evaluate(() => [...document.querySelectorAll('.question-row .badge')].every(b => b.classList.contains('python'))));
await page.click('text=Start 10 questions'); await page.waitForSelector('.session .question'); check('a practice set starts', (await text('.session-head')).includes('1 of'));
await go('practice', '.chips'); await page.click('.chip:text-is("Python")'); await page.click('.chip:text-is("Easy")');

// Daily set, answered to the end
await go('today', '.week'); await page.click('text=Start daily set'); await page.waitForSelector('.session .question');
for (let i = 0; i < 12 && !(await page.$('.score')); i++) {
  if (await page.$('.choice')) await page.click('.choice >> nth=0'); else if (await page.$('.field')) await page.fill('.field', 'x'); else if (await page.$('.line.pick')) await page.click('.line.pick button >> nth=0');
  await page.click('.action-bar .btn-go'); if (await page.$('.points')) await page.click('text=I had it');
  await page.waitForSelector('.action-bar .btn-go:text-matches("Next question|See the result")', { timeout: 20_000 });
  const before = await text('.session-head'); await page.click('.action-bar .btn-go');
  await page.waitForFunction(b => document.querySelector('.score') || document.querySelector('.session-head')?.innerText !== b, before);
}
check('the daily set ends with a score', /\d+ of \d+ right/.test(await text('.score')));
await page.click('text=Done'); await page.waitForSelector('.week');
check('the daily set is done for today, streak grows', (await text('.page')).includes('Done for today') && (await text('.page')).includes('2-day streak'), await text('.page'));

// Mock interview: answer, finish, report. Then one that runs out of time.
await go('mock', '.chips'); await page.click('.chip:text-is("15 minutes")'); await page.click('text=Start the clock'); await page.waitForSelector('.mock-strip');
check('mock shows a running clock', /^1[45]:\d\d$/.test(await text('.mock-time')));
if (await page.$('.choice')) { await page.click('.choice >> nth=0'); await page.click('text=Save answer'); await page.waitForSelector('.mock-strip .answered'); check('mock gives no feedback yet', !(await page.$('.verdict'))); }
await page.click('.session-head >> text=Finish'); await page.click('.sheet .btn-go'); await page.waitForSelector('.score');
check('mock ends with a report', /\d+ of \d+ right/.test(await text('.score')) && await page.locator('.report-item').count() > 3);
await page.click('.report-item >> nth=0 >> summary'); await page.waitForSelector('.report-item .question');
check('the report explains each question', (await text('.report-item')).includes('Why') || (await text('.report-item')).includes('A good answer') || (await text('.report-item')).includes('Open'), await text('.report-item'));
await go('mock', '.chips'); await page.click('.chip:text-is("15 minutes")'); await page.click('text=Start the clock'); await page.waitForSelector('.mock-strip');
await page.clock.fastForward(16 * 60_000); await page.waitForSelector('.score', { timeout: 10_000 });
check('the interview ends by itself when time is up', (await text('.page')).includes('Interview report'));

// Backup and restore
await go('settings', '.rows'); await page.evaluate(() => { navigator.canShare = undefined; });
const [backup] = await Promise.all([page.waitForEvent('download'), page.click('text=Export backup')]);
const file = JSON.parse(fs.readFileSync(await backup.path(), 'utf8'));
check('backup holds progress', file.app === 'learn-app' && !!file.state.lessons['py-b01'].done && Object.keys(file.state.questions).length > 5 && file.state.mocks.length === 2);
await page.click('text=Erase progress'); await page.click('.sheet .btn-danger'); await page.waitForTimeout(100);
check('progress can be erased', Object.keys(await stored('questions')).length === 0);
const restore = async (name, body) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Import backup')]); await c.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) }); };
await restore('x.json', '{"hello": 1}'); await page.waitForSelector('.toast:has-text("backup")'); check('a wrong file is refused', (await text('.toast')).includes('not a backup'));
await restore('b.json', JSON.stringify(file)); await page.click('text=Combine with what is here'); await page.waitForTimeout(300);
check('backup brings everything back', !!(await stored('lessons.py-b01.done')) && Object.keys(await stored('questions')).length === Object.keys(file.state.questions).length);

// Offline: every lesson and question of all five languages
await page.waitForFunction(() => navigator.serviceWorker.controller);
await context.setOffline(true); p.site.server.closeAllConnections(); await new Promise(ok => p.site.server.close(ok));
await page.reload(); await page.waitForSelector('.rows'); await go('today', '.week');
const all = await page.evaluate(async () => { const { load, allLangs } = await import('./js/content.js'); const out = {}; for (const l of allLangs) { const d = await load(l); out[l] = [d.lessons.length, d.questions.length]; } return out; });
check('all lessons and questions load offline', Object.values(all).every(([l, n]) => l > 0 && n > 0), JSON.stringify(all));
const rust = await page.evaluate(async () => (await (await import('./js/content.js')).load('rust')).lessons[0]?.id);
if (rust) {
  await go(`lesson/${rust}`, '.lesson'); await page.click('.lesson section >> nth=0 >> .board-btn:has-text("Run")'); await page.waitForSelector('.lesson .console-foot .result');
  check('a Rust example offline explains itself and shows the saved output', (await text('.lesson .console-foot')).includes('You are offline') && (await text('.lesson .console-foot')).includes('Saved output'));
}
const odd = p.errors.filter(e => !/Failed to load resource|ERR_|net::/.test(e));
check('no unexpected page errors', odd.length === 0, odd.join('\n'));
await p.browser.close(); finish();
