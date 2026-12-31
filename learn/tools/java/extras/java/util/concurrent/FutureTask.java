package java.util.concurrent;

import java.util.Objects;

public class FutureTask<V> implements RunnableFuture<V> {
    private final Callable<V> work;
    private V value;
    private Throwable problem;
    private boolean started;
    private boolean done;
    private boolean cancelled;

    public FutureTask(Callable<V> work) {
        this.work = Objects.requireNonNull(work);
    }

    public FutureTask(Runnable work, V value) {
        this(() -> {
            work.run();
            return value;
        });
    }

    @Override
    public void run() {
        synchronized (this) {
            if (started || done) {
                return;
            }
            started = true;
        }
        V result = null;
        Throwable failure = null;
        try {
            result = work.call();
        } catch (Throwable e) {
            failure = e;
        }
        synchronized (this) {
            if (!done) {
                value = result;
                problem = failure;
                done = true;
                notifyAll();
            }
        }
    }

    @Override
    public synchronized boolean cancel(boolean mayInterruptIfRunning) {
        if (done) {
            return false;
        }
        done = true;
        cancelled = true;
        notifyAll();
        return true;
    }

    @Override
    public synchronized boolean isCancelled() {
        return cancelled;
    }

    @Override
    public synchronized boolean isDone() {
        return done;
    }

    private V answer() throws ExecutionException {
        if (cancelled) {
            throw new CancellationException();
        }
        if (problem != null) {
            throw new ExecutionException(problem);
        }
        return value;
    }

    @Override
    public synchronized V get() throws InterruptedException, ExecutionException {
        while (!done) {
            wait();
        }
        return answer();
    }

    @Override
    public synchronized V get(long timeout, TimeUnit unit) throws InterruptedException, ExecutionException, TimeoutException {
        long end = System.currentTimeMillis() + unit.toMillis(timeout);
        while (!done) {
            long left = end - System.currentTimeMillis();
            if (left <= 0) {
                throw new TimeoutException();
            }
            wait(left);
        }
        return answer();
    }
}
