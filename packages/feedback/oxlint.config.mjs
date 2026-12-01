import { FIXTURES, reactLibrary } from '@pts/lint-config/base'
import { toOxlint } from '@pts/lint-config/to-oxlint'

export default toOxlint([
  ...reactLibrary({ dir: import.meta.dirname }),
  FIXTURES,
  // Built from src/styles.css by scripts/build-css.mjs.
  { ignores: ['src/generated/**'] },
])
