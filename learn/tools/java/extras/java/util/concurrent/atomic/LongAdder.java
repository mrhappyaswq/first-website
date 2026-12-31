package java.util.concurrent.atomic;

public class LongAdder extends Number {
    private long total;

    public synchronized void add(long x) {
        total += x;
    }

    public void increment() {
        add(1);
    }

    public void decrement() {
        add(-1);
    }

    public synchronized long sum() {
        return total;
    }

    public synchronized void reset() {
        total = 0;
    }

    @Override
    public int intValue() {
        return (int) sum();
    }

    @Override
    public long longValue() {
        return sum();
    }

    @Override
    public float floatValue() {
        return sum();
    }

    @Override
    public double doubleValue() {
        return sum();
    }

    @Override
    public String toString() {
        return Long.toString(sum());
    }
}
