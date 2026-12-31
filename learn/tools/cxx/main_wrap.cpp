// Runs main() and explains an exception that nobody caught.
#include <cstdio>
#include <cstdlib>
#include <cxxabi.h>
#include <exception>
#include <typeinfo>
#include <unistd.h>

extern "C" int __real___main_void();

static void say(const std::type_info* type, const char* what) {
  char text[600];
  int status = 0;
  char* name = type ? abi::__cxa_demangle(type->name(), nullptr, nullptr, &status) : nullptr;
  const char* shown = name ? name : type ? type->name() : "unknown type";
  int n = what ? std::snprintf(text, sizeof text, "The program ended because nobody caught an exception: %s: %s\n", shown, what)
               : std::snprintf(text, sizeof text, "The program ended because nobody caught an exception of type %s\n", shown);
  std::fflush(stdout);
  write(2, text, n < (int)sizeof text ? n : sizeof text - 1);
  std::_Exit(134);
}
extern "C" int __wrap___main_void() {
  try { return __real___main_void(); }
  catch (const std::exception& e) { say(&typeid(e), e.what()); }
  catch (...) { say(abi::__cxa_current_exception_type(), nullptr); }
  return 134;
}
