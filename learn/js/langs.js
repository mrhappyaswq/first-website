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
    notes: ['Compiles Java 25 code on this phone.', 'Some built-in error messages are shorter than on a computer, and stack traces have no line numbers.'],
  },
  cpp: {
    name: 'C++', badge: 'C++', ext: 'cpp', exts: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], packs: ['clang', 'cpp'], engine: 'clang', main: 'main.cpp',
    hello: '#include <iostream>\n#include <string>\n\nint main() {\n  std::string name = "world";\n  std::cout << "Hello, " << name << "!\\n";\n}\n',
    notes: ['Compiles C++20 on this phone with Clang.', 'Pointers are 4 bytes here, not 8. Threads are not available.'],
  },
  c: {
    name: 'C', badge: 'C', ext: 'c', exts: ['c', 'h'], packs: ['clang'], engine: 'clang', main: 'main.c',
    hello: '#include <stdio.h>\n\nint main(void) {\n  const char *name = "world";\n  printf("Hello, %s!\\n", name);\n  return 0;\n}\n',
    notes: ['Compiles C17 on this phone with Clang.', 'Pointers are 4 bytes here, not 8. Reading through a bad pointer may not crash like it does on a computer.'],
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
