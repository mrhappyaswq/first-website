package java.util.concurrent.locks;

import java.util.concurrent.TimeUnit;

public class ReentrantLock implements Lock {
    private Thread owner;
    private int holds;

    public ReentrantLock() {
    }

    public ReentrantLock(boolean fair) {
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
    public synchronized void lockInterruptibly() throws InterruptedException {
        while (!tryLock()) {
            wait();
        }
    }

    @Override
    public synchronized boolean tryLock() {
        Thread me = Thread.currentThread();
        if (owner != null && owner != me) {
            return false;
        }
        owner = me;
        holds++;
        return true;
    }

    @Override
    public synchronized boolean tryLock(long time, TimeUnit unit) throws InterruptedException {
        long end = System.currentTimeMillis() + unit.toMillis(time);
        while (!tryLock()) {
            long left = end - System.currentTimeMillis();
            if (left <= 0) {
                return false;
            }
            wait(left);
        }
        return true;
    }

    @Override
    public synchronized void unlock() {
        if (owner != Thread.currentThread()) {
            throw new IllegalMonitorStateException();
        }
        if (--holds == 0) {
            owner = null;
            notifyAll();
        }
    }

    public synchronized boolean isLocked() {
        return owner != null;
    }

    public synchronized boolean isHeldByCurrentThread() {
        return owner == Thread.currentThread();
    }

    public synchronized int getHoldCount() {
        return isHeldByCurrentThread() ? holds : 0;
    }

    @Override
    public Condition newCondition() {
        return new Waiting();
    }

    private final class Waiting implements Condition {
        private int turn;       // goes up with every signal

        @Override
        public void await() throws InterruptedException {
            await(0, null);
        }

        @Override
        public boolean await(long time, TimeUnit unit) throws InterruptedException {
            if (!isHeldByCurrentThread()) {
                throw new IllegalMonitorStateException();
            }
            int saved;
            boolean signalled = true;
            synchronized (this) {
                synchronized (ReentrantLock.this) {
                    saved = holds;
                    holds = 1;
                    unlock();
                }
                int seen = turn;
                long end = unit == null ? Long.MAX_VALUE : System.currentTimeMillis() + unit.toMillis(time);
                while (seen == turn) {
                    long left = end - System.currentTimeMillis();
                    if (left <= 0) {
                        signalled = false;
                        break;
                    }
                    wait(unit == null ? 0 : left);
                }
            }
            lock();
            holds = saved;
            return signalled;
        }

        @Override
        public synchronized void signal() {
            signalAll();
        }

        @Override
        public synchronized void signalAll() {
            if (!isHeldByCurrentThread()) {
                throw new IllegalMonitorStateException();
            }
            turn++;
            notifyAll();
        }
    }
}
