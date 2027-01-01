// Written by tools/pack_vendor.py
export const DIRS = {"python": "vendor/pyodide-314.0.8/", "clang": "vendor/clang-22.1/", "java": "vendor/java-0.17/"};
export const PACKS = {
 "python": {
  "name": "Python",
  "size": 7466276,
  "files": [
   {
    "path": "vendor/pyodide-314.0.8/pyodide.asm.wasm.bin",
    "size": 3533632,
    "v": "3a3c87d1"
   },
   {
    "path": "vendor/pyodide-314.0.8/pyodide.mjs",
    "size": 17758,
    "v": "1bb8cc14"
   },
   {
    "path": "vendor/pyodide-314.0.8/pyodide.asm.mjs",
    "size": 1250259,
    "v": "22514b8b"
   },
   {
    "path": "vendor/pyodide-314.0.8/python_stdlib.zip",
    "size": 2545550,
    "v": "2bd3394a"
   },
   {
    "path": "vendor/pyodide-314.0.8/pyodide-lock.json",
    "size": 119077,
    "v": "5dc2fc11"
   }
  ]
 },
 "clang": {
  "name": "C and C++",
  "size": 43747262,
  "files": [
   {
    "path": "vendor/clang-22.1/llvm.js",
    "size": 253904,
    "v": "c5d57d21"
   },
   {
    "path": "vendor/clang-22.1/llvm.bin",
    "size": 22504391,
    "v": "989481c5"
   },
   {
    "path": "vendor/clang-22.1/llvm-small.bin",
    "size": 15662,
    "v": "157df68f"
   },
   {
    "path": "vendor/clang-22.1/sysroot.bin",
    "size": 2244420,
    "v": "b4ed0622"
   },
   {
    "path": "vendor/clang-22.1/std.bin",
    "size": 18728885,
    "v": "78c0f045"
   }
  ]
 },
 "java": {
  "name": "Java",
  "size": 4615191,
  "files": [
   {
    "path": "vendor/java-0.17/compiler.bin",
    "size": 1832837,
    "v": "0b2c6c4a"
   },
   {
    "path": "vendor/java-0.17/runtime.js",
    "size": 17549,
    "v": "82975b5e"
   },
   {
    "path": "vendor/java-0.17/sdk.bin",
    "size": 254798,
    "v": "66109cfc"
   },
   {
    "path": "vendor/java-0.17/classlib.bin",
    "size": 2510007,
    "v": "0a50c88e"
   }
  ]
 }
};
