# Glob compatibility adapter

Jest 29 and test-exclude need a callable callback interface while Expo uses the modern Promise interface. Both now delegate to the registry release glob 14.0.9, including patched absolute-ignore handling. No legacy glob walker is retained. The adapter exports modern synchronous, iterator, stream and Glob APIs and supports Node promisify for legacy callers. It does not claim to recreate the old Glob event-emitter API, which this dependency graph does not use.

The application fixture suite checks callback/Promise/sync consumers, cancellation and absolute ignores under brace-containing roots, with and without windowsPathsNoEscape. Upstream glob versions 7 through 14.0.5 remain affected; retaining glob 7 just for Jest would leave the security gate blocked.
