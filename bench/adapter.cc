// Test-only platform bridge for Chromium's original entity parser/search.
// Staged includes keep their original license headers. See licenses/Blink.txt.
// This is neither a browser nor a dependency of any Blood package.
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <functional>
#include <optional>
#include <span>
#include <string>
#include <string_view>
#include <vector>

using UChar = char16_t;
using UChar32 = int32_t;
using LChar = char;
constexpr UChar32 UCHAR_MAX_VALUE = 0x10ffff;
constexpr bool U_IS_BMP(UChar32 c) { return static_cast<unsigned>(c) < 0x10000; }
constexpr UChar U16_LEAD(UChar32 c) { return ((c - 0x10000) >> 10) + 0xd800; }
constexpr UChar U16_TRAIL(UChar32 c) { return (c & 0x3ff) + 0xdc00; }
constexpr bool IsAsciiAlpha(UChar c) {
  return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
}
constexpr bool IsAsciiDigit(UChar c) { return c >= '0' && c <= '9'; }
constexpr bool IsAsciiAlphanumeric(UChar c) { return IsAsciiAlpha(c) || IsAsciiDigit(c); }
constexpr bool IsAsciiHexDigit(UChar c) {
  return IsAsciiDigit(c) || ((c | 32) >= 'a' && (c | 32) <= 'f');
}
constexpr int ToAsciiHexValue(UChar c) {
  return IsAsciiDigit(c) ? c - '0' : (c | 32) - 'a' + 10;
}
namespace base { template<class T> using span = std::span<T>; }
#define CORE_EXPORT
#define STACK_ALLOCATED()
#define STATIC_ONLY(t)
#define DISALLOW_NEW()
#define CHECK(x) do { if (!(x)) std::abort(); } while (false)
#define DCHECK(x) assert(x)
#define DCHECK_EQ(x,y) assert((x) == (y))

// Only the small-vector operations used by ConsumedCharacterBuffer.
template<class T, size_t N>
class Vector {
  T local_[N];
  std::vector<T> overflow_;
  size_t used_ = 0;
 public:
  void push_back(T c) {
    if (used_ < N) local_[used_] = c;
    else overflow_.push_back(c);
    ++used_;
  }
  T operator[](size_t i) const { return i < N ? local_[i] : overflow_[i-N]; }
  size_t size() const { return used_; }
  void clear() { used_ = 0; overflow_.clear(); }
};

// A contiguous input only needs to rewind when Blink would prepend a
// previously consumed string. Ampersands and reference names are ASCII.
// Any non-ASCII bytes pass through unchanged. A final NUL acts as the EOF
// marker that the stream parser needs for a terminal semicolonless name.
class String {
 public:
  size_t length;
  template<class T, size_t N> explicit String(const Vector<T,N>& v) : length(v.size()) {}
};
class SegmentedString {
  std::string_view input_;
  size_t pos_ = 0;
  size_t length_ = 0;
 public:
  enum class PrependType { kUnconsume };
  explicit SegmentedString(std::string_view bytes) : input_(bytes), length_(bytes.size()) {}
  explicit SegmentedString(String s) : length_(s.length) {}
  size_t position() const { return pos_; }
  bool IsEmpty() const { return pos_ > length_; }
  UChar CurrentChar() const {
    return pos_ == length_ ? 0 : static_cast<unsigned char>(input_[pos_]);
  }
  void Push(UChar c) { --pos_; assert(CurrentChar()==c); }
  void AdvanceExpecting(UChar c) { assert(CurrentChar()==c); ++pos_; }
  void Prepend(const SegmentedString& s, PrependType) { pos_ -= s.length_; }
};

#include "declarations.inc"
#include "table.inc"

namespace blink {
LChar HTMLEntityTableEntry::LastCharacter() const {
  return kNames[entity_offset + length - 1];
}
base::span<const HTMLEntityTableEntry> HTMLEntityTable::AllEntries() { return kTable; }
base::span<const HTMLEntityTableEntry> HTMLEntityTable::EntriesStartingWith(UChar c) {
  if (!IsAsciiAlpha(c)) return {};
  return {kTable+kFirst[c], kTable+kFirst[c+1]};
}
base::span<const LChar> HTMLEntityTable::EntityString(const HTMLEntityTableEntry& entry) {
  return {kNames+entry.entity_offset, entry.length};
}
}  // namespace blink
#include "definitions.inc"

static void append_utf8(std::string& out, const blink::DecodedHTMLEntity& e) {
  for (unsigned i=0; i<e.length; ++i) {
    unsigned cp = e.data[i];
    if (cp >= 0xd800 && cp <= 0xdbff) {
      CHECK(i+1 < e.length);
      cp = 0x10000 + ((cp-0xd800)<<10) + (e.data[++i]-0xdc00);
    }
    if (cp < 128) { out += static_cast<char>(cp); continue; }
    if (cp < 0x800) out += static_cast<char>(0xc0 | (cp>>6));
    else {
      if (cp < 0x10000) out += static_cast<char>(0xe0 | (cp>>12));
      else {
        out += static_cast<char>(0xf0 | (cp>>18));
        out += static_cast<char>(0x80 | ((cp>>12)&63));
      }
      out += static_cast<char>(0x80 | ((cp>>6)&63));
    }
    out += static_cast<char>(0x80 | (cp&63));
  }
}

static std::string decode(std::string_view input, bool attribute) {
  std::string out;
  out.reserve(input.size());
  for (size_t pos=0; pos<input.size();) {
    const auto amp = input.find('&',pos);
    out.append(input.substr(pos,amp-pos));
    if (amp == input.npos) break;
    pos = amp+1;
    SegmentedString stream(input.substr(pos));
    blink::DecodedHTMLEntity result;
    bool partial = false;
    if (blink::ConsumeHTMLEntity(stream, result, partial, attribute ? '"' : 0)) {
      append_utf8(out,result);
      pos += stream.position();
    } else {
      CHECK(!partial && stream.position()==0);
      out += '&';
    }
  }
  return out;
}

int main(int argc, char** argv) {
  if (argc != 2) return 2;
  const auto passes = std::strtoul(argv[1],nullptr,10);
  if (!passes || passes > 10000) return 2;
  std::string page;
  char buf[16384];
  while (const size_t n = std::fread(buf,1,sizeof(buf),stdin)) {
    if (page.size()+n > 8388608) return 2;
    page.append(buf,n);
  }
  if (std::ferror(stdin)) return 2;
  uint64_t total = 0;
  for (size_t i=0; i<passes; ++i) {
    auto output = decode(page,i%2==1);
    total += output.size();
    if (!output.empty()) total += static_cast<unsigned char>(output[(i*997)%output.size()]);
    if (i+1 == passes) {
      std::printf("%llu\n",static_cast<unsigned long long>(total));
      std::fwrite(output.data(),1,output.size(),stdout);
    }
  }
}
