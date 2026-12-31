# Writing lessons and questions

Lessons and questions are plain text files in `learn/content/<language>/`. The app reads them directly, there is no build
step for the text itself. To add more:

1. Add records to a file, or make a new file and list it in `learn/content/index.json`.
2. Check them: `node learn/tools/verify.mjs --lang python` (add `--device` to also run them through the app's own engines).
3. Update the offline list: `node learn/tools/build.mjs`.

## The format

`=== kind id` starts a record. `key: value` lines follow. Then come sections: a line `--- name`, and everything below it up to
the next `--- ` or `=== ` line, exactly as written. If a content line must start with `--- ` or `=== `, put `\` in front.
Ids are unique over all files and never change, because progress is stored under them. They start with `py-`, `java-`, `cpp-`,
`c-` or `rust-`. Text above the first record is ignored.

### Lesson

A `lesson` record, then 2 or 3 `quiz` records, then one `exercise`. They belong to the lesson above them.

    === lesson py-b01
    title: Your first program
    level: beginner                 (beginner, intermediate, advanced, expert)
    topic: Basics                   (one of the topics in content/index.json)
    minutes: 5                      (honest reading and practice time)
    summary: One line that says what you will be able to do.
    --- explain                     (markdown, see below)
    --- example                     (a whole program that runs)
    --- input                       (optional program input for the example)
    --- output                      (exactly what the example prints)
    --- mistakes                    (markdown: 2 to 4 common mistakes)
    --- note                        (optional: something special about running this on the phone)

    === quiz py-b01-q1              (same as a question, but without topic and level)
    === exercise py-b01-x
    title: ...
    --- prompt / starter / hint / hint / solution / tests / explain

An example that ends with an error on purpose needs `outcome: runtime-error` and `match: <words in the error>` in the header.

### Question

    === question py-slice-negative
    type: output
    topic: Lists and slicing
    level: medium                   (easy, medium, hard)

| type | needs | meaning |
| --- | --- | --- |
| `output` | prompt, code, choices, explain | What does this print? The right choice is the exact output. |
| `compiles` | outcome, prompt, code, choices, explain | Does this compile? (Python: does it run without an error?) The right choice starts with Yes or No. |
| `bug` | bugline, prompt, code, fixed, output, explain | Tap the line with the bug. `fixed` is the corrected program, `output` what it prints. Optional `actual`: what the buggy one prints. |
| `blank` | prompt, code with one `____`, accept, output, wrong, explain | Type the missing part. With `choices` instead of accept and wrong, you tap an answer. |
| `recall` | prompt, accept, check, output, wrong, explain | Write a piece of syntax from memory. `check` is a program with `@@` where the answer goes. |
| `mcq` | prompt, choices, explain | Multiple choice. Optional `code`, or a hidden `verify` program with `output` that proves the claim. |
| `concept` | prompt, answer, points, wrong, explain | An open question. You answer in your head, then compare with a model answer and its key points. |
| `code` | title, prompt, starter, hint (2 or more), solution, tests, explain | A coding problem. |

`outcome` says what running `code` does, when it is not a normal end: `compile-error`, `runtime-error` or `undefined`.
`match` is a regular expression that must appear in the error text, such as `E0382`, `IndexError` or `incompatible types`.
`output` as a section holds the real output when the right choice is worded differently (for example "Nothing").
`device: ...` in the header is a short sentence shown to the learner when the phone behaves differently from a computer.

### Choices, wrong answers, tests

    --- choices
    (x) [30, 40]
    ( ) [30, 40, 50]
    :: Why this tempting answer is wrong.
    ( ) First line of a longer answer
    second line of the same answer
    :: The reason comes last.

The app shuffles the choices, so never write "all of the above" or "the first answer". Choices of `output` questions are shown
exactly as typed. In all other types they are markdown, so put code in backticks.

    --- wrong                       (for blank, recall and concept)
    xs[len(xs)]
    :: Why this is wrong. If it works but is bad style, the reason must say "same result".

    --- tests
    @ What this test shows          (the learner sees this name)
    print(two_sum([2, 7], 9))       (code that prints something)
    => [0, 1]                       (expected output, one "=> " line per line)
    @ Greets Sam                    (no code: the whole program runs, with this input)
    < Sam
    => Hello, Sam!

Test code per language. Python: any statements, the learner's names are available. Java: call `Main.method(...)`; the learner's
class is `Main`, `java.util`, `java.util.function`, `java.util.stream` and `java.util.concurrent` are imported. C: `printf(...)`, the
usual headers are included. C++: `std::cout << show(value)`, where `show` prints vectors, maps, sets, pairs, optionals and bools
readably: `[1, 2]`, `{a: 1}`, `(1, 2)`, `none`, `true`. Rust: `println!(...)`. A `main` in the learner's code is allowed and ignored by such tests.

### Markdown

Paragraphs, `**bold**`, `*italic*`, `` `code` ``, `- ` and `1. ` lists, `### ` headings, small tables, and code fences. A fence is in the
language of the lesson, may be a fragment (the checker and "Open in IDE" wrap it into a whole program), and must run without
an error or a crash. After the opening ``` you can write:

- `text`: not code (console output, drawings, shell commands). Not checked.
- `output`: the output of the fence directly above. Checked.
- `error`: must fail to compile or fail while running. Checked.
- `ub`: C or C++ with undefined behavior. Must compile, is never run.

## Style

**The reader** starts from zero and reads on a phone, often on the bus. Later lessons may rely on earlier ones, never on later ones.

- Plain words and short sentences. Explain a new term the moment you use it, in bold, once. No "simply", "just", "obviously".
- Say what something does and why you would want it, then show it, then the details. One idea per paragraph.
- Straight quotes only. No emoji. Do not use em dashes; write two sentences instead.
- Beginner explanations: 100 to 230 words plus code. Later levels: up to 350. If it gets longer, cut.
- Code lines: aim for 46 characters or fewer, never more than 60. Python and Rust indent by 4, C, C++ and Java by 2.
- Realistic, friendly examples with fresh names and numbers. No foo and bar, no copied textbook classics. Everything is original.

**Examples** are 5 to 25 lines and print something that shows the idea. They compile without warnings.

**Mistakes** are ones people really make. Start each with a bold sentence, say what happens, and how to fix it. Show code for at least one.

**Quizzes** check the point of this lesson, and at least one uses the typical misunderstanding as a tempting answer.

**Exercises** need only what has been taught so far. The starter compiles but does not pass. Hints go from a nudge to nearly the answer.
Tests cover the normal case, an edge case (empty, zero, negative, one item) and something that catches a lazy solution.

**Wrong choices are tempting.** Each one is the result of a specific misunderstanding, and its reason names that misunderstanding. "This is
wrong" or "No, the answer is 3" teaches nothing. Aim for 4 choices of similar length, so that the right one does not stand out.

**Explanations** say why the right answer is right, step by step, pointing at the code. Then the rule to remember. 40 to 120 words.

**Difficulty**: easy = knows the basics, medium = a common trap or two steps of thinking, hard = trips up people who use the language daily.

**Accuracy**
- Never state something you have not checked. The checker runs the code, but it cannot check your sentences. Reread each one and ask "is this always true?"
- Never give one correct output for undefined behavior in C or C++. Use `outcome: undefined`, and the right choice is "Undefined behavior".
  Unspecified order (function arguments, `unordered_map`) and implementation-defined sizes are not undefined, but do not build a question on one result.
- The phone uses 32-bit C and C++: `long`, `size_t` and pointers are 4 bytes there and 8 on most computers. Do not print those sizes or addresses. Say "often 4 bytes" for `int`.
- Rust integer overflow panics in debug builds, which is what the Playground and `cargo run` use. Say so.
- CPython details (small integer caching, string interning) and similar are not guarantees. Say so if you mention them.

**Per language**
- *Python*: 3.13 or newer. No packages, threads, network. `asyncio.run` works.
- *Java*: Java 25, class `Main`, 2-space indent, no `package`. Not on the phone: reflection tricks, `Thread.ofVirtual()` (use `Thread.startVirtualThread`), parallel streams, files.
  Messages of `NullPointerException` and `ClassCastException` are empty on the phone, so do not print them.
- *C*: C17, `int main(void)`. *C++*: C++20, write `std::`, no `using namespace std;`, no `std::thread`, no modules.
- *Rust*: edition 2024. Programs cannot read input online, so use values in the code. No crates.
