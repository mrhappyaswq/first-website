// Builds test programs for coding challenges: a starter, and a runner that calls the
// learner's function with each test and prints the result as JSON after a marker.
import { program } from "./wrap.js";
import { LANGS } from "./engines/runner.js";
export const MARK = "\u0002";
const camel = s => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const base = t => t.replace(/\?$/, "");
export const fname = (c, lang) => lang === "java" ? camel(c.sig.name) : c.sig.name;
const pname = (n, lang) => lang === "java" ? camel(n) : n;

const T = {
  python: { int: "int", long: "int", double: "float", bool: "bool", string: "str", "int[]": "list[int]", "string[]": "list[str]", "int[][]": "list[list[int]]", "string[][]": "list[list[str]]", list: "ListNode | None", tree: "TreeNode | None" },
  java: { int: "int", long: "long", double: "double", bool: "boolean", string: "String", "int[]": "int[]", "string[]": "String[]", "int[][]": "int[][]", "string[][]": "String[][]", list: "ListNode", tree: "TreeNode" },
  cpp: { int: "int", long: "long long", double: "double", bool: "bool", string: "std::string", "int[]": "std::vector<int>", "string[]": "std::vector<std::string>", "int[][]": "std::vector<std::vector<int>>", "string[][]": "std::vector<std::vector<std::string>>", list: "ListNode*", tree: "TreeNode*" },
  rust: { int: "i32", long: "i64", double: "f64", bool: "bool", string: "String", "int[]": "Vec<i32>", "string[]": "Vec<String>", "int[][]": "Vec<Vec<i32>>", "string[][]": "Vec<Vec<String>>", list: "Option<Box<ListNode>>", tree: "Option<Box<TreeNode>>" },
  c: { int: "int", long: "long long", double: "double", bool: "bool", string: "char *", "int[]": "int *", list: "struct ListNode *", tree: "struct TreeNode *" },
};
const C_PARAM = { "int[]": n => `const int *${n}, int ${n}_len`, "string[]": n => `const char **${n}, int ${n}_len`, "int[][]": n => `int **${n}, int ${n}_rows, int ${n}_cols`, string: n => `const char *${n}` };
/** languages a challenge can be done in */
export const langsFor = c => Object.keys(T).filter(l => T[l][c.sig.ret] && c.sig.params.every(p => T[l][p.type] || (l === "c" && C_PARAM[p.type])));

function signature(c, lang) {
  const { params, ret } = c.sig, f = fname(c, lang), t = T[lang];
  if (lang === "python") return `def ${f}(${params.map(p => `${p.name}: ${t[p.type]}`).join(", ")}) -> ${t[ret]}:`;
  if (lang === "java") return `static ${t[ret]} ${f}(${params.map(p => `${t[p.type]} ${pname(p.name, lang)}`).join(", ")}) {`;
  if (lang === "cpp") return `${t[ret]} ${f}(${params.map(p => /\[\]|string/.test(p.type) ? (p.type === "string" ? `const std::string& ${p.name}` : `std::vector${t[p.type].slice(11)}& ${p.name}`) : `${t[p.type]}${t[p.type].endsWith("*") ? " " : " "}${p.name}`).join(", ")}) {`;
  if (lang === "rust") return `fn ${f}(${params.map(p => `${p.name}: ${{ string: "&str", "int[]": "&[i32]", "string[]": "&[&str]", "int[][]": "&[Vec<i32>]" }[p.type] ?? t[p.type]}`).join(", ")}) -> ${t[ret]} {`;
  const out = ret === "int[]" ? ", int *out_len" : "";
  return `${t[ret]}${t[ret].endsWith("*") ? "" : " "}${f}(${params.map(p => C_PARAM[p.type]?.(p.name) ?? `${t[p.type]}${t[p.type].endsWith("*") ? "" : " "}${p.name}`).join(", ")}${out}) {`;
}
const NODES = {
  python: { list: "class ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next", tree: "class TreeNode:\n    def __init__(self, val=0, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right" },
  java: { list: "static class ListNode {\n    int val;\n    ListNode next;\n    ListNode(int val) { this.val = val; }\n    ListNode(int val, ListNode next) { this.val = val; this.next = next; }\n}", tree: "static class TreeNode {\n    int val;\n    TreeNode left, right;\n    TreeNode(int val) { this.val = val; }\n}" },
  cpp: { list: "struct ListNode {\n    int val;\n    ListNode* next = nullptr;\n};", tree: "struct TreeNode {\n    int val;\n    TreeNode* left = nullptr;\n    TreeNode* right = nullptr;\n};" },
  c: { list: "struct ListNode {\n    int val;\n    struct ListNode *next;\n};", tree: "struct TreeNode {\n    int val;\n    struct TreeNode *left, *right;\n};" },
  rust: { list: "struct ListNode {\n    val: i32,\n    next: Option<Box<ListNode>>,\n}", tree: "struct TreeNode {\n    val: i32,\n    left: Option<Box<TreeNode>>,\n    right: Option<Box<TreeNode>>,\n}" },
};
const kinds = c => ["list", "tree"].filter(k => c.sig.ret === k || c.sig.params.some(p => p.type === k));
/** the ListNode and TreeNode definitions a challenge needs; the worked answers leave them out */
export const nodeTypes = (c, lang) => kinds(c).map(k => NODES[lang][k]);
export function starter(c, lang) {
  const nodes = nodeTypes(c, lang), sig = signature(c, lang), r = c.sig.ret, zero = { int: "0", long: "0", double: "0", bool: "false" }[r];
  const body = lang === "python" ? "    # your code here\n    pass" : `    // your code here\n    ${lang === "rust" ? "todo!()" : lang === "cpp" ? (r === "string" ? 'return "";' : /\[\]/.test(r) ? "return {};" : `return ${zero ?? "nullptr"};`) : lang === "c" ? (r === "int[]" ? "*out_len = 0;\n    return NULL;" : `return ${zero ?? "NULL"};`) : `return ${zero ?? "null"};`}\n}`;
  return [...nodes, sig + "\n" + body].join("\n\n") + "\n";
}

const q = s => JSON.stringify(s);
const lit = {
  python: v => v === null ? "None" : typeof v === "boolean" ? (v ? "True" : "False") : Array.isArray(v) ? `[${v.map(lit.python).join(", ")}]` : q(v),
  java: (v, t) => ({ int: () => `${v}`, long: () => `${v}L`, double: () => Number.isInteger(v) ? v + ".0" : `${v}`, bool: () => `${v}`, string: () => q(v), "int[]": () => `new int[]{${v}}`, "string[]": () => `new String[]{${v.map(q)}}`, "int[][]": () => `new int[][]{${v.map(r => `{${r}}`)}}`, list: () => `Judge.list(${v})`, tree: () => `Judge.tree(${v.map(x => x === null ? "null" : x)})` })[t](),
  cpp: (v, t) => ({ long: () => `${v}LL`, string: () => `std::string(${q(v)})`, "int[]": () => `std::vector<int>{${v}}`, "string[]": () => `std::vector<std::string>{${v.map(q)}}`, "int[][]": () => `std::vector<std::vector<int>>{${v.map(r => `std::vector<int>{${r}}`)}}`, list: () => `judge::list({${v}})`, tree: () => `judge::tree({${v.map(x => x === null ? "judge::none" : x)}})`, double: () => Number.isInteger(v) ? v + ".0" : `${v}` })[t]?.() ?? `${v}`,
  rust: (v, t) => ({ double: () => Number.isInteger(v) ? v + ".0" : `${v}`, string: () => q(v), "int[]": () => `&[${v}]`, "string[]": () => `&[${v.map(q)}]`, "int[][]": () => `&[${v.map(r => `vec![${r}]`)}]`, list: () => `judge::list(&[${v}])`, tree: () => `judge::tree(&[${v.map(x => x === null ? "None" : `Some(${x})`)}])` })[t]?.() ?? `${v}`,
};

const PY_NODES = { list: `def _list(v):
    h = None
    for x in reversed(v): h = ListNode(x, h)
    return h
def _unlist(n):
    out = []
    while n and len(out) < 10000: out.append(n.val); n = n.next
    return out
`, tree: `def _tree(v):
    if not v: return None
    it = iter(v); root = TreeNode(next(it)); row = [root]
    while row:
        nxt = []
        for n in row:
            for side in ("left", "right"):
                x = next(it, None)
                if x is not None: c = TreeNode(x); setattr(n, side, c); nxt.append(c)
        row = nxt
    return root
def _untree(r):
    out, row = [], [r]
    while row:
        n = row.pop(0)
        if n: out.append(n.val); row += [n.left, n.right]
        else: out.append(None)
    while out and out[-1] is None: out.pop()
    return out
` };
const JAVA_JUDGE = k => `
class Judge {
    static void out(int i, Object v) { System.out.println(); System.out.println("\\u0002" + i + " " + s(v)); }
    static String s(Object v) {
        if (v == null) return "null";
        if (v instanceof String t) { StringBuilder b = new StringBuilder("\\""); for (char c : t.toCharArray()) { if (c == '"' || c == '\\\\') b.append('\\\\').append(c); else if (c == '\\n') b.append("\\\\n"); else b.append(c); } return b.append('"').toString(); }
        if (v instanceof int[] a) { StringBuilder b = new StringBuilder("["); for (int i = 0; i < a.length; i++) b.append(i > 0 ? "," : "").append(a[i]); return b.append("]").toString(); }
        if (v instanceof Object[] a) { StringBuilder b = new StringBuilder("["); for (int i = 0; i < a.length; i++) b.append(i > 0 ? "," : "").append(s(a[i])); return b.append("]").toString(); }
        ${k.includes("list") ? `if (v instanceof Main.ListNode n) { StringBuilder b = new StringBuilder("["); for (int c = 0; n != null && c < 10000; n = n.next, c++) b.append(c > 0 ? "," : "").append(n.val); return b.append("]").toString(); }` : ""}
        ${k.includes("tree") ? `if (v instanceof Main.TreeNode r) { java.util.List<String> o = new java.util.ArrayList<>(); java.util.LinkedList<Main.TreeNode> q = new java.util.LinkedList<>(); q.add(r); while (!q.isEmpty()) { Main.TreeNode n = q.poll(); if (n == null) { o.add("null"); continue; } o.add("" + n.val); q.add(n.left); q.add(n.right); } while (o.get(o.size() - 1).equals("null")) o.remove(o.size() - 1); return "[" + String.join(",", o) + "]"; }` : ""}
        return String.valueOf(v);
    }
    ${k.includes("list") ? "static Main.ListNode list(int... v) { Main.ListNode h = null; for (int i = v.length - 1; i >= 0; i--) h = new Main.ListNode(v[i], h); return h; }" : ""}
    ${k.includes("tree") ? `static Main.TreeNode tree(Integer... v) { if (v.length == 0) return null; Main.TreeNode r = new Main.TreeNode(v[0]); java.util.LinkedList<Main.TreeNode> q = new java.util.LinkedList<>(); q.add(r); int i = 1; while (i < v.length) { Main.TreeNode n = q.poll(); if (v[i] != null) { n.left = new Main.TreeNode(v[i]); q.add(n.left); } i++; if (i < v.length && v[i] != null) { n.right = new Main.TreeNode(v[i]); q.add(n.right); } i++; } return r; }` : ""}
}
`;
const CPP_JUDGE = k => `namespace judge {
inline void s(std::string& o, long long v) { o += std::to_string(v); }
inline void s(std::string& o, int v) { o += std::to_string(v); }
inline void s(std::string& o, bool v) { o += v ? "true" : "false"; }
inline void s(std::string& o, double v) { char b[40]; std::snprintf(b, sizeof b, "%.12g", v); o += b; }
inline void s(std::string& o, const std::string& v) { o += '"'; for (char c : v) { if (c == '"' || c == '\\\\') o += '\\\\'; if (c == '\\n') o += "\\\\n"; else o += c; } o += '"'; }
template <class T> void s(std::string& o, const std::vector<T>& v) { o += '['; bool f = true; for (const T& x : v) { if (!f) o += ','; f = false; s(o, x); } o += ']'; }
${k.includes("list") ? `inline ListNode* list(std::vector<int> v) { ListNode* h = nullptr; while (!v.empty()) { h = new ListNode{v.back(), h}; v.pop_back(); } return h; }
inline void s(std::string& o, ListNode* n) { o += '['; for (int c = 0; n && c < 10000; n = n->next, c++) { if (c) o += ','; o += std::to_string(n->val); } o += ']'; }` : ""}
${k.includes("tree") ? `constexpr int none = -2147483647;
inline TreeNode* tree(std::vector<int> v) { if (v.empty()) return nullptr; TreeNode* r = new TreeNode{v[0]}; std::vector<TreeNode*> q{r}; std::size_t h = 0, i = 1; while (i < v.size()) { TreeNode* n = q[h++]; if (v[i] != none) q.push_back(n->left = new TreeNode{v[i]}); i++; if (i < v.size() && v[i] != none) q.push_back(n->right = new TreeNode{v[i]}); i++; } return r; }
inline void s(std::string& o, TreeNode* r) { std::vector<TreeNode*> q{r}; std::vector<std::string> x; for (std::size_t h = 0; h < q.size(); h++) { TreeNode* n = q[h]; if (!n) { x.push_back("null"); continue; } x.push_back(std::to_string(n->val)); q.push_back(n->left); q.push_back(n->right); } while (!x.empty() && x.back() == "null") x.pop_back(); o += '['; for (std::size_t i = 0; i < x.size(); i++) { if (i) o += ','; o += x[i]; } o += ']'; }` : ""}
template <class T> void out(int i, const T& v) { std::string o; s(o, v); std::printf("\\n\\x02%d %s\\n", i, o.c_str()); }
}`;
const C_JUDGE = k => `#pragma clang diagnostic ignored "-Wunused-function"
static void judge_str(const char *s) { putchar('"'); for (; s && *s; s++) { if (*s == '"' || *s == '\\\\') putchar('\\\\'); if (*s == '\\n') fputs("\\\\n", stdout); else putchar(*s); } puts("\\""); }
static void judge_ints(const int *v, int n) { putchar('['); for (int i = 0; i < n; i++) printf(i ? ",%d" : "%d", v[i]); puts("]"); }
${k.includes("list") ? `static struct ListNode *judge_list(const int *v, int n) { struct ListNode *h = NULL; while (n--) { struct ListNode *x = malloc(sizeof *x); x->val = v[n]; x->next = h; h = x; } return h; }
static void judge_show_list(struct ListNode *n) { putchar('['); for (int c = 0; n && c < 10000; n = n->next, c++) printf(c ? ",%d" : "%d", n->val); puts("]"); }` : ""}
${k.includes("tree") ? `#define judge_none (-2147483647)
static struct TreeNode *judge_node(int v) { struct TreeNode *x = malloc(sizeof *x); x->val = v; x->left = x->right = NULL; return x; }
static struct TreeNode *judge_tree(const int *v, int n) { if (!n) return NULL; struct TreeNode *q[2048]; int h = 0, t = 0, i = 1; q[t++] = judge_node(v[0]); while (i < n) { struct TreeNode *p = q[h++]; if (v[i] != judge_none) q[t++] = p->left = judge_node(v[i]); i++; if (i < n && v[i] != judge_none) q[t++] = p->right = judge_node(v[i]); i++; } return q[0]; }
static void judge_show_tree(struct TreeNode *r) { struct TreeNode *q[4096]; int h = 0, t = 0, last = 0; q[t++] = r; while (h < t) { struct TreeNode *p = q[h++]; if (p) { last = h; q[t++] = p->left; q[t++] = p->right; } } putchar('['); for (int i = 0; i < last; i++) { if (i) putchar(','); if (q[i]) printf("%d", q[i]->val); else fputs("null", stdout); } puts("]"); }` : ""}`;
const RUST_JUDGE = k => k.length ? `mod judge {
    use super::*;
${k.includes("list") ? `    pub fn list(v: &[i32]) -> Option<Box<ListNode>> { let mut h = None; for &x in v.iter().rev() { h = Some(Box::new(ListNode { val: x, next: h })); } h }
    pub fn unlist(mut n: &Option<Box<ListNode>>) -> Vec<i32> { let mut o = vec![]; while let Some(x) = n { o.push(x.val); n = &x.next; if o.len() > 10000 { break; } } o }` : ""}
${k.includes("tree") ? `    pub fn tree(v: &[Option<i32>]) -> Option<Box<TreeNode>> {
        if v.is_empty() { return None; }
        let mut kids: Vec<(usize, usize)> = vec![(0, 0); v.len()]; let mut q = std::collections::VecDeque::from([0usize]); let mut i = 1;
        while i < v.len() { let p = q.pop_front().unwrap(); if v[i].is_some() { kids[p].0 = i; q.push_back(i); } i += 1; if i < v.len() && v[i].is_some() { kids[p].1 = i; q.push_back(i); } i += 1; }
        fn make(v: &[Option<i32>], k: &[(usize, usize)], i: usize) -> Option<Box<TreeNode>> { Some(Box::new(TreeNode { val: v[i]?, left: if k[i].0 > 0 { make(v, k, k[i].0) } else { None }, right: if k[i].1 > 0 { make(v, k, k[i].1) } else { None } })) }
        make(v, &kids, 0)
    }
    pub fn untree(r: &Option<Box<TreeNode>>) -> String {
        let mut o: Vec<String> = vec![]; let mut q = std::collections::VecDeque::from([r]);
        while let Some(n) = q.pop_front() { match n { Some(x) => { o.push(x.val.to_string()); q.push_back(&x.left); q.push_back(&x.right); } None => o.push("null".into()) } }
        while o.last().is_some_and(|x| x == "null") { o.pop(); } format!("[{}]", o.join(","))
    }` : ""}
}` : "";

/** the full test program */
export function judge(c, lang, user) {
  const { params, ret } = c.sig, f = fname(c, lang), k = kinds(c), t = c.tests; let code;
  if (lang === "python") {
    const conv = (v, ty) => ty === "list" ? `_list(${lit.python(v)})` : ty === "tree" ? `_tree(${lit.python(v)})` : lit.python(v);
    code = `${user}\n\nimport json as _json\n${k.map(x => PY_NODES[x]).join("")}def _out(i, v): print(f"\\n\\x02{i} {_json.dumps(v)}")\n` +
      t.map((x, i) => `_out(${i}, ${ret === "list" ? "_unlist(" : ret === "tree" ? "_untree(" : "("}${f}(${x.args.map((a, j) => conv(a, params[j].type)).join(", ")})))`).join("\n") + "\n";
  } else if (lang === "java") {
    const body = t.map((x, i) => `Judge.out(${i}, ${f}(${x.args.map((a, j) => lit.java(a, params[j].type)).join(", ")}));`).join("\n");
    code = program("java", user + "\n---\n" + body, true).replace(/\s+$/, "\n") + JAVA_JUDGE(k);
    if (ret === "list") code = code.replace('if (v == null) return "null";', 'if (v == null) return "[]";'); if (ret === "tree") code = code.replace('if (v == null) return "null";', 'if (v == null) return "[]";');
  } else if (lang === "cpp") {
    const body = t.map((x, i) => `{ ${x.args.map((a, j) => `auto a${j} = ${lit.cpp(a, params[j].type)};`).join(" ")} judge::out(${i}, ${f}(${x.args.map((_, j) => "a" + j).join(", ")})); }`).join("\n");
    code = program("cpp", `#include <cstdio>\n#include <string>\n#include <vector>\n${user}\n${CPP_JUDGE(k)}\n---\n${body}`, true);
  } else if (lang === "rust") {
    const show = v => ret === "list" ? `judge::unlist(&${v})` : v;
    const body = t.map((x, i) => `println!("\\n\\u{2}${i} ${ret === "tree" ? "{}" : "{:?}"}", ${ret === "tree" ? `judge::untree(&${f}(${x.args.map((a, j) => lit.rust(a, params[j].type)).join(", ")}))` : show(`${f}(${x.args.map((a, j) => lit.rust(a, params[j].type)).join(", ")})`)});`).join("\n");
    code = program("rust", `${user}\n${RUST_JUDGE(k)}\n---\n${body}`, true);
  } else {
    const show = { int: 'printf("%d\\n", r);', long: 'printf("%lld\\n", r);', double: 'printf("%.12g\\n", r);', bool: 'puts(r ? "true" : "false");', string: "judge_str(r); free(r);", "int[]": "judge_ints(r, n); free(r);", list: "judge_show_list(r);", tree: "judge_show_tree(r);" }[ret];
    const ints = v => `(int[]){${v.length ? v : 0}}, ${v.length}`;
    const body = t.map((x, i) => {
      const pre = [], args = x.args.map((a, j) => { const ty = params[j].type;
        if (ty === "string") return q(a); if (ty === "int[]") return ints(a); if (ty === "string[]") return `(const char *[]){${a.length ? a.map(q) : "0"}}, ${a.length}`;
        if (ty === "int[][]") { pre.push(`int *g${j}[] = {${a.length ? a.map(r => `(int[]){${r.length ? r : 0}}`) : "0"}};`); return `g${j}, ${a.length}, ${a[0]?.length ?? 0}`; }
        if (ty === "list") return `judge_list(${ints(a)})`; if (ty === "tree") return `judge_tree(${ints(a.map(v => v === null ? "judge_none" : v))})`; if (ty === "long") return a + "LL"; return `${a}`; });
      if (ret === "int[]") { pre.push("int n = 0;"); args.push("&n"); }
      return `{ ${pre.join(" ")} ${T.c[ret]} r = ${f}(${args.join(", ")}); printf("\\n\\002${i} "); ${show} }`;
    }).join("\n");
    code = program("c", `#include <stdio.h>\n#include <stdlib.h>\n${user}\n${C_JUDGE(k)}\n---\n${body}`, true);
  }
  return { lang, files: { [LANGS[lang].main]: code }, limit: 10000 };
}
/** what the run complained about; the test program never frees its own list and tree nodes, so that isn't reported */
export const complaints = (c, err) => kinds(c).length ? err.replace(/^memory check: \d+ blocks? \(.*\) never freed\n?/gm, "") : err;

const norm = (v, flags) => flags.includes("any-order") && Array.isArray(v) ? [...v].map(x => flags.includes("any-order-inner") && Array.isArray(x) ? [...x].sort(cmp) : x).sort(cmp) : v;
const cmp = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); return x < y ? -1 : x > y ? 1 : 0; };
const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)) : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => same(x, b[i])) : a === b;
/** reads the runner's output: {tests: [{ok, got, want, args}], printed} */
export function results(c, out) {
  const got = new Map(), rest = [];
  for (const l of out.split("\n")) { const m = /^\u0002(\d+) (.*)$/.exec(l); if (m) { let v; try { v = JSON.parse(m[2]); } catch { v = m[2]; } got.set(+m[1], v); if (rest.at(-1) === "") rest.pop(); } else rest.push(l); }
  const tests = c.tests.map((t, i) => ({ args: t.args, want: t.want, got: got.get(i), ran: got.has(i), ok: got.has(i) && same(norm(got.get(i), c.flags), norm(t.want, c.flags)) }));
  return { tests, printed: rest.join("\n").trim() };
}
