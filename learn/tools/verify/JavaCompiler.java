import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import javax.tools.*;

/** Keeps one warm javac running, because starting it hundreds of times is slow. Reads folder names, answers "ok|error <base64 messages>". */
public class JavaCompiler {
    public static void main(String[] args) throws Exception {
        var javac = ToolProvider.getSystemJavaCompiler();
        var in = new BufferedReader(new InputStreamReader(System.in));
        for (String dir; (dir = in.readLine()) != null;) {
            var log = new StringWriter();
            boolean ok;
            try (var files = javac.getStandardFileManager(null, null, null); var list = Files.list(Path.of(dir))) {
                var sources = list.filter(p -> p.toString().endsWith(".java")).map(Path::toFile).toList();
                ok = javac.getTask(log, files, null, List.of("-d", dir, "-Xlint:all,-serial,-processing,-options,-this-escape", "-Xdiags:compact"), null, files.getJavaFileObjectsFromFiles(sources)).call();
            }
            System.out.println((ok ? "ok " : "error ") + Base64.getEncoder().encodeToString(log.toString().replace(dir + "/", "").getBytes(StandardCharsets.UTF_8)));
        }
    }
}
