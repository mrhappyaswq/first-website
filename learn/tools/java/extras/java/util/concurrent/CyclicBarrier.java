package java.util.concurrent;

public class CyclicBarrier {
    private final int parties;
    private final Runnable action;
    private int waiting;
    private int round;

    public CyclicBarrier(int parties) {
        this(parties, null);
    }

    public CyclicBarrier(int parties, Runnable action) {
        if (parties <= 0) {
            throw new IllegalArgumentException();
        }
        this.parties = parties;
        this.action = action;
    }

    public int getParties() {
        return parties;
    }

    public synchronized int await() throws InterruptedException, BrokenBarrierException {
        int mine = round;
        int index = parties - ++waiting;
        if (index == 0) {
            if (action != null) {
                action.run();
            }
            waiting = 0;
            round++;
            notifyAll();
            return 0;
        }
        while (mine == round) {
            wait();
        }
        return index;
    }
}
