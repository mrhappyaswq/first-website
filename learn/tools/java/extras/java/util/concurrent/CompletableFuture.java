package java.util.concurrent;

import java.util.ArrayList;
import java.util.List;
import java.util.function.BiConsumer;
import java.util.function.BiFunction;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Supplier;

public class CompletableFuture<T> implements Future<T>, CompletionStage<T> {
    private static int workers;
    private T value;
    private Throwable problem;
    private boolean done;
    private final List<Runnable> next = new ArrayList<>();

    private static void start(Runnable work) {
        Thread t = new Thread(work, "ForkJoinPool.commonPool-worker-" + ++workers);
        t.setDaemon(true);
        t.start();
    }

    public static <U> CompletableFuture<U> supplyAsync(Supplier<U> supplier) {
        return supplyAsync(supplier, CompletableFuture::start);
    }

    public static <U> CompletableFuture<U> supplyAsync(Supplier<U> supplier, Executor executor) {
        CompletableFuture<U> f = new CompletableFuture<>();
        executor.execute(() -> f.settle(supplier));
        return f;
    }

    public static CompletableFuture<Void> runAsync(Runnable work) {
        return runAsync(work, CompletableFuture::start);
    }

    public static CompletableFuture<Void> runAsync(Runnable work, Executor executor) {
        return supplyAsync(() -> {
            work.run();
            return null;
        }, executor);
    }

    public static <U> CompletableFuture<U> completedFuture(U value) {
        CompletableFuture<U> f = new CompletableFuture<>();
        f.complete(value);
        return f;
    }

    public static <U> CompletableFuture<U> failedFuture(Throwable e) {
        CompletableFuture<U> f = new CompletableFuture<>();
        f.completeExceptionally(e);
        return f;
    }

    public static CompletableFuture<Void> allOf(CompletableFuture<?>... all) {
        CompletableFuture<Void> f = new CompletableFuture<>();
        if (all.length == 0) {
            f.complete(null);
        }
        int[] left = {all.length};
        Throwable[] first = new Throwable[1];
        for (CompletableFuture<?> one : all) {
            one.whenDone(() -> {
                boolean last;
                synchronized (left) {
                    if (one.problem != null && first[0] == null) {
                        first[0] = one.problem;
                    }
                    last = --left[0] == 0;
                }
                if (last) {
                    f.finish(null, first[0] == null ? null : wrap(first[0]));
                }
            });
        }
        return f;
    }

    public static CompletableFuture<Object> anyOf(CompletableFuture<?>... all) {
        CompletableFuture<Object> f = new CompletableFuture<>();
        for (CompletableFuture<?> one : all) {
            one.whenDone(() -> f.finish(one.value, one.problem == null ? null : wrap(one.problem)));
        }
        return f;
    }

    private static Throwable wrap(Throwable e) {
        return e instanceof CompletionException ? e : new CompletionException(e);
    }

    private void settle(Supplier<? extends T> supplier) {
        T result = null;
        Throwable failure = null;
        try {
            result = supplier.get();
        } catch (Throwable e) {
            failure = wrap(e);
        }
        finish(result, failure);
    }

    private boolean finish(T result, Throwable failure) {
        List<Runnable> run;
        synchronized (this) {
            if (done) {
                return false;
            }
            value = result;
            problem = failure;
            done = true;
            run = new ArrayList<>(next);
            next.clear();
            notifyAll();
        }
        for (Runnable r : run) {
            r.run();
        }
        return true;
    }

    private void whenDone(Runnable r) {
        synchronized (this) {
            if (!done) {
                next.add(r);
                return;
            }
        }
        r.run();
    }

    public boolean complete(T result) {
        return finish(result, null);
    }

    public boolean completeExceptionally(Throwable e) {
        return finish(null, e);
    }

    public <U> CompletableFuture<U> handle(BiFunction<? super T, Throwable, ? extends U> fn) {
        CompletableFuture<U> f = new CompletableFuture<>();
        whenDone(() -> f.settle(() -> fn.apply(value, problem)));
        return f;
    }

    public CompletableFuture<T> whenComplete(BiConsumer<? super T, ? super Throwable> fn) {
        CompletableFuture<T> f = new CompletableFuture<>();
        whenDone(() -> {
            Throwable own = null;
            try {
                fn.accept(value, problem);
            } catch (Throwable e) {
                own = e;
            }
            Throwable e = problem != null ? problem : own;
            f.finish(value, e == null ? null : wrap(e));
        });
        return f;
    }

    public <U> CompletableFuture<U> thenApply(Function<? super T, ? extends U> fn) {
        CompletableFuture<U> f = new CompletableFuture<>();
        whenDone(() -> {
            if (problem != null) {
                f.finish(null, wrap(problem));
            } else {
                f.settle(() -> fn.apply(value));
            }
        });
        return f;
    }

    public <U> CompletableFuture<U> thenApplyAsync(Function<? super T, ? extends U> fn) {
        return thenCompose(v -> supplyAsync(() -> fn.apply(v)));
    }

    public CompletableFuture<Void> thenAccept(Consumer<? super T> fn) {
        return thenApply(v -> {
            fn.accept(v);
            return null;
        });
    }

    public CompletableFuture<Void> thenRun(Runnable fn) {
        return thenApply(v -> {
            fn.run();
            return null;
        });
    }

    public <U> CompletableFuture<U> thenCompose(Function<? super T, ? extends CompletionStage<U>> fn) {
        CompletableFuture<U> f = new CompletableFuture<>();
        whenDone(() -> {
            if (problem != null) {
                f.finish(null, wrap(problem));
                return;
            }
            try {
                CompletableFuture<U> inner = fn.apply(value).toCompletableFuture();
                inner.whenDone(() -> f.finish(inner.value, inner.problem == null ? null : wrap(inner.problem)));
            } catch (Throwable e) {
                f.finish(null, wrap(e));
            }
        });
        return f;
    }

    public <U, V> CompletableFuture<V> thenCombine(CompletionStage<? extends U> other, BiFunction<? super T, ? super U, ? extends V> fn) {
        return thenCompose(a -> other.toCompletableFuture().<V>thenApply(b -> fn.apply(a, b)));
    }

    public CompletableFuture<T> exceptionally(Function<Throwable, ? extends T> fn) {
        CompletableFuture<T> f = new CompletableFuture<>();
        whenDone(() -> {
            if (problem == null) {
                f.finish(value, null);
            } else {
                f.settle(() -> fn.apply(problem));
            }
        });
        return f;
    }

    private synchronized void await(long millis) throws InterruptedException, TimeoutException {
        long end = System.currentTimeMillis() + millis;
        while (!done) {
            if (millis == 0) {
                wait();
            } else {
                long left = end - System.currentTimeMillis();
                if (left <= 0) {
                    throw new TimeoutException();
                }
                wait(left);
            }
        }
    }

    public T join() {
        try {
            await(0);
        } catch (InterruptedException | TimeoutException e) {
            throw new CompletionException(e);
        }
        if (problem instanceof CancellationException c) {
            throw c;
        }
        if (problem != null) {
            throw (CompletionException) wrap(problem);
        }
        return value;
    }

    private T answer() throws ExecutionException {
        if (problem instanceof CancellationException c) {
            throw c;
        }
        if (problem != null) {
            throw new ExecutionException(problem instanceof CompletionException && problem.getCause() != null ? problem.getCause() : problem);
        }
        return value;
    }

    @Override
    public T get() throws InterruptedException, ExecutionException {
        try {
            await(0);
        } catch (TimeoutException e) {
            throw new IllegalStateException(e);
        }
        return answer();
    }

    @Override
    public T get(long timeout, TimeUnit unit) throws InterruptedException, ExecutionException, TimeoutException {
        await(Math.max(1, unit.toMillis(timeout)));
        return answer();
    }

    public synchronized T getNow(T other) {
        return done ? join() : other;
    }

    @Override
    public boolean cancel(boolean mayInterruptIfRunning) {
        return completeExceptionally(new CancellationException());
    }

    @Override
    public synchronized boolean isCancelled() {
        return problem instanceof CancellationException;
    }

    @Override
    public synchronized boolean isDone() {
        return done;
    }

    public synchronized boolean isCompletedExceptionally() {
        return problem != null;
    }

    @Override
    public CompletableFuture<T> toCompletableFuture() {
        return this;
    }
}
