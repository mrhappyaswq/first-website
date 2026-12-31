package java.util;

public final class StringJoiner {
    private final String prefix;
    private final String delimiter;
    private final String suffix;
    private final List<String> parts = new ArrayList<>();
    private String empty;

    public StringJoiner(CharSequence delimiter) {
        this(delimiter, "", "");
    }

    public StringJoiner(CharSequence delimiter, CharSequence prefix, CharSequence suffix) {
        this.delimiter = Objects.requireNonNull(delimiter, "The delimiter must not be null").toString();
        this.prefix = Objects.requireNonNull(prefix, "The prefix must not be null").toString();
        this.suffix = Objects.requireNonNull(suffix, "The suffix must not be null").toString();
    }

    public StringJoiner setEmptyValue(CharSequence value) {
        empty = Objects.requireNonNull(value, "The empty value must not be null").toString();
        return this;
    }

    public StringJoiner add(CharSequence part) {
        parts.add(String.valueOf(part));
        return this;
    }

    public StringJoiner merge(StringJoiner other) {
        if (!other.parts.isEmpty()) {
            parts.add(String.join(other.delimiter, other.parts));
        }
        return this;
    }

    public int length() {
        return toString().length();
    }

    @Override
    public String toString() {
        return parts.isEmpty() && empty != null ? empty : prefix + String.join(delimiter, parts) + suffix;
    }
}
