package java.util;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;
import java.io.StringReader;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A small Scanner for the on-device Java. It reads input only as far as it needs to. */
public final class Scanner implements Iterator<String>, Closeable {
    private final Reader in;
    private final StringBuilder text = new StringBuilder();
    private int at;
    private boolean ended;
    private boolean closed;
    private Pattern delimiter;      // null means whitespace, the default

    public Scanner(InputStream source) {
        in = new InputStreamReader(Objects.requireNonNull(source, "source"));
    }

    public Scanner(InputStream source, String charset) {
        this(source);
    }

    public Scanner(String source) {
        in = new StringReader(source);
    }

    public Scanner(Reader source) {
        in = Objects.requireNonNull(source, "source");
    }

    private void open() {
        if (closed) {
            throw new IllegalStateException("Scanner closed");
        }
    }

    /** Reads one more line into the buffer. Returns false at the end of the input. */
    private boolean more() {
        if (ended) {
            return false;
        }
        if (at > 4096) {
            text.delete(0, at);
            at = 0;
        }
        try {
            int c;
            int before = text.length();
            while ((c = in.read()) >= 0) {
                text.append((char) c);
                if (c == '\n') {
                    return true;
                }
            }
            ended = true;
            return text.length() > before;
        } catch (IOException e) {
            ended = true;
            return false;
        }
    }

    private boolean space(int i) {
        return Character.isWhitespace(text.charAt(i));
    }

    /** Finds the next token without consuming it: {start, end}, or null at the end of the input. */
    private int[] token() {
        open();
        if (delimiter != null) {
            return customToken();
        }
        int start = at;
        while (true) {
            while (start < text.length() && space(start)) {
                start++;
            }
            if (start < text.length()) {
                break;
            }
            int offset = start - at;
            if (!more()) {
                return null;
            }
            start = at + offset;
        }
        int end = start;
        while (true) {
            while (end < text.length() && !space(end)) {
                end++;
            }
            if (end < text.length() || ended) {
                return new int[] {start, end};
            }
            int s = start - at;
            int e = end - at;
            more();
            start = at + s;
            end = at + e;
        }
    }

    private int[] customToken() {
        while (more()) {
            // a custom delimiter can span lines, so take everything
        }
        int start = at;
        Matcher m = delimiter.matcher(text);
        m.region(start, text.length());
        if (m.lookingAt()) {
            start = m.end();
        }
        if (start >= text.length()) {
            return null;
        }
        int from = start;
        while (m.find(from)) {
            if (m.end() > m.start() && m.start() >= start) {
                return new int[] {start, m.start()};
            }
            from = Math.max(m.end(), from + 1);
            if (from > text.length()) {
                break;
            }
        }
        return new int[] {start, text.length()};
    }

    private String peek() {
        int[] t = token();
        return t == null ? null : text.substring(t[0], t[1]);
    }

    @Override
    public boolean hasNext() {
        return token() != null;
    }

    @Override
    public String next() {
        int[] t = token();
        if (t == null) {
            throw new NoSuchElementException();
        }
        at = t[1];
        return text.substring(t[0], t[1]);
    }

    private interface Parser<T> {
        T parse(String s);
    }

    private static final Pattern INTEGER = Pattern.compile("[-+]?[0-9]+");

    private static String integer(String s) {
        if (!INTEGER.matcher(s).matches()) {
            throw new NumberFormatException(null);
        }
        return s;
    }

    private static double real(String s) {
        if (s.isEmpty() || Character.isLetter(s.charAt(s.length() - 1)) && !s.endsWith("NaN") && !s.endsWith("Infinity")) {
            throw new NumberFormatException(null);
        }
        try {
            return Double.parseDouble(s);
        } catch (NumberFormatException e) {
            throw new NumberFormatException(null);
        }
    }

    private static boolean truth(String s) {
        if (s.equalsIgnoreCase("true") || s.equalsIgnoreCase("false")) {
            return s.equalsIgnoreCase("true");
        }
        throw new NumberFormatException(null);
    }

    private <T> T read(Parser<T> parser) {
        int[] t = token();
        if (t == null) {
            throw new NoSuchElementException();
        }
        T value;
        try {
            value = parser.parse(text.substring(t[0], t[1]));
        } catch (NumberFormatException e) {
            throw e.getMessage() == null ? new InputMismatchException() : new InputMismatchException(e.getMessage());
        }
        at = t[1];
        return value;
    }

    private boolean fits(Parser<?> parser) {
        String s = peek();
        if (s == null) {
            return false;
        }
        try {
            parser.parse(s);
            return true;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    public int nextInt() {
        return read(s -> Integer.parseInt(integer(s)));
    }

    public boolean hasNextInt() {
        return fits(s -> Integer.parseInt(integer(s)));
    }

    public long nextLong() {
        return read(s -> Long.parseLong(integer(s)));
    }

    public boolean hasNextLong() {
        return fits(s -> Long.parseLong(integer(s)));
    }

    public short nextShort() {
        return read(s -> Short.parseShort(integer(s)));
    }

    public byte nextByte() {
        return read(s -> Byte.parseByte(integer(s)));
    }

    public double nextDouble() {
        return read(Scanner::real);
    }

    public boolean hasNextDouble() {
        return fits(Scanner::real);
    }

    public float nextFloat() {
        return read(s -> (float) real(s));
    }

    public boolean nextBoolean() {
        return read(Scanner::truth);
    }

    public boolean hasNextBoolean() {
        return fits(Scanner::truth);
    }

    public boolean hasNextLine() {
        open();
        return at < text.length() || more();
    }

    public String nextLine() {
        open();
        if (!hasNextLine()) {
            throw new NoSuchElementException("No line found");
        }
        int end;
        while ((end = text.indexOf("\n", at)) < 0) {
            if (!more()) {
                break;
            }
        }
        int stop = end < 0 ? text.length() : end;
        int cut = stop > at && text.charAt(stop - 1) == '\r' ? stop - 1 : stop;
        String line = text.substring(at, cut);
        at = end < 0 ? stop : end + 1;
        return line;
    }

    public Scanner useDelimiter(String pattern) {
        return useDelimiter(Pattern.compile(pattern));
    }

    public Scanner useDelimiter(Pattern pattern) {
        delimiter = pattern;
        return this;
    }

    @Override
    public void close() {
        closed = true;
        try {
            in.close();
        } catch (IOException e) {
            // nothing useful to do
        }
    }
}
