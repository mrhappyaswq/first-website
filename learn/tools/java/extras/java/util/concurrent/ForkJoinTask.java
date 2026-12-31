package java.util.concurrent;

/** Runs split-up work one piece at a time. The answers are the same as with real parallel threads. */
public abstract class ForkJoinTask<V> implements Future<V> {
    private boolean done;
    private V value;

    abstract V work();

    public final ForkJoinTask<V> fork() {
        return this;
    }

    public final V join() {
        if (!done) {
            value = work();
            done = true;
        }
        return value;
    }

    public final V invoke() {
        return join();
    }

    public static void invokeAll(ForkJoinTask<?> a, ForkJoinTask<?> b) {
        a.join();
        b.join();
    }

    @Override
    public boolean cancel(boolean mayInterruptIfRunning) {
        return false;
    }

    @Override
    public boolean isCancelled() {
        return false;
    }

    @Override
    public boolean isDone() {
        return done;
    }

    @Override
    public V get() {
        return join();
    }

    @Override
    public V get(long timeout, TimeUnit unit) {
        return join();
    }
}
