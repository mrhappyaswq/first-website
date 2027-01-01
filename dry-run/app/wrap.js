// Turns a code fragment from a lesson or question into a whole program, adding the
// imports it needs. Also knows which C++ header each standard name comes from.
const C_HEADERS = [
  ["stdio.h", /\b(printf|scanf|puts|putchar|getchar|fgets|fputs|fputc|fgetc|sprintf|snprintf|sscanf|FILE|fopen|fclose|perror|stdin|stdout|stderr|fprintf|fscanf|fread|fwrite|fseek|ftell|rewind|fflush|EOF|getline)\b/],
  ["stdlib.h", /\b(malloc|calloc|realloc|free|aligned_alloc|exit|atoi|atof|strtol|strtod|strtoul|qsort|bsearch|rand|srand|abs|labs|div|EXIT_SUCCESS|EXIT_FAILURE|atexit|abort|getenv|RAND_MAX)\b/],
  ["string.h", /\b(str(len|cpy|ncpy|cat|ncat|cmp|ncmp|chr|rchr|str|tok|dup|spn|cspn|error)|mem(cpy|set|cmp|move|chr))\b/],
  ["stdbool.h", /\b(bool|true|false)\b/], ["stdint.h", /\b(u?int(8|16|32|64|max|ptr)_t|u?int_(fast|least)\d+_t|U?INT(8|16|32|64)_(MAX|MIN)|SIZE_MAX)\b/],
  ["limits.h", /\b((INT|UINT|CHAR|SCHAR|UCHAR|SHRT|USHRT|LONG|ULONG|LLONG|ULLONG)_(MAX|MIN)|CHAR_BIT)\b/], ["float.h", /\b(FLT|DBL)_(EPSILON|MAX|MIN|DIG)\b/],
  ["ctype.h", /\b(is(alpha|digit|alnum|space|upper|lower|punct|print|xdigit)|to(upper|lower))\b/], ["math.h", /\b(sqrt|pow|floor|ceil|fabs|round|trunc|fmod|sin|cos|tan|atan2?|exp|log(2|10)?|hypot|isnan|isinf|NAN|INFINITY|M_PI)\b/],
  ["assert.h", /\b(assert|static_assert)\b/], ["time.h", /\b(time_t|time\s*\(|clock|clock_t|CLOCKS_PER_SEC|difftime|strftime|localtime|struct tm)\b/], ["errno.h", /\berrno\b|\bE(NOENT|INVAL|RANGE)\b/],
  ["stddef.h", /\b(ptrdiff_t|offsetof|max_align_t)\b/], ["stdarg.h", /\bva_(list|start|arg|end)\b/], ["setjmp.h", /\b(setjmp|longjmp|jmp_buf)\b/], ["signal.h", /\bsignal\s*\(|\bSIG[A-Z]+\b/], ["inttypes.h", /\bPRI[duxX]\d+\b/], ["stdatomic.h", /\batomic_\w+\b|\b_Atomic\b/],
];
const CPP_NAMES = {
  iostream: "cout cin cerr clog endl", iomanip: "setw setprecision setfill put_time quoted", print: "print println", format: "format format_to vformat make_format_args formatter", string: "string to_string stoi stol stoll stod getline wstring u8string", string_view: "string_view",
  vector: "vector", array: "array to_array", map: "map multimap", set: "set multiset", unordered_map: "unordered_map unordered_multimap", unordered_set: "unordered_set unordered_multiset", deque: "deque", list: "list", forward_list: "forward_list", stack: "stack", queue: "queue priority_queue", span: "span", bitset: "bitset", tuple: "tuple make_tuple tie apply get<", optional: "optional nullopt", variant: "variant visit holds_alternative monostate get_if", any: "any any_cast", expected: "expected unexpected",
  memory: "unique_ptr shared_ptr weak_ptr make_unique make_shared enable_shared_from_this allocator addressof construct_at destroy_at", utility: "pair make_pair move swap forward exchange declval index_sequence make_index_sequence integer_sequence as_const unreachable to_underlying cmp_less", functional: "function bind hash greater less plus minus multiplies ref cref invoke move_only_function not_fn equal_to placeholders", initializer_list: "initializer_list",
  algorithm: "sort stable_sort partial_sort nth_element reverse find find_if find_if_not count count_if max min max_element min_element minmax clamp copy copy_if copy_n fill fill_n transform remove remove_if replace replace_if unique lower_bound upper_bound equal_range binary_search all_of any_of none_of for_each for_each_n shuffle rotate partition stable_partition merge set_union set_intersection set_difference next_permutation prev_permutation generate equal mismatch is_sorted make_heap push_heap pop_heap sort_heap search lexicographical_compare adjacent_find find_end find_first_of search_n is_heap is_sorted_until is_partitioned is_permutation partition_point copy_backward move_backward reverse_copy rotate_copy unique_copy replace_copy remove_copy inplace_merge partial_sort_copy set_symmetric_difference shift_left shift_right minmax_element generate_n", numeric: "accumulate iota reduce inner_product partial_sum gcd lcm midpoint transform_reduce adjacent_difference exclusive_scan inclusive_scan", ranges: "ranges views", iterator: "back_inserter front_inserter inserter distance advance next prev ostream_iterator istream_iterator make_move_iterator input_iterator forward_iterator random_access_iterator contiguous_iterator iterator_traits forward_iterator_tag",
  stdexcept: "runtime_error logic_error out_of_range invalid_argument overflow_error domain_error length_error", exception: "exception terminate set_terminate current_exception rethrow_exception exception_ptr uncaught_exceptions make_exception_ptr", new: "bad_alloc nothrow launder align_val_t hardware_destructive_interference_size", typeinfo: "type_info bad_cast", typeindex: "type_index", source_location: "source_location",
  type_traits: "is_same is_same_v is_integral is_integral_v is_floating_point_v is_arithmetic_v is_pointer_v is_reference_v is_lvalue_reference_v is_rvalue_reference_v is_const_v is_convertible_v is_base_of_v is_class_v is_trivially_copyable_v is_nothrow_move_constructible_v is_move_constructible_v is_copy_constructible_v is_invocable_v is_void_v is_constant_evaluated enable_if_t enable_if conditional_t decay_t remove_reference_t remove_cvref_t remove_const_t add_const_t void_t true_type false_type integral_constant invoke_result_t common_type_t underlying_type_t type_identity_t", concepts: "integral floating_point signed_integral unsigned_integral same_as convertible_to derived_from constructible_from copyable movable regular semiregular invocable predicate totally_ordered equality_comparable default_initializable", compare: "strong_ordering weak_ordering partial_ordering", numbers: "numbers", limits: "numeric_limits", ratio: "ratio milli", chrono: "chrono", random: "mt19937 mt19937_64 random_device uniform_int_distribution uniform_real_distribution normal_distribution bernoulli_distribution", complex: "complex", bit: "popcount bit_cast has_single_bit countl_zero countr_zero endian bit_ceil bit_width rotl",
  sstream: "stringstream istringstream ostringstream", fstream: "ifstream ofstream fstream", filesystem: "filesystem", charconv: "from_chars to_chars", coroutine: "coroutine_handle suspend_always suspend_never", generator: "generator", thread: "thread jthread this_thread", mutex: "mutex lock_guard unique_lock scoped_lock call_once once_flag recursive_mutex", atomic: "atomic memory_order_relaxed memory_order_acquire memory_order_release atomic_flag", condition_variable: "condition_variable", future: "async future promise packaged_task launch", regex: "regex regex_match regex_search smatch regex_replace", cstddef: "size_t nullptr_t byte ptrdiff_t max_align_t", cstdint: "int32_t int64_t uint8_t uint16_t uint32_t uint64_t int8_t int16_t uintptr_t", cmath: "sqrt pow floor ceil abs fabs round fmod sin cos hypot isnan log log2 trunc", cstring: "strlen strcpy strcmp memcpy memset strncpy memcmp", cstdio: "printf puts snprintf putchar scanf fflush", cstdlib: "malloc free exit abort atoi rand srand getenv system atexit", cctype: "isdigit isalpha isalnum isspace isupper islower toupper tolower ispunct", ctime: "time time_t", cassert: "",
};
const CPP_FROM = new Map(Object.entries(CPP_NAMES).flatMap(([h, l]) => l.split(" ").filter(Boolean).map(n => [n.replace("<", ""), h])));
// std::ranges::sort and its kind live with the older functions of the same name; what's left is in <ranges>
const RANGES_TOO = new Set("move contains contains_subrange starts_with ends_with fold_left fold_left_first fold_right fold_right_last find_last find_last_if find_last_if_not sample includes".split(" "));
const rangesFrom = n => n === "swap" ? "concepts" : RANGES_TOO.has(n) ? "algorithm" : ["algorithm", "numeric", "memory", "functional", "iterator"].find(h => h === CPP_FROM.get(n)) ?? "ranges";
/** whether the code has a function or variable of its own with this name */
const own = (s, n) => [...s.matchAll(new RegExp(`(\\w+|[>\\]])[\\s&*]*[\\s&*]${n}\\b`, "g"))].some(m => !/^(return|else|case|throw|new|delete|co_return|co_yield|co_await|and|or|not|do)$/.test(m[1]));
// headers that are guaranteed, or universally relied on, to bring in others
const CPP_ALSO = { iostream: ["string", "string_view", "initializer_list", "cstddef"], print: ["format", "string"], format: ["string", "string_view"], string: ["string_view", "initializer_list", "cstddef"], sstream: ["string", "iostream"], fstream: ["string", "iostream"], map: ["utility", "initializer_list", "compare"], unordered_map: ["utility", "initializer_list"], set: ["initializer_list", "compare"], vector: ["initializer_list", "cstddef"], array: ["cstddef", "initializer_list"], optional: ["compare"], tuple: ["utility"], algorithm: ["utility", "initializer_list"], functional: ["utility"], memory: ["utility", "cstddef"], ranges: ["iterator", "initializer_list"], stdexcept: ["exception", "string"], mutex: ["chrono"], thread: ["chrono"], chrono: ["ratio"], variant: ["utility"], concepts: ["type_traits"], queue: ["vector", "deque", "functional"], stack: ["deque"], span: ["array", "cstddef"], regex: ["string"], filesystem: ["string", "fstream"], compare: [], utility: ["initializer_list", "compare"] };
export const blankOut = s => s.replace(/R"(\w*)\([\s\S]*?\)\1"|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
export function cppHeaders(code) {
  let s = blankOut(code); const need = new Map();
  const using = /\busing namespace std\b/.test(s), ranged = (_, n) => { const h = rangesFrom(n); if (!need.has(h)) need.set(h, `ranges::${n}`); return " "; };
  s = s.replace(/\bstd::ranges::(\w+)/g, ranged); if (using) s = s.replace(/(?<![\w:.>])ranges::(\w+)/g, ranged);
  for (const m of s.matchAll(/\bstd::(\w+)/g)) { const h = CPP_FROM.get(m[1]); if (h && !need.has(h)) need.set(h, m[1]); }
  if (using) for (const m of s.matchAll(/(?<![\w:.>])([a-z_]\w*)\b/g)) { const h = CPP_FROM.get(m[1]); if (h && !need.has(h) && !/^(find|count|copy|move|swap|next|prev|min|max|get|data|size|begin|end|search|equal|remove|replace|unique|merge|fill|ref|less|greater|plus|array|list|set|map|function|print|format|any|numbers|hash|time|log|round|string_view|exchange|generate|apply|tie|partition|rotate|reverse|transform|distance|advance|visit|launch|byte|span|bit)$/.test(m[1]) && !own(s, m[1])) need.set(h, m[1]); }
  if (/(?<![\w:.])assert\s*\(/.test(s)) need.set("cassert", "assert");
  if (/(?<![\w:.])(printf|puts|putchar|snprintf)\s*\(/.test(s)) need.set("cstdio", "printf");
  if (/(?<![\w:.])(malloc|free|exit|abort)\s*\(/.test(s)) need.set("cstdlib", "malloc");
  if (/(?<![\w:.])(strlen|strcpy|strcmp|memcpy|memset)\s*\(/.test(s)) need.set("cstring", "strlen");
  if (/(?<![\w:])(u?int(8|16|32|64)_t)\b/.test(s)) need.set("cstdint", "int32_t");
  if (/<=>/.test(s)) need.set("compare", "<=>");
  if (/\btypeid\b/.test(s)) need.set("typeinfo", "typeid");
  return need;
}
/** names used without their #include: [{name, header, line}] */
export function missingIncludes(files) {
  const have = new Set(), all = Object.entries(files).filter(([f]) => /\.(cpp|cc|cxx|h|hpp)$/.test(f));
  const add = h => { if (have.has(h)) return; have.add(h); for (const x of CPP_ALSO[h] ?? []) add(x); };
  for (const [, t] of all) for (const m of t.matchAll(/^\s*#\s*include\s*<([\w./+]+)>/gm)) add(m[1].replace(/^(stdio|stdlib|string|math|ctype|time|assert|stdint|stddef|limits)\.h$/, (_, n) => "c" + n));
  if (have.has("bits/stdc++.h")) return [];
  const out = [];
  for (const [file, t] of all) {
    const s = blankOut(t);
    for (const [h, name] of cppHeaders(t)) if (!have.has(h)) { add(h); const at = s.search(new RegExp(name === "<=>" ? name : `\\b${name}\\b`)); out.push({ name: /^(assert|typeid|<=>|printf|malloc|strlen|int32_t)$/.test(name) ? name : "std::" + name, header: h, file, line: s.slice(0, Math.max(0, at)).split("\n").length }); }
  }
  return out;
}

const JAVA_FROM = { "java.util": "List ArrayList LinkedList Map HashMap TreeMap LinkedHashMap Set HashSet TreeSet LinkedHashSet Queue Deque ArrayDeque PriorityQueue Collections Arrays Iterator ListIterator Scanner Optional OptionalInt OptionalDouble Random Objects StringJoiner BitSet EnumMap EnumSet Comparator Stack Collection NoSuchElementException ConcurrentModificationException InputMismatchException UUID Locale IntSummaryStatistics SequencedCollection NavigableMap SortedMap WeakHashMap IdentityHashMap EmptyStackException Date", "java.util.function": "Function BiFunction Supplier Consumer BiConsumer Predicate BiPredicate UnaryOperator BinaryOperator IntFunction IntPredicate IntUnaryOperator IntBinaryOperator ToIntFunction IntSupplier BooleanSupplier ToDoubleFunction", "java.util.stream": "Stream IntStream LongStream DoubleStream Collectors Collector", "java.util.concurrent": "ExecutorService Executors Future Callable TimeUnit CompletableFuture ConcurrentHashMap CountDownLatch CyclicBarrier Semaphore CopyOnWriteArrayList BlockingQueue LinkedBlockingQueue ArrayBlockingQueue ExecutionException TimeoutException ForkJoinPool RecursiveTask CompletionException ConcurrentLinkedQueue ThreadLocalRandom", "java.util.concurrent.atomic": "AtomicInteger AtomicLong AtomicBoolean AtomicReference LongAdder", "java.util.concurrent.locks": "Lock ReentrantLock ReadWriteLock ReentrantReadWriteLock Condition", "java.io": "IOException UncheckedIOException BufferedReader InputStreamReader StringReader Reader Closeable Serializable File FileReader FileWriter FileNotFoundException PrintStream InputStream ByteArrayInputStream ByteArrayOutputStream", "java.math": "BigDecimal BigInteger RoundingMode", "java.time": "LocalDate LocalDateTime LocalTime Duration Instant Period DayOfWeek", "java.util.regex": "Pattern Matcher", "java.lang.reflect": "Method Field Modifier InvocationTargetException Constructor", "java.nio.file": "Files Path Paths", "java.nio.charset": "StandardCharsets", "java.lang.annotation": "Retention RetentionPolicy Target ElementType" };
const JAVA_PKG = new Map(Object.entries(JAVA_FROM).flatMap(([p, l]) => l.split(" ").map(n => [n, p])));
function javaImports(code) {
  const s = blankOut(code), used = new Set(), own = new Set([...s.matchAll(/\b(?:class|record|enum|interface)\s+(\w+)/g)].map(m => m[1]));
  for (const m of s.matchAll(/(?<![\w.])[A-Z]\w*/g)) if (JAVA_PKG.has(m[0]) && !own.has(m[0]) && !new RegExp(`import [\\w.]+\\.${m[0]};`).test(s)) used.add(JAVA_PKG.get(m[0]) + "." + m[0]);
  const by = {}; for (const f of used) { const i = f.lastIndexOf("."); (by[f.slice(0, i)] ??= []).push(f); }
  return Object.entries(by).sort().map(([p, l]) => l.length > 2 ? `import ${p}.*;` : l.sort().map(f => `import ${f};`).join("\n")).join("\n");
}
const RUST_FROM = { "std::collections": "HashMap HashSet BTreeMap BTreeSet VecDeque BinaryHeap", "std::rc": "Rc Weak", "std::cell": "RefCell Cell OnceCell", "std::sync": "Arc Mutex RwLock mpsc OnceLock Barrier Condvar", "std::fmt": "Display Debug Formatter", "std::ops": "Add Mul Sub Deref DerefMut Index IndexMut Neg AddAssign Range ControlFlow", "std::borrow": "Cow Borrow", "std::cmp": "Ordering Reverse", "std::error": "Error", "std::str": "FromStr", "std::pin": "Pin", "std::marker": "PhantomData", "std::num": "ParseIntError NonZeroU32", "std::time": "Duration Instant", "std::any": "Any", "std::hash": "Hash Hasher" };
const RUST_MODS = { fmt: /\bfmt::/, thread: /\bthread::/, mem: /(?<!::)\bmem::/, env: /(?<!::)\benv::/, fs: /(?<!::)\bfs::/, io: /(?<!::)\bio::/, iter: /(?<!::)\biter::/, process: /(?<!::)\bprocess::/ };
function rustUses(code) {
  const s = blankOut(code), out = [];
  for (const [mod, l] of Object.entries(RUST_FROM)) {
    const u = l.split(" ").filter(n => new RegExp(`(?<![\\w:])${n}\\b(?!\\s*[({]\\s*\\)?\\s*(?:->|\\{)|\\s*\\{)`).test(s.replace(/#\[derive\([^)]*\)\]/g, "")) && !new RegExp(`\\b(struct|enum|trait|type)\\s+${n}\\b|\\buse [\\w:]*(::|\\{[^}]*)${n}\\b`).test(s));
    if (u.length) out.push(`use ${mod}::${u.length > 1 ? `{${u.join(", ")}}` : u[0]};`);
  }
  for (const [m, re] of Object.entries(RUST_MODS)) if (re.test(s) && !new RegExp(`use std::${m}\\b|use std::\\{[^}]*\\b${m}\\b`).test(s)) out.push(`use std::${m};`);
  return out.sort().join("\n");
}

const indent = (s, n = 4) => s.split("\n").map(l => l ? " ".repeat(n) + l : l).join("\n");
const join = (...p) => p.filter(x => x && x.trim()).join("\n\n").replace(/\s+$/, "") + "\n";

/** splits "helpers --- body" fragments */
export function parts(code) { const m = /^---\n?/m.exec(code); return m ? [code.slice(0, m.index).replace(/\s+$/, ""), code.slice(m.index + m[0].length)] : ["", code]; }
/** how a fragment is shown on the page */
export const display = code => { const [a, b] = parts(code); return (a ? a + "\n\n" + b : b).replace(/\s+$/, ""); };

/** a complete program for a fragment; main = the fragment is the body of main */
export function program(lang, code, main) {
  code = code.replace(/\s+$/, "") + "\n";
  if (lang === "python") return display(code) + "\n";
  if (!main) return code;
  const [head, body] = parts(code), all = head + "\n" + body, b = body.replace(/\s+$/, "");
  if (lang === "c") {
    const s = blankOut(all), inc = C_HEADERS.filter(([h, re]) => re.test(s) && !all.includes(`<${h}>`)).map(([h]) => `#include <${h}>`).join("\n");
    return join(inc || (/\b(size_t|NULL)\b/.test(s) ? "#include <stddef.h>" : ""), head, `int main(void) {\n${indent(b)}\n}`);
  }
  if (lang === "cpp") {
    const own = [...all.matchAll(/^#include <([\w./+]+)>/gm)].map(m => m[1]), have = new Set(own); for (const h of own) for (const x of CPP_ALSO[h] ?? []) have.add(x);
    let need = [...cppHeaders(all).keys()].filter(h => !have.has(h)); need = need.filter(h => !need.some(o => o !== h && (CPP_ALSO[o] ?? []).includes(h) && !(CPP_ALSO[h] ?? []).includes(o))).sort();
    return join(need.map(h => `#include <${h}>`).join("\n"), head, `int main() {\n${indent(b)}\n}`);
  }
  if (lang === "java") {
    const plain = blankOut(body), sig = /\b(sleep|join|await|invokeAll|acquire|take|put\(|getMethod|getDeclared\w+|newInstance|call|readLine|FileReader|FileWriter)\b|\.get\(\)|\bthrow new (Exception|IOException)\b|\bFiles\./.test(plain) || (/\bthrows\b/.test(blankOut(head)) && !/\btry\b/.test(plain)) ? " throws Exception" : "";
    const imports = [...head.matchAll(/^import .*;$/gm)].map(m => m[0]).join("\n"), h = head.replace(/^import .*;\n?/gm, "").trim();
    return join(join(imports, javaImports(all)).trim(), `public class Main {\n${h ? indent(h) + "\n\n" : ""}    public static void main(String[] args)${sig} {\n${indent(b, 8)}\n    }\n}`);
  }
  if (lang === "rust") {
    const uses = [...all.matchAll(/^use .*;$/gm)].map(m => m[0]), strip = s => s.replace(/^use .*;\n?/gm, "");
    const auto = rustUses(all); return join([...uses, ...(auto ? [auto] : [])].join("\n"), strip(head), `fn main() {\n${indent(strip(b).replace(/^\n+/, ""))}\n}`);
  }
  return code;
}
