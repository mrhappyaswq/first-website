// Turns undefined behavior in C and C++ programs into a clear message, instead of a believable wrong answer.
//
// Clang's -fsanitize=undefined inserts checks that call the __ubsan_handle_* functions below. This file answers those
// calls in plain words. It also watches the heap: freeing twice, freeing a wrong pointer, writing past a block,
// and memory that was never freed. Built by build-cxx-runtime.mjs into libubcheck.a.
#include <stdarg.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

typedef struct { const char *file; uint32_t line, column; } Place;
typedef struct { uint16_t kind, info; char name[]; } Type;      // name is already in quotes, such as 'int'
typedef uintptr_t Handle;                                       // the value itself, or its address when it is wider

__attribute__((import_module("breakpoint"), import_name("note"))) void page_note(const char *text, int length);

static _Noreturn void stop(const Place *at, const char *format, ...) {
  char text[512];
  fflush(stdout);
  int n = 0;
  if (at && at->file) n = snprintf(text, sizeof text, "%s:%u:%u: ", at->file, (unsigned)at->line, (unsigned)at->column);
  n += snprintf(text + n, sizeof text - n, "undefined behavior: ");
  va_list args;
  va_start(args, format);
  n += vsnprintf(text + n, sizeof text - n, format, args);
  va_end(args);
  if (n > (int)sizeof text - 2) n = sizeof text - 2;
  text[n++] = '\n';
  write(2, text, n);
  _Exit(1);
}

static int bits(const Type *t) { return 1 << (t->info >> 1); }
static int is_signed(const Type *t) { return t->info & 1; }
static long long value(const Type *t, Handle h) {
  int b = bits(t);
  if (b > 64) return (long long)*(__int128 *)h;
  if (b == 64) return *(long long *)h;
  if (!is_signed(t)) return (long long)(h & (b == 32 ? 0xffffffffu : (1u << b) - 1));
  return (long long)((int64_t)((uint64_t)h << (64 - b)) >> (64 - b));
}

struct Overflow { Place at; const Type *type; };
static _Noreturn void overflow(struct Overflow *d, Handle a, Handle b, char op) {
  stop(&d->at, "integer overflow: %lld %c %lld does not fit in %s", value(d->type, a), op, value(d->type, b), d->type->name);
}
void __ubsan_handle_add_overflow_abort(struct Overflow *d, Handle a, Handle b) { overflow(d, a, b, '+'); }
void __ubsan_handle_sub_overflow_abort(struct Overflow *d, Handle a, Handle b) { overflow(d, a, b, '-'); }
void __ubsan_handle_mul_overflow_abort(struct Overflow *d, Handle a, Handle b) { overflow(d, a, b, '*'); }
void __ubsan_handle_negate_overflow_abort(struct Overflow *d, Handle a) {
  stop(&d->at, "integer overflow: -(%lld) does not fit in %s", value(d->type, a), d->type->name);
}
void __ubsan_handle_divrem_overflow_abort(struct Overflow *d, Handle a, Handle b) {
  if (d->type->kind == 0 && value(d->type, b) == -1) overflow(d, a, b, '/');
  stop(&d->at, "division by zero");
}

struct Shift { Place at; const Type *left, *right; };
void __ubsan_handle_shift_out_of_bounds_abort(struct Shift *d, Handle a, Handle b) {
  long long by = value(d->right, b), what = value(d->left, a);
  if (by < 0) stop(&d->at, "shifting by a negative amount (%lld)", by);
  if (by >= bits(d->left)) stop(&d->at, "shifting by %lld, but %s has only %d bits", by, d->left->name, bits(d->left));
  if (what < 0) stop(&d->at, "shifting the negative number %lld to the left", what);
  stop(&d->at, "integer overflow: %lld << %lld does not fit in %s", what, by, d->left->name);
}

struct Bounds { Place at; const Type *array, *index; };
void __ubsan_handle_out_of_bounds_abort(struct Bounds *d, Handle i) {
  stop(&d->at, "index %lld is outside the array %s", value(d->index, i), d->array->name);
}
void __ubsan_handle_local_out_of_bounds_abort(void) { stop(0, "access outside a local array"); }

struct Mismatch { Place at; const Type *type; unsigned char align, kind; };
void __ubsan_handle_type_mismatch_v1_abort(struct Mismatch *d, Handle pointer) {
  static const char *const verb[] = {"reading", "writing", "using a reference to", "using a member of", "calling a method on",
    "creating an object in", "converting", "converting", "converting", "using", "converting", "using"};
  const char *what = d->kind < 12 ? verb[d->kind] : "using";
  if (!pointer) stop(&d->at, "%s %s through a null pointer", what, d->type->name);
  if (d->align && (pointer & (((uintptr_t)1 << d->align) - 1))) stop(&d->at, "%s %s at an address that is not lined up for that type", what, d->type->name);
  stop(&d->at, "%s %s in memory that is too small or does not belong to it", what, d->type->name);
}
struct Pointer { Place at; };
void __ubsan_handle_pointer_overflow_abort(struct Pointer *d, Handle base, Handle result) {
  if (!base) stop(&d->at, "pointer arithmetic on a null pointer");
  stop(&d->at, "pointer arithmetic that leaves the valid range of addresses");
}
void __ubsan_handle_load_invalid_value_abort(struct Overflow *d, Handle v) {
  stop(&d->at, "%lld is not a valid value for %s (was the variable ever set?)", value(d->type, v), d->type->name);
}
void __ubsan_handle_builtin_unreachable(struct Pointer *d) { stop(&d->at, "the program reached code marked as unreachable"); }
void __ubsan_handle_missing_return(struct Pointer *d) { stop(&d->at, "a function that must return a value ended without a return"); }
void __ubsan_handle_vla_bound_not_positive_abort(struct Overflow *d, Handle n) { stop(&d->at, "an array cannot have %lld elements", value(d->type, n)); }
struct Argument { Place at, declared; int index; };
void __ubsan_handle_nonnull_arg_abort(struct Argument *d) { stop(&d->at, "argument %d must not be a null pointer", d->index); }
void __ubsan_handle_nonnull_return_v1_abort(struct Pointer *d, Place *at) { stop(at, "this function must not return a null pointer"); }
struct Cast { Place at; const Type *from, *to; };
void __ubsan_handle_float_cast_overflow_abort(struct Cast *d, Handle v) { stop(&d->at, "this floating-point number does not fit in %s", d->to->name); }
void __ubsan_handle_invalid_builtin_abort(struct Pointer *d) { stop(&d->at, "a compiler builtin was called with 0"); }
void __ubsan_handle_function_type_mismatch_abort(struct Overflow *d, Handle f) { stop(&d->at, "calling a function through a pointer of the wrong type %s", d->type->name); }
void __ubsan_handle_alignment_assumption_abort(struct Pointer *d, Handle p, Handle a, Handle o) { stop(&d->at, "a pointer is not lined up the way the code promised"); }

// Starts main(int argc, char **argv) without allocating memory, so the leak report below stays honest.
int __main_argc_argv(int argc, char **argv);
__attribute__((weak)) int __main_void(void) {
  static char name[] = "program";
  static char *argv[] = {name, 0};
  return __main_argc_argv(1, argv);
}

// ---- Heap. Each block gets a header in front and a few guard bytes behind it.
void *__real_malloc(size_t n);
void __real_free(void *p);
typedef struct Block { uint32_t size; struct Block *next, *previous; void *start; uint32_t unused[3], state; } Block;     // 32 bytes on wasm32
enum { LIVE = 0x4c495645, FREED = 0x46524545, GUARD = 8, OLD_LIMIT = 1 << 20 };
static Block *blocks, *old_first, *old_last;
static size_t old_bytes;
static int counting;

static void check_guard(const Block *b, const char *when) {
  const unsigned char *end = (const unsigned char *)(b + 1) + b->size;
  for (int i = 0; i < GUARD; i++) if (end[i] != 0xa5) stop(0, "the program wrote past the end of a %u-byte block from malloc() or new (noticed %s)", (unsigned)b->size, when);
}
static void *allocate(size_t n, size_t align) {
  if (n > 0x7fff0000u || align > 65536) return 0;
  char *raw = __real_malloc(sizeof(Block) + n + GUARD + (align > 16 ? align : 0));
  if (!raw) return 0;
  uintptr_t data = (uintptr_t)raw + sizeof(Block);
  if (align > 16) data = (data + align - 1) & ~(uintptr_t)(align - 1);
  Block *b = (Block *)data - 1;
  b->start = raw; b->state = LIVE; b->size = n; b->previous = 0; b->next = blocks;
  if (blocks) blocks->previous = b;
  blocks = b;
  memset(b + 1, 0xcd, n);                       // fresh memory is not zero, so forgetting to set it shows
  memset((char *)(b + 1) + n, 0xa5, GUARD);
  return b + 1;
}
void *__wrap_malloc(size_t n) { return allocate(n, 0); }
void *__wrap_aligned_alloc(size_t align, size_t n) { return allocate(n, align); }
void __wrap_free(void *p) {
  if (!p) return;
  Block *b = (Block *)p - 1;
  if ((uintptr_t)p % 8 || (b->state != LIVE && b->state != FREED)) stop(0, "free() or delete was given a pointer that did not come from malloc() or new");
  if (b->state == FREED) stop(0, "the same block was freed twice");
  check_guard(b, "when it was freed");
  if (b->previous) b->previous->next = b->next; else blocks = b->next;
  if (b->next) b->next->previous = b->previous;
  b->state = FREED;
  memset(p, 0xdd, b->size);                     // old values disappear, so using freed memory shows
  b->next = 0;
  if (old_last) old_last->next = b; else old_first = b;
  old_last = b; old_bytes += b->size + sizeof(Block);
  while (old_bytes > OLD_LIMIT && old_first != old_last) {
    Block *gone = old_first; old_first = gone->next; old_bytes -= gone->size + sizeof(Block);
    gone->state = 0; __real_free(gone->start);
  }
}
void *__wrap_calloc(size_t n, size_t each) {
  if (each && n > 0x7fffff00u / each) return 0;
  void *p = __wrap_malloc(n * each);
  if (p) memset(p, 0, n * each);
  return p;
}
void *__wrap_realloc(void *p, size_t n) {
  if (!p) return __wrap_malloc(n);
  Block *b = (Block *)p - 1;
  if (b->state == FREED) stop(0, "realloc() was given a block that is already freed");
  if (b->state != LIVE) stop(0, "realloc() was given a pointer that did not come from malloc()");
  void *q = __wrap_malloc(n);
  if (!q) return 0;
  memcpy(q, p, b->size < n ? b->size : n);
  __wrap_free(p);
  return q;
}
static void leaks(void) {
  unsigned n = 0, total = 0;
  for (Block *b = blocks; b; b = b->next) {
    check_guard(b, "at the end of the program");
    if (b->state == LIVE && counting) { n++; total += b->size; }
  }
  if (!n) return;
  char text[160];
  int length = snprintf(text, sizeof text, "Memory leak: %u block%s (%u bytes) %s never freed.\n", n, n == 1 ? "" : "s", total, n == 1 ? "was" : "were");
  page_note(text, length);
}
int page_checks;                                // clang.js asks the linker for this name, so that this file is always included
__attribute__((constructor(101))) static void first(void) {
  atexit(leaks);                                // registered first, so it runs last
  setvbuf(stdout, 0, _IONBF, 0);                // a prompt without a newline shows before the program waits for input
}
__attribute__((constructor(65535))) static void last(void) { counting = 1; for (Block *b = blocks; b; b = b->next) b->state = LIVE; blocks = 0; }
