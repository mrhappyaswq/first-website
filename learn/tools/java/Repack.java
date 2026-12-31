import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.teavm.compiler.bootstrap.ArchiveReader;
import org.teavm.compiler.bootstrap.tools.ArchiveBuilder;

/** Replaces classes inside TeaVM's runtime-classlib archive. Usage: Repack in.bin out.bin folderWithClasses */
public class Repack {
    public static void main(String[] args) throws IOException {
        Path folder = Path.of(args[2]);
        Map<String, byte[]> fresh = new TreeMap<>();
        try (var files = Files.walk(folder)) {
            for (Path p : (Iterable<Path>) files.filter(Files::isRegularFile)::iterator) {
                fresh.put(folder.relativize(p).toString().replace('\\', '/'), Files.readAllBytes(p));
            }
        }
        int kept = 0, replaced = 0, added = fresh.size();
        try (var in = new ArchiveReader(new FileInputStream(args[0])); var out = new ArchiveBuilder(new FileOutputStream(args[1]))) {
            for (String name; (name = in.readNext()) != null;) {
                byte[] data = in.readData();
                byte[] other = fresh.remove(name);
                if (other != null) { replaced++; data = other; } else { kept++; }
                out.append(name, data);
            }
            added -= replaced;
            for (var e : fresh.entrySet()) out.append(e.getKey(), e.getValue());
        }
        System.out.println("kept " + kept + ", replaced " + replaced + ", added " + added);
    }
}
