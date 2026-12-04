# Changelog

## 1.0.0-alpha

- Decode TVM BoC into JSON and encode edited data back into BoC
- Edit TLB schemas and original Tolk ABI documents with syntax highlighting
- Use the TLB runtime for TLB and the official Tolk codec for ABI
- Export ABI to TLB on request without replacing the source document
- Preserve large ABI integers as decimal strings and retain field discriminators
- Choose a root type and edit decoded data through a form or JSON
- Load sample schemas with prepared cells and documentation links
- Inspect cell bits, references, depth and hashes as copyable Fift
- Export JSON Schema, TypeScript, Tolk, legacy FunC, Python, Go, Kotlin, Swift and C++
- Export TLB types as `schema.d.ts` and typed encode/decode functions as `schema.ts`
- Generate C++ with a pinned WASM compiler that supports builtin `SnakeString`
- Copy schema text, JSON, generated types and Fift output
- Share schemas with BoC or data editor contents, including unfinished input
- Inspect the same Share schema through TLB and Tolk ABI examples
- Open legacy schema and BoC links
- Show playground and runtime versions with commit hashes and the installed ABI codec version
