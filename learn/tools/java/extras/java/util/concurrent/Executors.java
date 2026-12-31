package java.util.concurrent;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

public final class Executors {
    private static int pools;

    private Executors() {
    }

    public static ExecutorService newFixedThreadPool(int threads) {
        return new Pool(threads, named());
    }

    public static ExecutorService newFixedThreadPool(int threads, ThreadFactory factory) {
        return new Pool(threads, factory);
    }

    public static ExecutorService newSingleThreadExecutor() {
        return new Pool(1, named());
    }

    public static ExecutorService newCachedThreadPool() {
        return new Pool(Integer.MAX_VALUE, named());
    }

    public static ExecutorService newWorkStealingPool() {
        return new Pool(4, named());
    }

    public static ExecutorService newVirtualThreadPerTaskExecutor() {
        return new Pool(Integer.MAX_VALUE, r -> new Thread(r, ""));
    }

    public static ThreadFactory defaultThreadFactory() {
        return named();
    }

    private static synchronized ThreadFactory named() {
        String prefix = "pool-" + ++pools + "-thread-";
        int[] n = new int[1];
        return r -> new Thread(r, prefix + ++n[0]);
    }

    private static final class Pool implements ExecutorService {
        private final int size;
        private final ThreadFactory factory;
        private final Deque<Runnable> queue = new ArrayDeque<>();
        private int workers;
        private int idle;
        private boolean closing;

        Pool(int size, ThreadFactory factory) {
            if (size <= 0) {
                throw new IllegalArgumentException();
            }
            this.size = size;
            this.factory = factory;
        }

        @Override
        public synchronized void execute(Runnable task) {
            if (task == null) {
                throw new NullPointerException();
            }
            if (closing) {
                throw new RejectedExecutionException("The pool has been shut down, so it does not take new tasks");
            }
            queue.add(task);
            if (workers < size && (size != Integer.MAX_VALUE || idle < queue.size())) {
                workers++;
                factory.newThread(this::work).start();
            } else {
                notify();
            }
        }

        private void work() {
            while (true) {
                Runnable task;
                synchronized (this) {
                    while (queue.isEmpty()) {
                        if (closing) {
                            workers--;
                            notifyAll();
                            return;
                        }
                        idle++;
                        try {
                            wait();
                        } catch (InterruptedException e) {
                            // woken to check whether the pool is closing
                        } finally {
                            idle--;
                        }
                    }
                    task = queue.poll();
                }
                try {
                    task.run();
                } catch (Throwable e) {
                    System.err.print("Exception in thread \"" + Thread.currentThread().getName() + "\" ");
                    e.printStackTrace();
                }
            }
        }

        @Override
        public synchronized void shutdown() {
            closing = true;
            notifyAll();
        }

        @Override
        public synchronized List<Runnable> shutdownNow() {
            List<Runnable> left = new ArrayList<>(queue);
            queue.clear();
            shutdown();
            return left;
        }

        @Override
        public synchronized boolean isShutdown() {
            return closing;
        }

        @Override
        public synchronized boolean isTerminated() {
            return closing && workers == 0;
        }

        @Override
        public synchronized boolean awaitTermination(long timeout, TimeUnit unit) throws InterruptedException {
            long end = System.currentTimeMillis() + unit.toMillis(timeout);
            while (!(closing && workers == 0)) {
                long left = end - System.currentTimeMillis();
                if (left <= 0) {
                    return false;
                }
                wait(Math.min(left, 60_000));
            }
            return true;
        }
    }
}
