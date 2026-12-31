#!/usr/bin/env python3
"""Small fixes to TeaVM's Java library so programs on the phone report errors the way a real JVM does.

TeaVM leaves out most built-in exception messages to save space. For learning they matter: "Index 5 out of bounds
for length 5" tells you what went wrong, a bare exception name does not. This script also gives System.in real input.

Usage: patch-teavm.py <teavm source checkout, tag 0.17.0> <output folder>
Writes patched copies to <output>/core (compiler side) and <output>/classlib (library side).
Every edit must match exactly the expected number of times, so a new TeaVM version fails loudly here.
"""
import re, sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
CORE, LIB = 'core/src/main/java/org/teavm/', 'classlib/src/main/java/org/teavm/classlib/java/'

def patch(rel, edits, kind):
    text = (src / rel).read_text()
    for old, new, *n in edits:
        want = n[0] if n else 1
        found = len(re.findall(old, text)) if isinstance(old, re.Pattern) else text.count(old)
        if found != want:
            sys.exit(f'{rel}: expected {want} of {old!r}, found {found}')
        text = old.sub(new, text) if isinstance(old, re.Pattern) else text.replace(old, new)
    if kind == 'core':      # the published jars keep bundled libraries under their own package names
        text = text.replace('com.carrotsearch.hppc', 'org.teavm.hppc')
    target = out / kind / rel.split('src/main/java/')[1]
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text)

core = lambda rel, *edits: patch(CORE + rel, edits, 'core')
lib = lambda rel, *edits: patch(LIB + rel, edits, 'classlib')

# ---- Array bounds and division, raised by generated code
core('backend/wasm/runtime/WasmGCSupport.java',
     ('return new ArithmeticException();', 'return new ArithmeticException("/ by zero");'),
     ('    public static ArithmeticException ae() {', '''    public static ArrayIndexOutOfBoundsException badIndex(int index, int length) {
        return new ArrayIndexOutOfBoundsException(length < 0 ? "Index " + index + " out of bounds"
                : "Index " + index + " out of bounds for length " + length);
    }

    public static ArithmeticException ae() {'''))
core('backend/wasm/dependencies/WasmGCDependencies.java',
     ('        analyzer.linkMethod(new MethodReference(WasmGCSupport.class, "cce", ClassCastException.class)).use();',
      '''        analyzer.linkMethod(new MethodReference(WasmGCSupport.class, "cce", ClassCastException.class)).use();
        analyzer.linkMethod(new MethodReference(WasmGCSupport.class, "badIndex", int.class, int.class,
                ArrayIndexOutOfBoundsException.class)).use();'''))
core('backend/wasm/generate/methods/WasmGCGenerationContext.java',
     ('    private WasmFunction cceMethod;', '    private WasmFunction cceMethod;\n    private WasmFunction badIndexMethod;'),
     ('    public WasmFunction aeMethod() {', '''    public WasmFunction badIndexMethod() {
        if (badIndexMethod == null) {
            badIndexMethod = functions().forStaticMethod(new MethodReference(WasmGCSupport.class, "badIndex",
                    int.class, int.class, ArrayIndexOutOfBoundsException.class));
        }
        return badIndexMethod;
    }

    public WasmFunction aeMethod() {'''))
core('backend/wasm/generate/methods/WasmCodeGenerator.java',
     ('''        generateThrowAioobe(block);

        var indexConstant''', '''        emitLocal(block, insn.getIndex());
        if (insn.getArray() != null) {
            emitLocal(block, insn.getArray()).arrayLength();
        } else {
            block.i32Const(-1);
        }
        block.call(context.badIndexMethod());
        block.throw_(context.getExceptionTag());

        var indexConstant'''))

core('model/transformation/BoundCheckInsertion.java',      # check even when the outcome is known, to report index and length
     ('                if (constantValue[index] >= constantValue[array]) {\n                    error = true;\n                } else {', '                if (constantValue[index] < constantValue[array]) {'),
     ('''            } else if (isConstant[index] && constantValue[index] < 0) {
                error = true;
            }''', '            }'),
     ('                if (upper) {\n                    boundCheck.setArray(arrayVar);', '                if (upper || lower) {\n                    boundCheck.setArray(arrayVar);'))

# ---- Program input: one byte at a time from the page
lib('lang/TConsoleInputStream.java',
    ('import java.io.IOException;\nimport org.teavm.classlib.java.io.TEOFException;', 'import java.io.IOException;\nimport org.teavm.interop.Import;'),
    (re.compile(r'    @Override\n    public int read\(byte\[\] b\).*?\n    }\n\n    @Override\n    public int read\(\).*?\n    }\n', re.S), '''    @Import(name = "getcharStdin", module = "teavmConsole")
    private static native int getchar();

    @Override
    public int read() throws IOException {
        return getchar();
    }

    @Override
    public int read(byte[] b) throws IOException {
        return read(b, 0, b.length);
    }

    // Stops after a line, like a terminal, so a program only takes the input it asks for.
    @Override
    public int read(byte[] b, int off, int len) throws IOException {
        int n = 0;
        while (n < len) {
            int c = getchar();
            if (c < 0) {
                break;
            }
            b[off + n++] = (byte) c;
            if (c == '\\\\n') {
                break;
            }
        }
        return n == 0 && len > 0 ? -1 : n;
    }
'''))

# ---- Lists and strings
OOB = '"Index " + index + " out of bounds for length " + '
lib('util/TArrayList.java',
    ('''        if (index < 0 || index >= size) {
            throw new TIndexOutOfBoundsException();''', f'''        if (index < 0 || index >= size) {{
            throw new IndexOutOfBoundsException({OOB}size);'''),
    ('''        if (index < 0 || index > size) {
            throw new TIndexOutOfBoundsException();''', '''        if (index < 0 || index > size) {
            throw new IndexOutOfBoundsException("Index: " + index + ", Size: " + size);'''),
    ('''        if (initialCapacity < 0) {
            throw new IllegalArgumentException();''', '''        if (initialCapacity < 0) {
            throw new IllegalArgumentException("Illegal Capacity: " + initialCapacity);'''))
lib('util/THashMap.java',
    ('''        } else {
            throw new TIllegalArgumentException();
        }
    }

    public THashMap(TMap''', '''        } else {
            throw new IllegalArgumentException(capacity < 0 ? "Illegal initial capacity: " + capacity
                    : "Illegal load factor: " + loadFactor);
        }
    }

    public THashMap(TMap'''))
lib('util/TLinkedList.java',
    ('            throw new IndexOutOfBoundsException();\n        }\n        if (index <= size / 2)', '            throw new IndexOutOfBoundsException("Index: " + index + ", Size: " + size);\n        }\n        if (index <= size / 2)'),
    ('                throw new IndexOutOfBoundsException();', '                throw new IndexOutOfBoundsException("Index: " + index + ", Size: " + size);'),
    ('    @Override\n    public TListIterator<E> listIterator() {\n        return new', '''    @Override
    public E get(int index) {
        checkElement(index);
        return listIterator(index).next();
    }

    @Override
    public E set(int index, E element) {
        checkElement(index);
        return super.set(index, element);
    }

    @Override
    public E remove(int index) {
        checkElement(index);
        return super.remove(index);
    }

    private void checkElement(int index) {
        if (index < 0 || index >= size) {
            throw new IndexOutOfBoundsException("Index: " + index + ", Size: " + size);
        }
    }

    @Override
    public TListIterator<E> listIterator() {
        return new'''))
lib('util/TList.java',
    ('    static <E> TList<E> of(E e) {\n', '    static <E> TList<E> of(E e) {\n        Objects.requireNonNull(e);\n'))
lib('util/TSet.java',
    ('        if (e1.equals(e2)) {\n            throw new IllegalArgumentException();', '        if (e1.equals(e2)) {\n            throw new IllegalArgumentException("duplicate element: " + e1);'))
lib('util/TObjects.java',
    ('        return requireNonNull(obj, "");', '        if (obj == null) {\n            throw new NullPointerException();\n        }\n        return obj;'),
    ('''    public static int checkIndex(int index, int length) {
        if (index < 0 || index >= length) {
            throw new IndexOutOfBoundsException();''', f'''    public static int checkIndex(int index, int length) {{
        if (index < 0 || index >= length) {{
            throw new IndexOutOfBoundsException({OOB}length);'''))
lib('util/TAbstractList.java',
    ('''                return index < size;
            }
            @Override public E next() {
                checkConcurrentModification();''', '''                return index != TAbstractList.this.size();
            }
            @Override public E next() {
                checkConcurrentModification();
                if (index >= TAbstractList.this.size()) {
                    throw new TNoSuchElementException();
                }'''),
    ('''            if (i == sz) {
                throw new TNoSuchElementException();
            }
            j = i;''', '''            if (i >= sz) {
                throw new TNoSuchElementException();
            }
            j = i;'''),
    ('''        if (fromIndex > toIndex) {
            throw new TIllegalArgumentException();
        }
        if (fromIndex < 0 || toIndex > size()) {
            throw new TIndexOutOfBoundsException();
        }''', '''        if (fromIndex < 0) {
            throw new IndexOutOfBoundsException("fromIndex = " + fromIndex);
        }
        if (toIndex > size()) {
            throw new IndexOutOfBoundsException("toIndex = " + toIndex);
        }
        if (fromIndex > toIndex) {
            throw new IllegalArgumentException("fromIndex(" + fromIndex + ") > toIndex(" + toIndex + ")");
        }'''))
lib('lang/TString.java',
    ('''        if (index < 0 || index >= charactersLength()) {
            throw new TStringIndexOutOfBoundsException();''', f'''        if (index < 0 || index >= charactersLength()) {{
            throw new StringIndexOutOfBoundsException({OOB}charactersLength());'''),
    ('''        int length = charactersLength();
        if (beginIndex == endIndex) {
            return EMPTY;''', '''        int length = charactersLength();
        if (beginIndex < 0 || beginIndex > endIndex || endIndex > length) {
            throw new StringIndexOutOfBoundsException("Range [" + beginIndex + ", " + endIndex
                    + ") out of bounds for length " + length);
        }
        if (beginIndex == endIndex) {
            return EMPTY;'''),
    ('''        if (count < 0) {
            throw new IllegalArgumentException();''', '''        if (count < 0) {
            throw new IllegalArgumentException("count is negative: " + count);'''))
lib('lang/TAbstractStringBuilder.java',
    ('''        if (index < 0 || index >= length) {
            throw new TIndexOutOfBoundsException();''', f'''        if (index < 0 || index >= length) {{
            throw new StringIndexOutOfBoundsException({OOB}length);'''),
    ('''        if (index < 0 || index >= length) {
            throw new TStringIndexOutOfBoundsException();''', f'''        if (index < 0 || index >= length) {{
            throw new StringIndexOutOfBoundsException({OOB}length);'''),
    ('''        if (index > length) {
            throw new TIndexOutOfBoundsException();''', f'''        if (index < 0 || index >= length) {{
            throw new StringIndexOutOfBoundsException({OOB}length);'''),
    ('''        if (from > to || from < 0 || to > length) {
            throw new TIndexOutOfBoundsException();''', '''        if (from > to || from < 0 || to > length) {
            throw new StringIndexOutOfBoundsException("Range [" + from + ", " + to + ") out of bounds for length " + length);'''),
    ('''    protected TAbstractStringBuilder insert(int index, String string) {
        if (index < 0 || index > length) {
            throw new TStringIndexOutOfBoundsException();''', '''    protected TAbstractStringBuilder insert(int index, String string) {
        if (index < 0 || index > length) {
            throw new StringIndexOutOfBoundsException("Range [" + index + ", " + length + ") out of bounds for length " + length);'''))

# ---- Numbers
for name, kind in (('TInteger', 'Int'), ('TLong', 'Long')):
    t = (src / LIB / f'lang/{name}.java').read_text()
    a = t.index(f'parse{kind}Impl(CharSequence s, int beginIndex'); b = t.index('return negative ? -value : value;', a)
    body = t[a:b]
    fixed = re.sub(r'new TNumberFormatException\((?!"Illegal radix)[^;]*?\);', 'forInput(s, beginIndex, endIndex, radix);', body, flags=re.S)
    assert fixed.count('forInput(') >= 5, name
    t = t[:a] + fixed + t[b:]
    t = t.replace('new TNumberFormatException("String is null")', 'new TNumberFormatException("Cannot parse null string")')
    t = re.sub(r'(    private static \w+ parse%sImpl\(CharSequence s)' % kind, r'''    private static TNumberFormatException forInput(CharSequence s, int from, int to, int radix) {
        return new TNumberFormatException("For input string: \\"" + s.subSequence(from, to) + "\\""
                + (radix != 10 ? " under radix " + radix : ""));
    }

\1''', t)
    target = out / 'classlib/org/teavm/classlib/java/lang' / f'{name}.java'
    target.parent.mkdir(parents=True, exist_ok=True); target.write_text(t)
for name, kind in (('TDouble', 'double parseDouble'), ('TFloat', 'float parseFloat')):
    t = (src / LIB / f'lang/{name}.java').read_text()
    a = t.index(f'public static {kind}(String string)'); b = t.index('\n    }\n', a)
    body = t[a:b].replace('if (string.isEmpty()) {\n            throw new NumberFormatException();', 'if (string.trim().isEmpty()) {\n            throw new NumberFormatException("empty String");')
    assert body.count('new NumberFormatException()') >= 4, name
    body = body.replace('new NumberFormatException()', 'new NumberFormatException("For input string: \\"" + string + "\\"")')
    (out / 'classlib/org/teavm/classlib/java/lang' / f'{name}.java').write_text(t[:a] + body + t[b:])

math = (src / LIB / 'lang/TMath.java').read_text()
def overflow(m):
    return m.group(0).replace('new ArithmeticException()', f'new ArithmeticException("{"long" if m.group(1) == "long" else "integer"} overflow")')
math, n = re.subn(r'public static (int|long) \w+Exact\([^{]*\{.*?\n    \}', overflow, math, flags=re.S)
assert n >= 12, n
(out / 'classlib/org/teavm/classlib/java/lang/TMath.java').write_text(math)

# ---- Optional, enum, immutable collections, streams
for name, count in (('TOptional', 1), ('TOptionalInt', 2), ('TOptionalDouble', 2), ('TOptionalLong', 2)):
    edits = [('new NoSuchElementException()', 'new NoSuchElementException("No value present")', count)]
    if name == 'TOptional':
        edits.append(('new TNoSuchElementException()', 'new TNoSuchElementException("No value present")'))
    lib(f'util/{name}.java', *edits)
lib('lang/TEnum.java',
    ('new TIllegalArgumentException("Enum " + enumType + " does not have the " + name + " constant")',
     'new TIllegalArgumentException("No enum constant " + enumType.getName().replace(\'$\', \'.\') + "." + name)'))
lib('util/TTemplateCollections.java',
    ('''            if (index == 0) {
                return value;
            }
            throw new IndexOutOfBoundsException();''', '''            if (index == 0) {
                return value;
            }
            throw new IndexOutOfBoundsException("Index: " + index + " Size: 1");'''),
    ('''                return second;
            }
            throw new IndexOutOfBoundsException();''', '''                return second;
            }
            throw new IndexOutOfBoundsException("Index: " + index + " Size: 2");'''),
    ('existingElement.equals(element)) {\n                        throw new IllegalArgumentException();', 'existingElement.equals(element)) {\n                        throw new IllegalArgumentException("duplicate element: " + element);'),
    ('existingElement.equals(element)) {\n                            throw new IllegalArgumentException();', 'existingElement.equals(element)) {\n                            throw new IllegalArgumentException("duplicate element: " + element);'),
    ('if (Objects.equals(k1, k2)) {\n                throw new IllegalArgumentException();', 'if (Objects.equals(k1, k2)) {\n                throw new IllegalArgumentException("duplicate key: " + k1);'),
    ('entry.getKey())) {\n                        throw new IllegalArgumentException();', 'entry.getKey())) {\n                        throw new IllegalArgumentException("duplicate key: " + entry.getKey());'),
    ('entry.getKey())) {\n                            throw new IllegalArgumentException();', 'entry.getKey())) {\n                            throw new IllegalArgumentException("duplicate key: " + entry.getKey());'))
lib('util/stream/TCollectors.java',
    ('"Key " + k + " corresponds to values " + oldV + " and " + newV', '"Duplicate key " + k + " (attempted merging values " + oldV + " and " + newV + ")"'),
    ('"Key " + e.getKey() + " corresponds to values " + oldV + " and " + newV', '"Duplicate key " + e.getKey() + " (attempted merging values " + oldV + " and " + newV + ")"'))
lib('lang/TDefaultUncaughtExceptionHandler.java',
    ('        e.printStackTrace();', '        System.err.print("Exception in thread \\"" + t.getName() + "\\" ");\n        e.printStackTrace();'))

# ---- Where an exception happened. LineTracker.java keeps these two fields up to date inside the learner's code.
lib('lang/TThrowable.java',
    ('    private LazyStackSupplier lazyStackTrace;', '    private LazyStackSupplier lazyStackTrace;\n    public static int codeLine;\n    public static String codeWhere;'),
    ('            lazyStackTrace = takeWasmGCStack(JSString.valueOf(getClass().getName()));', '''            var where = codeWhere;
            if (where == null || codeLine == 0) {
                stackTrace = new TStackTraceElement[0];
            } else {
                int bracket = where.lastIndexOf('(');
                int dot = where.lastIndexOf('.', bracket);
                stackTrace = new TStackTraceElement[] { new TStackTraceElement(where.substring(0, dot),
                        where.substring(dot + 1, bracket), where.substring(bracket + 1), codeLine) };
            }'''))

# ---- printf and String.format
lib('util/TIllegalFormatConversionException.java',
    ('super("Can\'t format argument of " + argumentClass + " using " + conversion + " conversion");', 'super(conversion + " != " + argumentClass.getName());'))
lib('util/TIllegalFormatPrecisionException.java', ('super("Illegal precision: " + precision);', 'super(Integer.toString(precision));'))
lib('util/TUnknownFormatConversionException.java', ('super("Unknown format conversion: " + conversion);', 'super("Conversion = \'" + conversion + "\'");'))
lib('util/TFormatter.java',
    ('Object arg = args[argumentIndex];', 'Object arg = nextArgument();', 7),
    ('        private void formatBoolean(', '''        private Object nextArgument() {
            if (argumentIndex >= args.length) {
                throw new TMissingFormatArgumentException("%" + format.substring(formatSpecifierStart, index));
            }
            return args[argumentIndex];
        }

        private void formatBoolean('''))
new = out / 'classlib/org/teavm/classlib/java/util/TMissingFormatArgumentException.java'
new.write_text('''package org.teavm.classlib.java.util;

public class TMissingFormatArgumentException extends TIllegalFormatException {
    private final String formatSpecifier;

    public TMissingFormatArgumentException(String formatSpecifier) {
        super("Format specifier '" + formatSpecifier + "'");
        this.formatSpecifier = formatSpecifier;
    }

    public String getFormatSpecifier() {
        return formatSpecifier;
    }
}
''')

(out / 'classlib/org/teavm/classlib/java/lang/TIllegalThreadStateException.java').write_text('''package org.teavm.classlib.java.lang;

public class TIllegalThreadStateException extends TIllegalArgumentException {
    public TIllegalThreadStateException() {
    }

    public TIllegalThreadStateException(String message) {
        super(message);
    }
}
''')

# ---- Virtual threads: here every thread is already a light one
lib('lang/TThread.java',
    ('        this.name = name;\n        this.target = target;', '        this.name = name != null ? name : "Thread-" + unnamed++;\n        this.target = target;'),
    ('    private static int nextId = 1;', '    private static int nextId = 1;\n    private static int unnamed;'),
    ('    private boolean alive = true;', '    private boolean alive;'),
    ('    public void start() {\n', '    public void start() {\n        if (alive || startedOnce) {\n            throw new TIllegalThreadStateException();\n        }\n        startedOnce = true;\n        alive = true;\n        if (!daemon) {\n            activeCount++;\n        }\n'),
    ('            activeCount++;\n            setCurrentThread', '            setCurrentThread'),
    # The launcher in java.js waits on Thread.class until only the main thread is left.
    ('            alive = false;\n            activeCount--;', '''            alive = false;
            if (!daemon) {
                activeCount--;
            }
            synchronized (TThread.class) {
                TThread.class.notifyAll();
            }'''),
    ('    private String name;', '    private boolean startedOnce;\n    private String name;'),
    ('    public static TThread currentThread() {', '''    public static TThread startVirtualThread(TRunnable task) {
        TThread thread = new TThread(task);
        thread.virtual = true;
        thread.setName("");
        thread.start();
        return thread;
    }

    public final boolean isVirtual() {
        return virtual;
    }

    private boolean virtual;

    public static TThread currentThread() {'''))
print('patched', sum(1 for _ in out.rglob('*.java')), 'files')
