# Content format

Plain text files, read by `app/content.js`. After editing, run `py stamp.py` in the folder above.

## lessons.txt

    # beginner What this level is about
    == lesson-id Lesson title
    Paragraphs, "- " and "1. " lists, "| a | b |" tables, "### headings", "> " for a quotation.
    ```py            code: py c cpp java rs. Add "main" for a fragment that goes inside main();
    ...              a line with only --- separates helpers from the body of main.
    ```              Other words: norun, error (must not compile), crash (must fail while running)
    ```out           what the code above prints (```err for the error text, ```in for typed input)
    ? A quick check
    - wrong
    = right
    > why
    ! Exercise title
    What to do.
    ```start / ```solution / ```test (call => result, one per line) or ```expect (whole output)

## questions.txt

    == id | kind | level 1-3 | topic
    Question text (optional for output questions)
    ```py ... ```
    kinds: output, choice   = right answer   - wrong answer   (\n for line breaks; a line starting
                            with ! is a remark such as "!IndexError", not printed text)
           write            code has a ___ gap; = usual answer, ~ also accepted, ```out what it prints
           bug              = @3 (line to tap; @3,4 if either will do), ```fix the corrected code
           concept          only an explanation
    > explanation

## challenges.txt

    == id | level | topic | Title
    sig name(arg: type, ...) -> type      int long double bool string int[] string[] int[][] list tree
    Description
    test args => result                   JSON
    hint ...
    ```py solution ``` (one per language)
    > closing note
