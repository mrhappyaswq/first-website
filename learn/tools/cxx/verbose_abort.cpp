// libc++ calls this when a check inside the standard library fails, such as v[10] on a vector with 3 elements.
#include <__config>
#include <__verbose_abort>
#include <cstdarg>
#include <cstdio>
#include <cstdlib>
#include <cstring>

_LIBCPP_BEGIN_NAMESPACE_STD
_LIBCPP_WEAK void __libcpp_verbose_abort(char const* format, ...) noexcept {
  char text[1024];
  va_list args;
  va_start(args, format);
  std::vsnprintf(text, sizeof text, format, args);
  va_end(args);
  std::fflush(stdout);
  const char* reason = std::strstr(text, "failed: ");      // "<file>:<line>: assertion <condition> failed: <reason>"
  if (std::strstr(text, "assertion ") && reason) std::fprintf(stderr, "undefined behavior: %s", reason + 8);
  else std::fputs(text, stderr);
  if (text[std::strlen(text) - 1] != '\n') std::fputc('\n', stderr);
  std::_Exit(1);
}
_LIBCPP_END_NAMESPACE_STD
