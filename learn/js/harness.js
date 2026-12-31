// Builds runnable programs from content: turns a fragment into a whole program, and adds tests to your code.
// The app and tools/verify.mjs share this file, so the checks on a computer and on the phone are the same.
const noComments = (code, lang) => (lang === 'python' ? code.replace(/#.*/g, '') : code.replace(/\/\*[^]*?\*\/|\/\/.*/g, ''));

const CPP_HEADERS = {
  iostream: /\b(cout|cin|cerr|endl)\b/, string: /\bstd::(string|to_string|stoi|stod|getline)\b/, vector: /\bvector\b/, map: /\bstd::(multi)?map\b/, set: /\bstd::(multi)?set\b/,
  unordered_map: /\bunordered_map\b/, unordered_set: /\bunordered_set\b/, array: /\bstd::array\b/, algorithm: /\bstd::(sort|find|find_if|count|count_if|max|min|max_element|min_element|reverse|copy|transform|all_of|any_of|none_of|remove|remove_if|unique|lower_bound|upper_bound|binary_search|swap|fill|for_each|stable_sort|clamp|partition|next_permutation|equal|nth_element|partial_sort|rotate|generate|replace|minmax)\b/,
  numeric: /\bstd::(accumulate|iota|gcd|lcm|partial_sum|reduce|inner_product)\b/, memory: /\b(unique_ptr|shared_ptr|weak_ptr|make_unique|make_shared)\b/, utility: /\bstd::(pair|move|forward|swap|exchange|make_pair)\b/,
  functional: /\bstd::(function|greater|less|hash|plus|ref|invoke|bind)\b/, optional: /\b(optional|nullopt)\b/, variant: /\bstd::(variant|visit|get_if|monostate)\b/, stdexcept: /\b(runtime_error|out_of_range|invalid_argument|logic_error|length_error|domain_error|overflow_error)\b/,
  sstream: /\b[io]?stringstream\b/, iomanip: /\bstd::(setprecision|setw|setfill|fixed|hex)\b/, stack: /\bstd::stack\b/, queue: /\b(std::queue|priority_queue)\b/, deque: /\bstd::deque\b/, list: /\bstd::list\b/, tuple: /\bstd::(tuple|tie|make_tuple|get<)/,
  string_view: /\bstring_view\b/, span: /\bstd::span\b/, cstdint: /\b(u?int(8|16|32|64)_t)\b/, limits: /\bnumeric_limits\b/, climits: /\b(INT|LONG|UINT|CHAR)_(MAX|MIN)\b/, cmath: /\bstd::(sqrt|pow|abs|floor|ceil|round)\b/, cstdio: /\bprintf\b/, concepts: /\b(integral|floating_point|same_as|convertible_to|concept)\b/, type_traits: /\bstd::(is_|enable_if|remove_|decay)/,
  format: /\bstd::format\b/, chrono: /\bchrono\b/, bitset: /\bbitset\b/, iterator: /\bstd::(back_inserter|distance|advance|next|prev)\b/, exception: /\bstd::exception\b/, typeinfo: /\btypeid\b/, compare: /<=>/, cassert: /\bassert\(/, cstring: /\b(strlen|strcmp|memcpy)\b/, cstdlib: /\b(malloc|free|rand|exit)\(/, cstddef: /\bsize_t\b/, ranges: /\bstd::(ranges|views)\b/, initializer_list: /\binitializer_list\b/,
};
const C_HEADERS = {
  'stdio.h': /\b(printf|scanf|puts|fgets|putchar|getchar|fprintf|snprintf|sprintf|sscanf|FILE|EOF|fopen|perror)\b/, 'stdlib.h': /\b(malloc|calloc|realloc|free|atoi|abs|exit|qsort|rand|srand|strtol|bsearch|EXIT_SUCCESS|EXIT_FAILURE|NULL)\b/, 'string.h': /\b(str(len|cpy|ncpy|cmp|ncmp|cat|ncat|chr|str|tok|cspn|dup)|mem(cpy|set|cmp|move))\b/,
  'stdbool.h': /\b(bool|true|false)\b/, 'stdint.h': /\b(u?int(8|16|32|64)_t|u?intptr_t)\b/, 'inttypes.h': /\bPRI[diuxX]\d+\b/, 'limits.h': /\b(INT|LONG|LLONG|UINT|ULONG|CHAR|SHRT)_(MAX|MIN|BIT)\b/, 'ctype.h': /\b(is(digit|alpha|space|upper|lower|alnum|punct)|to(upper|lower))\b/, 'math.h': /\b(sqrt|pow|fabs|floor|ceil|round)\(/, 'stddef.h': /\b(size_t|offsetof|ptrdiff_t)\b/, 'assert.h': /\bassert\(/, 'errno.h': /\berrno\b/,
};
const includes = (table, code, open, close) => Object.entries(table).filter(([h, re]) => re.test(code) && !code.includes(open + h + close)).map(([h]) => `#include ${open}${h}${close}\n`).join('');
const indent = (code, by) => code.replace(/^(?=.)/gm, by);

// Is this a program that can run on its own?
export function isProgram(code, lang) {
  const c = noComments(code, lang);
  if (lang === 'python') return true;
  if (lang === 'java') return /\bvoid\s+main\s*\(/.test(c);
  if (lang === 'rust') return /\bfn\s+main\s*\(/.test(c);
  return /\bmain\s*\(/.test(c);
}

// Lessons show short fragments. "Open in IDE" and the checker need whole programs.
export function wrap(code, lang) {
  if (isProgram(code, lang)) return code;
  const lines = code.split('\n');
  const isTop = { java: l => /^import\s/.test(l), rust: l => /^use\s/.test(l), c: l => /^#include/.test(l), cpp: l => /^(#include|using namespace)/.test(l) }[lang];
  const top = lines.filter(isTop), rest = lines.filter(l => !isTop(l)).join('\n').replace(/^\n+/, '');
  const first = noComments(rest, lang).split('\n').find(l => l.trim()) ?? '';
  const head = top.length ? top.join('\n') + '\n\n' : '';
  if (lang === 'java') {
    const members = /^(@|public|private|protected|static|final class|abstract|sealed|non-sealed|class|interface|enum|record)\b/.test(first) || /^@/.test(first);
    const auto = [/\b(List|ArrayList|Map|HashMap|TreeMap|LinkedHashMap|Set|HashSet|TreeSet|Arrays|Collections|Deque|ArrayDeque|Queue|LinkedList|PriorityQueue|Scanner|Optional|Iterator|Comparator|Objects|Random|Stack|StringJoiner)\b/, /\b(Function|BiFunction|Predicate|Supplier|Consumer|UnaryOperator|BinaryOperator)\b/, /\b(Collectors|IntStream|Stream)\b/, /\b(ExecutorService|Executors|CompletableFuture|ConcurrentHashMap|TimeUnit|CountDownLatch|Future|Callable)\b/];
    const names = ['java.util.*', 'java.util.function.*', 'java.util.stream.*', 'java.util.concurrent.*'];
    const imports = names.filter((n, i) => auto[i].test(rest) && !top.some(t => t.includes(n))).map(n => `import ${n};\n`).join('');
    const main = body => `  public static void main(String[] args)${/\bThread\.sleep|\.join\(\)|\.get\(\)|throw new Exception\b/.test(rest) ? ' throws Exception' : ''} {${body}}\n`;
    return `${imports}${head}${imports && !head ? '\n' : ''}public class Main {\n${members ? indent(rest, '  ') + '\n\n' + main('\n  ') : main('\n' + indent(rest, '    ') + '\n  ')}}\n`;
  }
  if (lang === 'rust') {
    const items = /^(#\[|pub |fn |struct |enum |trait |impl|mod |const |static |type |macro_rules|unsafe (fn|impl)|async fn)/.test(first);
    return items ? `${head}${rest}\n\nfn main() {}\n` : `${head}fn main() {\n${indent(rest, '    ')}\n}\n`;
  }
  const auto = lang === 'c' ? includes(C_HEADERS, rest, '<', '>') : includes(CPP_HEADERS, rest, '<', '>');
  const file = /^(struct|class|typedef|enum|union|static|extern|template|namespace|using \w+ =|#define|#if|concept|constexpr \w+ \w+\(|inline)\b/.test(first) || /^#(define|if|pragma)/.test(first)
    || /^[A-Za-z_][\w:<>,\s*&]*[\s*&]\**\w+\s*\([^;]*\)\s*(const|noexcept|\s)*\{/.test(noComments(rest, lang).trim().split('{')[0] + '{') && !/^(if|for|while|switch|else|do|return)\b/.test(first);
  const inc = top.length ? auto.split('\n').filter(l => l && !top.includes(l)).join('\n') + (auto ? '\n' : '') : auto;
  const main = lang === 'c' ? 'int main(void) {' : 'int main() {';
  return `${inc}${head}${inc && !head ? '\n' : ''}${file ? `${rest}\n\n${main} }\n` : `${main}\n${indent(rest, '  ')}\n}\n`}`;
}

// ---- Tests. Each one runs a few lines that print something, between two marker lines.
const S = i => `@@TEST ${i}@@`, E = i => `@@END ${i}@@`, X = '@@ERROR@@';
const q = JSON.stringify;

// show(...) prints C++ containers in the tests: [1, 2, 3], {a: 1}, (1, 2), true, none
const SHOW = `#include <iostream>
#include <map>
#include <optional>
#include <set>
#include <sstream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <vector>
namespace tests {
template <class T> std::string show(const T& x);
inline std::string put(bool b) { return b ? "true" : "false"; }
inline std::string put(const std::string& s) { return s; }
inline std::string put(const char* s) { return s; }
inline std::string put(char c) { return std::string(1, c); }
template <class T> std::string put(const std::optional<T>& o) { return o ? show(*o) : "none"; }
template <class A, class B> std::string put(const std::pair<A, B>& p) { return "(" + show(p.first) + ", " + show(p.second) + ")"; }
template <class T> concept Map = requires { typename T::mapped_type; };
template <class T> concept List = requires(const T& t) { t.begin(); t.end(); };
template <class T> std::string put(const T& x) {
  if constexpr (List<T>) {
    std::string out;
    for (const auto& e : x) {
      if (!out.empty()) out += ", ";
      if constexpr (Map<T>) out += show(e.first) + ": " + show(e.second); else out += show(e);
    }
    return (Map<T> ? "{" : "[") + out + (Map<T> ? "}" : "]");
  } else { std::ostringstream s; s << x; return s.str(); }
}
template <class T> std::string show(const T& x) { return put(x); }
}
using tests::show;
`;

// Returns a job for the runner. Tests with program input, or without code, run the program as it is: see planTests.
function program(lang, code, tests) {
  if (lang === 'python') return { code: `import sys, io, linecache, traceback
_code = ${pyString(code)}
_tests = [${tests.map(t => pyString(t.code)).join(', ')}]
linecache.cache["main.py"] = (len(_code), None, _code.splitlines(True), "main.py")
_space = {"__name__": "__main__"}
_real = sys.stdout
def _report(e):
    tb = e.__traceback__
    while tb and tb.tb_frame.f_code.co_filename not in ("main.py", "test"):
        tb = tb.tb_next
    return "".join(traceback.format_exception(type(e), e, tb))
sys.stdout = io.StringIO()
try:
    exec(compile(_code, "main.py", "exec"), _space)
except BaseException as e:
    sys.stdout = _real
    print(_report(e), file=sys.stderr)
    sys.exit(9)
for _i, _t in enumerate(_tests):
    sys.stdout = io.StringIO()
    _bad = ""
    try:
        exec(compile(_t, "test", "exec"), _space)
    except BaseException as e:
        _bad = _report(e)
    _text = sys.stdout.getvalue()
    _real.write("@@TEST %d@@\\n%s\\n%s@@END %d@@\\n" % (_i, _text, "@@ERROR@@" + _bad + "\\n" if _bad else "", _i))
` };
  if (lang === 'java') {
    const name = noComments(code, lang).match(/\bpublic\s+(?:(?:final|abstract|sealed)\s+)*(?:class|interface|enum|record)\s+(\w+)/)?.[1] ?? 'Main';
    const body = tests.map((t, i) => `    run(${i}, () -> {\n${indent(t.code, '      ')}\n    });`).join('\n');
    const Tests = `import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\nimport java.util.concurrent.*;\n\npublic class Tests {
  interface Step { void go() throws Throwable; }
  static String at(Throwable e) {
    for (StackTraceElement s : e.getStackTrace()) if ("${name}.java".equals(s.getFileName())) return " (line " + s.getLineNumber() + ")";
    return "";
  }
  static void run(int i, Step s) {
    System.out.println("@@TEST " + i + "@@");
    try { s.go(); } catch (Throwable e) { System.out.println("\\n${X}" + e + at(e)); }
    System.out.println("\\n@@END " + i + "@@");
  }
  public static void main(String[] args) {\n${body}\n  }\n}\n`;
    return { code, sources: { [name + '.java']: code, 'Tests.java': Tests }, main: 'Tests' };
  }
  if (lang === 'rust') {
    const renamed = code.replace(/\bfn(\s+)main(\s*)\(/, 'fn$1user_main$2(');
    const body = tests.map((t, i) => `    run(${i}, || {\n${indent(t.code, '        ')}\n    });`).join('\n');
    return { code: `#![allow(unused)] ${renamed}\n\nfn run(i: usize, test: impl FnOnce()) {
    println!("@@TEST {i}@@");
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(test));
    if let Err(e) = r {
        let why = e.downcast_ref::<String>().map(|s| s.as_str()).or(e.downcast_ref::<&str>().copied()).unwrap_or("panicked");
        println!("\\n${X}panicked: {why}");
    }
    println!("\\n@@END {i}@@");
}\n\nfn main() {\n    std::panic::set_hook(Box::new(|_| {}));\n${body}\n}\n` };
  }
  const file = lang === 'c' ? 'main.c' : 'main.cpp';
  if (lang === 'c') {
    const body = tests.map((t, i) => `static void test_${i}(void) {\n${indent(t.code, '  ')}\n}`).join('\n');
    const calls = tests.map((_, i) => `  puts("${S(i)}"); test_${i}(); puts("\\n${E(i)}"); fflush(stdout);`).join('\n');
    const heads = ['stdio.h', 'stdlib.h', 'string.h', 'stdbool.h', 'limits.h', 'stdint.h'].map(h => `#include <${h}>\n`).join('');
    return { name: file, code: `#define main user_main\n#line 1 "${file}"\n${code}\n#undef main\n#line 1 "tests.c"\n${heads}${body}\nint main(void) {\n${calls}\n  return 0;\n}\n` };
  }
  const calls = tests.map((t, i) => `  tests_run(${i}, [&] {\n${indent(t.code, '    ')}\n  });`).join('\n');
  return { name: file, code: `#define main user_main\n#line 1 "${file}"\n${code}\n#undef main\n#line 1 "tests.cpp"\n${SHOW}#include <exception>
template <class F> void tests_run(int i, F f) {
  std::cout << "@@TEST " << i << "@@\\n";
  try { f(); } catch (const std::exception& e) { std::cout << "\\n${X}threw an exception: " << e.what() << "\\n"; } catch (...) { std::cout << "\\n${X}threw something that is not a std::exception\\n"; }
  std::cout << "\\n@@END " << i << "@@" << std::endl;
}\nint main() {\n${calls}\n}\n` };
}
const pyString = s => q(s).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

// Splits tests into runs. Tests that only call your code share one run; tests with program input need one run each.
export function planTests(lang, code, tests) {
  const runs = [], calls = tests.map((t, i) => ({ ...t, i })).filter(t => t.code);
  if (calls.length) runs.push({ job: { lang, ...program(lang, code, calls) }, tests: calls, marked: true });
  tests.forEach((t, i) => { if (!t.code) runs.push({ job: { lang, code, stdin: t.input }, tests: [{ ...t, i }], marked: false }); });
  return runs;
}

// Reads the marker lines back. Returns { i, got, error, missing } per test.
export function readTests(run, stdout) {
  if (!run.marked) return [{ i: run.tests[0].i, got: stdout }];
  return run.tests.map((t, n) => {
    const from = stdout.indexOf(S(n) + '\n');
    if (from < 0) return { i: t.i, got: '', missing: true };
    const start = from + S(n).length + 1, end = stdout.indexOf('\n' + E(n), start);
    let got = stdout.slice(start, end < 0 ? undefined : end), error = '';
    const x = got.indexOf(X);
    if (x >= 0) { error = got.slice(x + X.length).trim(); got = got.slice(0, x); }
    return { i: t.i, got, error, cut: end < 0 };
  });
}
