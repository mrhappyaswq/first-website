// Everything the app needs to know about each language, in one place.
export const LANGS = {
  python: {
    name: 'Python', badge: 'Py', ext: 'py', exts: ['py'], packs: ['python'], engine: 'python', main: 'main.py',
    hello: 'name = "world"\nprint(f"Hello, {name}!")\n',
    notes: ['Runs Python 3.14 on this phone, with the standard library.', 'Threads, sockets and pip packages are not available here. asyncio works.'],
  },
  java: {
    name: 'Java', badge: 'Ja', ext: 'java', exts: ['java'], packs: ['java'], engine: 'java', main: 'Main.java',
    hello: 'public class Main {\n  public static void main(String[] args) {\n    String name = "world";\n    System.out.println("Hello, " + name + "!");\n  }\n}\n',
    notes: ['Compiles Java 25 code on this phone.', 'Threads work, but they take turns instead of running at the same moment.', 'Error reports show the line where it went wrong, but not the whole call chain. A few rarely used library classes are missing.'],
  },
  cpp: {
    name: 'C++', badge: 'C++', ext: 'cpp', exts: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], packs: ['clang', 'cpp'], engine: 'clang', main: 'main.cpp',
    hello: '#include <iostream>\n#include <string>\n\nint main() {\n  std::string name = "world";\n  std::cout << "Hello, " << name << "!\\n";\n}\n',
    notes: ['Compiles C++20 on this phone with Clang.', 'Undefined behavior, such as a bad index or integer overflow, stops the program and is explained.', 'Pointers and long are 4 bytes here. On most computers they are 8.', 'Threads (std::thread) are not available.'],
  },
  c: {
    name: 'C', badge: 'C', ext: 'c', exts: ['c', 'h'], packs: ['clang'], engine: 'clang', main: 'main.c',
    hello: '#include <stdio.h>\n\nint main(void) {\n  const char *name = "world";\n  printf("Hello, %s!\\n", name);\n  return 0;\n}\n',
    notes: ['Compiles C17 on this phone with Clang.', 'Undefined behavior, such as a bad index or integer overflow, stops the program and is explained. Memory leaks are reported at the end.', 'Pointers and long are 4 bytes here. On most computers they are 8.'],
  },
  rust: {
    name: 'Rust', badge: 'Rs', ext: 'rs', exts: ['rs'], packs: [], engine: 'rust', main: 'main.rs', online: true,
    hello: 'fn main() {\n    let name = "world";\n    println!("Hello, {name}!");\n}\n',
    notes: ['Needs internet. Your code is sent to the Rust Playground only when you press Run or Check.', 'The Rust Playground does not accept program input.'],
  },
};
export const ORDER = ['python', 'java', 'cpp', 'c', 'rust'];

// Downloads, one row per pack. C++ adds its own library on top of the C compiler.
export const PACKS = {
  python: { name: 'Python', langs: ['python'] },
  java: { name: 'Java', langs: ['java'] },
  clang: { name: 'C', langs: ['c', 'cpp'] },
  cpp: { name: 'C++', langs: ['cpp'], needs: ['clang'] },
};

export const langOf = filename => {
  const ext = filename.split('.').pop().toLowerCase();
  return ORDER.find(id => LANGS[id].exts.includes(ext)) ?? null;
};
