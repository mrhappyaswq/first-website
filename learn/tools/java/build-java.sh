#!/bin/bash
# Builds the on-device Java compiler (teavm-javac) from source, with better error messages and a few extra classes.
#
# Usage: build-java.sh <teavm-javac checkout> <teavm checkout, tag 0.17.0> <openjdk/jdk25u checkout> <work folder>
# Needs JDK 25 (JAVA_HOME), python3 and access to Maven Central and the Gradle plugin portal.
# The finished files land in <work folder>/dist. Then run: node ../build-runtimes.mjs java <work folder>/dist
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); javac_src=$1; teavm_src=$2; jdk_src=$3; work=$4
mkdir -p "$work"; rm -rf "$work/patched" "$work/classes" "$work/dist"
python3 "$here/patch-teavm.py" "$teavm_src" "$work/patched"

# 1. The compiler itself. teavm.org's own Maven repository is not needed for a release version.
if [ ! -d "$work/src" ]; then
  cp -r "$javac_src" "$work/src"
  python3 - "$work/src" "$jdk_src" <<'PY'
import re, sys
from pathlib import Path
src, jdk = Path(sys.argv[1]), sys.argv[2]
p = src / 'settings.gradle'
t = re.sub(r'\n\s*maven \{ url = uri\("https://teavm.org/maven/repository"\) \}', '', p.read_text()).replace('include "ui"', '')
p.write_text(t)
p = src / 'javac/build.gradle'; t = p.read_text()
a, b = t.index('def downloadJDK'), t.index('def baseJDKDir')
t = t[:a] + f'''def unpackJDK = tasks.register("unpackJDK", Sync) {{
    from("{jdk}") {{
        exclude ".git/**", ".git", "**/module-info.java"
        into "jdk25u-${{revision}}"
    }}
    into layout.buildDirectory.dir("jdk")
}}

''' + t[b:]
p.write_text(t.replace('    alias libs.plugins.download\n', ''))
p = src / 'compiler/src/main/java/org/teavm/javac/TeaVMDiagnostic.java'; t = p.read_text()
assert 'return problem.getText();' in t          # it fills in the class names, then returns the text without them
p.write_text(t.replace('return problem.getText();', 'return message;'))
p = src / 'compiler/src/main/java/org/teavm/javac/Compiler.java'; t = p.read_text()
at = t.index('    @JSExport\n    public String[] detectMainClasses()')
p.write_text(t[:at] + '''    @JSExport
    public void trackLines(String skip) {
        for (var file : outputFiles.values()) {
            if (file.path.endsWith(".class") && !file.path.matches(skip)) {
                file.data = LineTracker.apply(file.data);
            }
        }
    }

''' + t[at:])
p = src / 'compiler/build.gradle'; t = p.read_text()
t = t.replace('dependencies {\n', '''configurations.runtimeClasspath {
    exclude group: "org.teavm", module: "teavm-core"
}

dependencies {
    runtimeOnly files("teavm-core-patched.jar")
    for (part in ["interop", "metaprogramming-api", "extension-apis", "extension-spi", "relocated-libs-asm-commons",
            "relocated-libs-asm-util", "relocated-libs-hppc", "relocated-libs-rhino"]) {
        runtimeOnly "org.teavm:teavm-" + part + ":0.17.0"
    }
''', 1)
p.write_text(t)
PY
fi
cp "$here/compiler/LineTracker.java" "$work/src/compiler/src/main/java/org/teavm/javac/"
# TeaVM's own files are swapped inside a copy of its jar, because the build looks in the jar first.
cache=${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2
patch_core() {
  local jars core; jars=$(find "$cache" -name 'teavm-*-0.17.0.jar' | tr '\n' ':'); core=$(find "$cache" -name 'teavm-core-0.17.0.jar' | head -1)
  [ -n "$core" ] || return 1
  rm -rf "$work/classes/core"; mkdir -p "$work/classes/core"
  javac -nowarn -XDstringConcat=inline -g:none --release 17 -cp "$jars" -d "$work/classes/core" $(find "$work/patched/core" -name '*.java')
  cp "$core" "$work/src/compiler/teavm-core-patched.jar"
  (cd "$work/classes/core" && zip -qr "$work/src/compiler/teavm-core-patched.jar" org)
}
patch_core || touch "$work/src/compiler/teavm-core-patched.jar"        # first run: the jars are not downloaded yet
# Maven Central answers 429 when asked for too much at once, so go slowly and try again.
for try in 1 2 3 4 5 6 7 8; do
  patch_core || true
  if (cd "$work/src" && ./gradlew :compiler:createDist --no-daemon --max-workers=2 --console=plain) > "$work/gradle.log" 2>&1; then break; fi
  grep -q 429 "$work/gradle.log" || { tail -40 "$work/gradle.log"; exit 1; }
  sleep 45
done
mkdir -p "$work/dist"; unzip -qo "$work/src/compiler/build/distributions/dist.zip" -d "$work/dist"

# 2. The patched library classes and the extra classes.
jars=$(find "$cache" -name 'teavm-*-0.17.0.jar' -o -name 'asm-9*.jar' | tr '\n' ':')
mkdir -p "$work/classes/lib" "$work/classes/extras" "$work/classes/tool"
javac -nowarn -XDstringConcat=inline -g:none --release 17 -cp "$jars" -d "$work/classes/lib" \
  $(find "$work/patched/classlib" -name '*.java') "$work/patched/core/org/teavm/backend/wasm/runtime/WasmGCSupport.java"
javac -nowarn -XDstringConcat=inline -g:none --patch-module java.base="$here/extras" -d "$work/classes/extras" $(find "$here/extras" -name '*.java')
javac -cp "$jars" -d "$work/classes/tool" "$here/Repack.java"
mv "$work/dist/runtime-classlib-teavm.bin" "$work/runtime-original.bin"
java -cp "$work/classes/tool:$jars" Repack "$work/runtime-original.bin" "$work/dist/runtime-classlib-teavm.bin" "$work/classes/lib"

# 3. The class list javac sees: TeaVM's library, the patched classes and the extras.
main=$work/src/compiler/build/classes/java/main; emu=$work/src/compiler/build/classes/java/classlibEmu
inputs=(); for n in teavm-classlib teavm-jso teavm-jso-apis; do inputs+=("$(find "$cache" -name "$n-0.17.0.jar" | head -1)"); done
mkdir -p "$work/classes/thread" && (cd "$work/classes/lib" && cp --parents org/teavm/classlib/java/lang/TThread*.class org/teavm/classlib/java/util/TMissingFormatArgumentException.class org/teavm/classlib/java/lang/TIllegalThreadStateException.class "$work/classes/thread/")
java -cp "$main:$work/src/javac/build/classes/java/main:$jars" org.teavm.javac.StdlibConverter "$work/dist/compile-classlib-teavm.bin" \
  "${inputs[@]}" "$emu" "$work/classes/thread" "$work/classes/extras"
(cd "$work/classes/extras" && rm -f "$work/dist/extras.jar" && zip -qrX "$work/dist/extras.jar" java)
rm -f "$work"/dist/worker-client.* "$work"/dist/*.map
ls -la "$work/dist"
