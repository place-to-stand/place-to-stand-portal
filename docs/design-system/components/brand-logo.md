# BrandLogo

The Place To Stand lockup: the blueprint mark (a square frame holding a dot a third its size) beside "Place To Stand" in Space Grotesk bold, tracking-tight. It is the only logo in both portals for Place To Stand's own install. From `@pts/portal-ui/brand` (`BrandLogo`, `BrandLogoMark`, `BrandLockup`, `BlueprintCorners`, `BRAND`).

**Sizes** (`size`): `sm` mark 16 / text 15px / gap-2 (client portal header) · `md` 20 / text-lg / gap-2.5 (internal sidebar, mobile share header) · `lg` 24 / text-xl / gap-3 (the marketing header's exact size).

**Tone** (`tone`)

- `theme` (default): follows the app theme. Light: mark `#65a30d` (`brand-lime-600`); dark: `#b5f542` (`brand-lime`); the frame is solid, never faded; word in `foreground`.
- `brand`: pinned to the dark marketing colors (lime mark, `brand-text` word) for `brand-bg` grounds — auth screens and public share headers.

**Also:** `BrandLogoMark` alone where the wordmark won't fit (collapsed sidebar); frame 2px at every size, as on the marketing site. **Hover:** when the pointer enters the logo's link (or the lockup) or it gets keyboard focus, the dot spins a half turn clockwise and the frame a half turn anticlockwise, overshooting a little (550ms, `BlueprintMark` in `brand-mark.tsx`, keyframes in `portal.css`). The spin always plays to the end, and reduced motion turns it off. Emails draw the same solid 2px frame, without the spin. `BrandLockup` (auth): 36px mark over the wordmark over a lime `mono-label` naming the portal ("Internal Portal"). `BlueprintCorners`: lime corner brackets for cards on share pages only.

**Another business** (Settings → Business). Every logo takes the business: pass `brandPropsFor(identity)` (`name`, `logo`, `icon`, from `lib/business/identity.ts` in the internal portal, `lib/business.ts` in the client portal). The logo and icon each have a light-mode and a dark-mode upload; `logo` and `icon` are `ThemedImage`s (`light`, `dark`, `brand`). `tone="theme"` shows the version for the current theme, falling back to the other; `tone="brand"` (always dark) shows only the dark-mode version (`brand`), and the name when there is none, since a light-mode logo could vanish there. The swap is two `img`s (`dark:hidden` / `hidden dark:block`) inside one span that carries the caller's `className`. An uploaded logo replaces mark and wordmark (its height is the mark's, at most 200px wide, in a box with the built-in lockup's line height and baseline (zero-width struts), so an SVG drawn like the built-in lockup matches it and nothing around it moves; in `BrandLockup`, 40px tall over the portal label). Without a logo, the name stands in the wordmark's place, with the uploaded icon as its mark. Emails take the dark-mode logo and invoice PDFs the light-mode one; the tab and home-screen icons take the icon (light-mode first). None of those take SVG, so an uploaded SVG is kept as it is for the app and drawn to PNG for them on the server (`pngSizeForSvg` in `@pts/db/business-images`, `BusinessImageCanvas`, `renderPng` in each app; emails link to `/api/public/business/<kind>/png`). A WebP shows only in the app. The blueprint mark belongs to Place To Stand: another name with no icon gets no mark beside the wordmark, and `BrandLogoMark` alone shows the name's first letter in the frame instead. Uploaded images are served from `/api/public/business/{logo,logo-dark,icon,icon-dark}` on the internal portal. (guard: review)

**Don't**

- Use the PTS favicon tile (Logos group) as an in-app logo.
- Put `brand-lime` on a light ground — use `tone="theme"`.
- Recolor, outline, or re-set the wordmark in another face or case.

**Favicon files.** `pts-favicon-192.png` and `pts-apple-icon-180.png` (white "PTS" on `brand-bg` with lime corner brackets) are embedded in `packages/portal-ui/src/brand-icon-assets.ts`. Favicon and apple-touch icon only, never an in-app logo. There is no SVG logo file in the repo.
