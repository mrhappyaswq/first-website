package java.util.concurrent.atomic;

import java.util.Arrays;

public class AtomicIntegerArray {
    private final int[] items;

    public AtomicIntegerArray(int length) {
        items = new int[length];
    }

    public AtomicIntegerArray(int[] array) {
        items = array.clone();
    }

    public int length() {
        return items.length;
    }

    public synchronized int get(int i) {
        return items[i];
    }

    public synchronized void set(int i, int value) {
        items[i] = value;
    }

    public synchronized int getAndSet(int i, int value) {
        int old = items[i];
        items[i] = value;
        return old;
    }

    public synchronized boolean compareAndSet(int i, int expected, int value) {
        if (items[i] != expected) {
            return false;
        }
        items[i] = value;
        return true;
    }

    public synchronized int addAndGet(int i, int delta) {
        return items[i] += delta;
    }

    public int incrementAndGet(int i) {
        return addAndGet(i, 1);
    }

    public int decrementAndGet(int i) {
        return addAndGet(i, -1);
    }

    public int getAndAdd(int i, int delta) {
        return addAndGet(i, delta) - delta;
    }

    public int getAndIncrement(int i) {
        return getAndAdd(i, 1);
    }

    @Override
    public synchronized String toString() {
        return Arrays.toString(items);
    }
}
