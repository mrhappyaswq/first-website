// Packs the Java compiler. Source: the dist folder made by java/build-java.sh.
import path from 'node:path';
export default ([dist], { put, pack, read }) => {
  const from = name => read(dist, name);
  pack('java', '25-0.17.0-1', [
    put('java/compiler.wasm', from('compiler.wasm'), true),
    put('java/compiler.wasm-runtime.js', from('compiler.wasm-runtime.js')),
    put('java/compile-classlib-teavm.bin', from('compile-classlib-teavm.bin')),
    put('java/runtime-classlib-teavm.bin', from('runtime-classlib-teavm.bin')),
    put('java/extras.jar', from('extras.jar')),
  ]);
};
