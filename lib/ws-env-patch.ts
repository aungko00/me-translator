// Force ws to use its built-in pure JS frame masking/validation instead of
// Webpack's empty stub for optional native addons (bufferutil / utf-8-validate).
if (typeof process !== 'undefined' && process.env) {
  process.env.WS_NO_BUFFER_UTIL = '1';
  process.env.WS_NO_UTF_8_VALIDATE = '1';
}

export {};
