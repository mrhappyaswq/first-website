package java.util.concurrent.locks;

import java.util.concurrent.TimeUnit;

public class ReentrantReadWriteLock implements ReadWriteLock {
    private int readers;
    private Thread writer;
    private int holds;
    private final Lock read = new Side(false);
    private final Lock write = new Side(true);

    public ReentrantReadWriteLock() {
    }

    public ReentrantReadWriteLock(boolean fair) {
    }

    @Override
    public Lock readLock() {
        return read;
    }

    @Override
    public Lock writeLock() {
        return write;
    }

    private synchronized boolean enter(boolean writing) {
        Thread me = Thread.currentThread();
        if (writer != null && writer != me) {
            return false;
        }
        if (!writing) {
            readers++;
            return true;
        }
        if (readers > 0) {
            return false;
        }
        writer = me;
        holds++;
        return true;
    }

    private synchronized void leave(boolean writing) {
        if (writing) {
            if (writer != Thread.currentThread()) {
                throw new IllegalMonitorStateException();
            }
            if (--holds == 0) {
                writer = null;
            }
        } else {
            if (readers == 0) {
                throw new IllegalMonitorStateException("attempt to unlock read lock, not locked by current thread");
            }
            readers--;
        }
        notifyAll();
    }

    private final class Side implements Lock {
        private final boolean writing;

        Side(boolean writing) {
            this.writing = writing;
        }

        @Override
        public void lock() {
            try {
                lockInterruptibly();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        @Override
        public void lockInterruptibly() throws InterruptedException {
            synchronized (ReentrantReadWriteLock.this) {
                while (!enter(writing)) {
                    ReentrantReadWriteLock.this.wait();
                }
            }
        }

        @Override
        public boolean tryLock() {
            return enter(writing);
        }

        @Override
        public boolean tryLock(long time, TimeUnit unit) throws InterruptedException {
            long end = System.currentTimeMillis() + unit.toMillis(time);
            synchronized (ReentrantReadWriteLock.this) {
                while (!enter(writing)) {
                    long left = end - System.currentTimeMillis();
                    if (left <= 0) {
                        return false;
                    }
                    ReentrantReadWriteLock.this.wait(left);
                }
            }
            return true;
        }

        @Override
        public void unlock() {
            leave(writing);
        }

        @Override
        public Condition newCondition() {
            throw new UnsupportedOperationException();
        }
    }
}
