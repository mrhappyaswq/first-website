# Dry Run

One app for learning to program: lessons, interview questions, coding challenges and a
code editor for Python, C, C++, Java and Rust. It is a plain website. There is nothing to
build and no server: copy the files somewhere and open them.

## Put it on your site (GitHub Pages)

1. Copy everything in this folder into the repository that holds your website. It can sit at
   the top, or in a folder of its own such as `learn/`. All paths are relative, so both work.
2. Commit and push. The app is about 58 MB, and the largest file is 23 MB, so GitHub takes
   it without Git LFS.
3. Open the page, for example `https://your-domain/learn/`. It has to be `https`, which
   GitHub Pages gives you under Settings, Pages, Enforce HTTPS.

## Put it on your iPhone

1. Open the page in Safari, tap Share, then Add to Home Screen.
2. Open Dry Run from the Home Screen while you are online. It saves the lessons and
   questions by itself, and may reload once.
3. Go to Settings and download the languages you want: Python (7.5 MB), C and C++ (44 MB)
   and Java (4.6 MB). From then on they run without a connection.

It needs iOS 18.4 or later to run code. Progress lives on the phone. Use Settings, Save a
backup, before you change phones or delete the app.

## What runs where

| Language | How | Offline |
| --- | --- | --- |
| Python 3.14 | Pyodide | yes |
| C (C17) and C++ (C++23) | Clang 22 | yes |
| Java | OpenJDK's javac and TeaVM | yes |
| Rust | the public Rust Playground, which gets your code when you press Run | no |

Limits worth knowing:

- C and C++ are compiled for 32-bit WebAssembly: pointers and `long` have 4 bytes, and there
  are no threads.
- Python threads can't start.
- The Java library is smaller than a full JDK. The everyday classes are there, including
  collections, streams, `Scanner`, `String.format` and most of `java.util.concurrent`.
- Programs can't reach the network, and each run starts with only the project's own files.

## Change the lessons and questions

The texts are in `content/`, one folder per language. `content/README.md` explains the format.
After any change, run `py stamp.py` in this folder (on a Mac, `python3 stamp.py`). It updates
`sw.js`, and that is how installed copies notice that there is something new. They fetch the
update in the background and switch to it the next time the app starts.
