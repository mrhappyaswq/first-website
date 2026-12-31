package java.util.concurrent;

public class ForkJoinPool implements AutoCloseable {
    private static final ForkJoinPool COMMON = new ForkJoinPool();

    public ForkJoinPool() {
    }

    public ForkJoinPool(int parallelism) {
    }

    public static ForkJoinPool commonPool() {
        return COMMON;
    }

    public <T> T invoke(ForkJoinTask<T> task) {
        return task.join();
    }

    public <T> ForkJoinTask<T> submit(ForkJoinTask<T> task) {
        task.join();
        return task;
    }

    public void shutdown() {
    }

    @Override
    public void close() {
    }
}
