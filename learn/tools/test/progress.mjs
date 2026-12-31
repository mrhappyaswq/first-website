// Tests for the study logic (no browser needed).   node learn/tools/test/progress.mjs
import * as P from '../../js/progress.js';
import { isAccepted, sameAnswer, sameOutput, parseRecords, build, parseTests, parseWrong } from '../../js/format.js';
import { wrap, planTests, readTests } from '../../js/harness.js';
import { check, finish } from './common.mjs';
const shift = (key, n) => { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fresh = () => ({ questions: {}, lessons: {} });
const Q = (id, topic = 'A', type = 'output', level = 'easy', lang = 'python') => ({ id, topic, type, level, lang });

let s = fresh();
P.recordAnswer(s, 'a', true, '2027-01-01', shift);
check('a right first answer needs no review', s.questions.a.due === undefined && s.questions.a.right === 1);
P.recordAnswer(s, 'a', false, '2027-01-01', shift);
check('a missed question comes back tomorrow', s.questions.a.due === '2027-01-02');
check('it is not due today', P.dueIds(s, '2027-01-01').length === 0 && P.dueIds(s, '2027-01-02')[0] === 'a');
let day = '2027-01-02'; const gaps = [];
while (s.questions.a.due) { day = s.questions.a.due; P.recordAnswer(s, 'a', true, day, shift); if (s.questions.a.due) gaps.push((new Date(s.questions.a.due) - new Date(day)) / 864e5); }
check('gaps grow, then the question is learned', gaps.join() === '3,7,16,35', gaps.join());
P.recordAnswer(s, 'a', false, day, shift);
check('missing it again starts over', s.questions.a.box === 0 && s.questions.a.due === shift(day, 1));

s = fresh(); const list = [Q('1'), Q('2'), Q('3'), Q('4', 'B'), Q('5', 'B'), Q('6', 'B'), Q('7', 'C')];
for (const [id, ok] of [['1', 0], ['2', 0], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 0]]) P.recordAnswer(s, id, !!ok, '2027-01-01', shift);
check('weak topics need 3 questions and a low rate', P.weakTopics(s, list).map(w => w.topic).join() === 'A');

const many = Array.from({ length: 60 }, (_, i) => Q('q' + i, 'T' + (i % 6), ['output', 'mcq', 'bug', 'concept', 'code'][i % 5], ['easy', 'medium', 'hard'][i % 3]));
const data = { python: { questions: many, lessons: [{ id: 'l1', level: 'beginner' }] } };
s = fresh();
const set = P.dailySet(s, data, '2027-01-05');
check('the daily set has 10 different questions, no long coding problems', new Set(set).size === 10 && set.every(id => many.find(x => x.id === id).type !== 'code'));
check('beginners get easy questions first', set.filter(id => many.find(x => x.id === id).level === 'easy').length === 10, set.map(id => many.find(x => x.id === id).level).join());
check('the daily set is the same all day and changes tomorrow', P.dailySet(s, data, '2027-01-05').join() === set.join() && P.dailySet(s, data, '2027-01-06').join() !== set.join());
P.recordAnswer(s, 'q7', false, '2027-01-04', shift);
check('due questions lead the daily set', P.dailySet(s, data, '2027-01-05')[0] === 'q7');
const mock = P.mockSet(s, many, 30, []);
check('a 30 minute mock has 10 quick, 2 to explain and 1 to code', mock.length === 13 && mock.filter(id => many.find(x => x.id === id).type === 'code').length === 1);
check('filters combine', many.filter(P.matches({ langs: ['python'], topics: ['T1'], levels: ['medium'], types: [] })).every(x => x.topic === 'T1' && x.level === 'medium'));
const L = ['l1', 'l2', 'l3'].map(id => ({ id })); s.lessons.l1 = { done: 1 };
check('continue goes to the first open lesson after the recent one', P.nextLesson(s, L, 'l1').id === 'l2' && P.nextLesson(s, L, 'l3').id === 'l3');

const same = [['xs[-1]', ' xs[ -1 ] ', 'python'], ["print('a')", 'print("a")', 'python'], ['x+=1', 'x += 1;', 'java'], ['\u201chi\u201d', '"hi"', 'c'], ['a  b', 'a b', 'c'], ['v.push_back( 3 )', 'v.push_back(3)', 'cpp']];
for (const [a, b, l] of same) check(`same answer: ${a}`, sameAnswer(a, b, l));
const other = [['"a b"', '"ab"', 'python'], ['xs[1]', 'xs[-1]', 'python'], ['Print', 'print', 'python'], ["'a'", '"a"', 'c'], ['int x', 'intx', 'c']];
for (const [a, b, l] of other) check(`different answer: ${a} and ${b}`, !sameAnswer(a, b, l));
const half = { lang: 'rust', type: 'blank', code: 'fn half(n: i32) -> i32 {\n    ____\n}', accept: ['n / 2'], wrong: [] }, make = { lang: 'rust', type: 'recall', check: '@@\nprintln!("{x}");', accept: ['let x = 5;'], wrong: [] };
check('Rust: a semicolon on the last line of a block counts, a forgotten one after a statement does not', isAccepted(half, 'n/2') && !isAccepted(half, 'n / 2;') && isAccepted(make, 'let x = 5') && isAccepted(make, 'let x=5;'));
check('a listed wrong answer always wins', !isAccepted({ lang: 'c', type: 'recall', check: '@@', accept: ['a = 1'], wrong: [{ text: 'a = 1;', why: '' }] }, 'a = 1;'));
check('output ignores spaces at line ends and the last newline', sameOutput('a \nb\n', 'a\nb') && !sameOutput('a\n\nb', 'a\nb') && !sameOutput(' a', 'a'));
const rec = parseRecords('intro\n=== question x-1\ntype: mcq\n--- prompt\nline\n\\--- not a section\n--- choices\n(x) a\nb\n( ) c\n:: why\nmore\n');
const item = build(rec, 'python').questions[0];
check('records parse, including escaped lines and long choices', item.prompt === 'line\n--- not a section' && item.choices[0].text === 'a\nb' && item.choices[1].why === 'why\nmore');
const t = parseTests('@ io\n< a\n< b\n=> 1\n=>\n=> 2\n@ call\nprint(1)\n=> 1');
check('tests parse', t[0].input === 'a\nb\n' && t[0].expect === '1\n\n2' && t[1].code === 'print(1)');
check('wrong answers parse', parseWrong('a\n:: x\nb\nc\n:: y').length === 2);
const runs = planTests('c', 'int f(void) { return 1; }', t);
check('tests with input run alone, calls share a program', runs.length === 2 && runs[0].marked && runs[1].job.stdin === 'a\nb\n');
check('test output is read back, also when the program stops early', readTests(runs[0], '@@TEST 0@@\n1\n@@END 0@@\n')[0].got === '1' && readTests(runs[0], '')[0].missing);
check('wrap keeps whole programs', wrap('int main(void) {}', 'c') === 'int main(void) {}');
finish();
