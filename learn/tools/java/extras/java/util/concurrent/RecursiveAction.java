package java.util.concurrent;

public abstract class RecursiveAction extends ForkJoinTask<Void> {
    protected abstract void compute();

    @Override
    final Void work() {
        compute();
        return null;
    }
}
