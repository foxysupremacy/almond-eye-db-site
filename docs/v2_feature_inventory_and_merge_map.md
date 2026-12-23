# AlmondEye DB v2 — Locked Design Decisions, Feature Inventory & Merge Map

> **Purpose:** Single source of truth locking **all v2 architectural, UI/UX, Core Skill UI, and Data Pipeline decisions** (confirmed via `/grill-me`), and cataloging **every screen, sub-view, modal, picker, Web Worker, persistence key, and URL protocol** in `almond-eye-db-site` (v1.2.13) for zero-regression porting.
>
> **Design invariant:** Zero functional regression for existing users (all `localStorage`, IndexedDB, Kyumaru `#data=`, V4 `#share=`, and `/partner#v=` links remain backward-compatible), while eliminating duplicate shells, 11 MB JS/Worker JSON bloat, 154 MB uncompressed rank PNGs, and dead legacy subsystems.

---

## 0. Locked v2 Architecture & Design Decisions (`/grill-me` Record)

### Core Decision Summary

| # | Decision Area | Locked v2 Direction |
|---|---|---|
| **1** | **Migration Strategy** | **In-place phased redesign** on a dedicated `v2` branch inside `almond-eye-db-site`. Preserve all pure TypeScript domain engines in `lib/` (`skill-engine`, `race-impact`, `stamina-sim`, `evaluator`, `parent-autopick`, `lineage`, `share-link`) and all 172 unit test suites. |
| **2** | **Framework & Hosting** | **Keep `vinext` + Cloudflare Workers**, pinning exact stable dependency versions (no `"latest"`). Strip static JSON from client & server bundles so Workers stay well under bundle limits and `/supports/[cardId]`, `/characters/[costumeId]`, `/landing` get proper SSR metadata + real HTTP 404. |
| **3** | **Data Delivery & Asset Hosting** | **Versioned JSON Shards + WebP Assets on Cloudflare R2 CDN (`https://cdn.almond-eye.tech`)**. Pipeline publishes `manifest.json` + content-hashed deduplicated shards (`core`, `parenting`, `visualizer`, `collection`) with `Cache-Control: immutable`, plus WebP-compressed `rank/`, `skills/`, `statusrank/`, `track_conditions/` icons. Browser caches via Cache API / IndexedDB; Web Workers receive slices via `postMessage` or Cache API. Game patch updates **do not require code redeploys**. |
| **4** | **Data Pipeline v2** | **Single TypeScript (Bun + `bun:sqlite` + Zod) CLI DAG** (`bun run pipeline`), replacing all legacy Python scripts. Includes a dedicated pluggable **`fetch-akamaized` (Game Akamaized CDN)** stage *(spec to be supplied by user)* alongside `master.mdb`, Hachimi, and GameTora (with retry/backoff/cache). Restores `growthRates`, `card-effects`, `factors-compact`, `g1-races`, `course-shapes`, `succession-evo`, and `skills-inherit` `descEn`; validates 100% outputs via Zod + FK integrity checks before WebP compression & R2 publish (`--dry-run` supported). |
| **5** | **Navigation & Screen Consolidation** | **Minimal 5-Item Sidebar** (collapsible `232px` ↔ `56px` icon rail) mirrored 1-to-1 by a **5-Item Mobile Bottom Bar** (eliminating the catch-all Mobile `Library` sheet):<br>1. **Deck** (`/deck` — tabs `Main` \| `Parent`, URLs `/deck` & `/deck/parent`)<br>2. **Parenting** (`/parenting` — auto-collapses sidebar to `56px` rail)<br>3. **Race Lab** (`/race-lab` — tabs `Visualizer` \| `Stamina`, URLs `/race-lab` & `/race-lab/stamina`)<br>4. **Rankings** (`/rankings`)<br>5. **Database** (`/database` — tabs `Supports` \| `Characters` \| `Trained Umas`, canonical routes `/supports`, `/supports/[cardId]`, `/characters`, `/characters/[costumeId]`, `/veterans`)<br>+ Sidebar **Saved Presets** list & **`⌘K` Command Palette** (with integrated OCR Skill Scanner).<br>**Out of scope for v2:** Root `guides/` (Scenario 15 Shundaisai) stays separate for now. |
| **6** | **Visual System & Core Skill UI** | **Graphite Race Telemetry + Docked Right Spatial Skill Inspector** (hybrid of unslop Style 1 + Style 3): quiet pure Graphite ramp, 4px grid, tactile 6-card deck plates, mirrored velocity/elevation telemetry curve, and right-docked 85-point physical track oval with clickable skill pins & dual-synced meter scrubber. **Mandatory Core Skill Row UI preserved** per reference spec below. |
| **7** | **Default Theme & Language** | **Dark Graphite default** (`#0f0f10` / `#141415` / `#19191b` / `#232325`) with toggle for **Light Graphite** (`#f3f3f4` / `#fafafa` / `#ffffff` / `#f0f0f2`) and **System** (`almond_theme`). **English UI chrome** + **Bilingual EN/JP game entities** (no Vietnamese UI i18n overhead in v2). |
| **8** | **Execution Order (Parallel Tracks)** | **Phase 0 (Safety Gate):** Create `v2` branch, backup/restore `dist/client/assets/` before any build, pin `package.json`, add Biome + GitHub Actions CI (`tsc` + `bun test` + `test:ui` + `build`).<br>**Parallel Track A (Data Pipeline v2):** Build Bun/TS DAG + Zod schemas + R2 shard/WebP publisher + pluggable `stages/fetch-akamaized.ts` slot; migrate `registry.ts` & 3 bloated workers to shards.<br>**Parallel Track B (UI Shell & Core Primitives):** Build Graphite design tokens, Persistent Root Layout (5-item Sidebar/Mobile Bar), Global Context Bar, Core Skill Row, Unified `SkillLedger`, Docked Spatial Skill Inspector, `⌘K` + OCR, and `ingestKyumaruData()`.<br>**Phase 3 (Vertical Screen Ports):** Port `/deck`, `/race-lab`, `/parenting`, `/rankings`, `/database`, `/import`, `/partner`, `/landing`; delete all dead legacy files. |

### Mandatory Core Skill Row UI & Dual Inspector Contract

Based on the approved reference screenshot (`Divine speed ↗` / `神速`), **every skill row in `SkillLedger` and detail views MUST preserve these exact visual elements** inside the Graphite v2 system:

1. **Rarity-Encoded Surface Tint (Instant Visual Differentiation)**:
   - Keep full-row subtle rarity surface gradients (`skill-surface-gold`, `skill-surface-unique`, `skill-surface-evolved`, neutral Graphite surface for white skills) + crisp left rarity stripe so rarity is readable at a glance without noisy text chips.
2. **Official Game Skill Icon + Stacked Bilingual Title**:
   - Official game skill icon (`SkillIcon`, `shrink-0`) **vertically centered (`items-center`)** against the combined 2-line title block.
   - Line 1: English name (`font-semibold`, primary ink) with subtle `↗` inspect affordance.
   - Line 2: Japanese original name (`lang="ja"`, muted ink, **minimum `11px–12px`**, never `8px` and never side-by-side).
3. **Skill Description Line**:
   - Clean 1-line/2-line readable English effect description directly beneath the icon/title block.
4. **Bottom Provenance Strip (ID Removed)**:
   - Granting support card / character **mini portrait thumbnail**.
   - Colored source pill (**`EVENT`** / **`HINT`** / **`UNIQUE`** / **`INHERIT`**).
   - Chain choice attribution (**`C1 Option 1`**, etc.) and `duplicate with {Card Name}` indicator where applicable.
   - **Drop `#202551` numeric skill ID** from default skill rows (keep ID only inside deep Inspector/debug metadata if needed).
5. **Dual Hover + Click Interaction with Docked Spatial Inspector**:
   - **Hover (`350ms` delay, fine pointer only):** Opens a lightweight non-blocking preview popover (like v1) so users can skim skills without displacing the pinned skill in the right Inspector.
   - **Click on row:** Pins & updates the **Docked Right Spatial Skill Inspector** (highlights firing zones on both the linear telemetry curve and the physical course oval, shows full provenance/duplicates and live meter scrubber). On mobile or when the right panel is collapsed, tapping opens a Bottom Sheet (`AppDialog`).
   - **Click `↗` / Physics Chart action:** Opens the full `SkillEffectDetailsModal` (Speed-vs-Time, Gain-vs-Position, Unique Level Stepper, editable `RaceImpactProfilePanel`).

---

## 1. Executive Merge Map (v1 → v2)

### High-Level Screen Consolidation

| Current v1 Screen / Route | Current Mount | v2 Target Route / Surface (5-Item Sidebar) | Action | Why / Consolidation Gain |
|---|---|---|---|---|
| **Global Shell + `CollectionRouteFrame` + `MobileBuildToolsSheet`** | Duplicated across `app/page.tsx` & `collection-route-frame.tsx` | **Single Persistent Root Layout** (Collapsible `232px` 5-item Sidebar + Context Bar + Docked Right Spatial Inspector) | **Merge** | Eliminates `DeckProvider` remounts, double `ImportModal`, broken Back button (`replaceState` → real routes), and `5xl` vs `7xl` gutter mismatch. |
| **Main Deck (`/#main`)** + **Parent Deck (`/#parent-deck`)** | 2 separate tabs in `app/page.tsx` | **1. Deck** (`/deck` — sub-tabs `Main` \| `Parent`; URLs `/deck` & `/deck/parent`) | **Merge** | Both share the identical 6-slot deck grid, `CardChainSelector`, `CardPickerPopover`, `CardSkillsSheet`, unified `SkillLedger`, Telemetry Curve, and Docked Spatial Inspector. |
| **Parenting Hub (`/#parenting`)** | Tab in `app/page.tsx` | **2. Parenting** (`/parenting` — auto-collapses sidebar to `56px` icon rail) | **Keep + Absorb** | Absorbs `InheritedSkillsModal` & `PedigreeSkillsSection` into the single unified `SkillLedger` (with `P1 / P2` branch filter). |
| **Visualizer (`/#visualizer`)** + **Stamina (`/#stamina`)** | 2 separate tabs (`Stamina` hidden in Mobile `Library`!) | **3. Race Lab** (`/race-lab` — sub-tabs `Visualizer` \| `Stamina`; URLs `/race-lab` & `/race-lab/stamina`) | **Merge** | Both depend on the active course geometry/slopes/ground. Unifies 1D SVG + 2.5D Course Map + Physics Trace with Stamina Monte Carlo (adding **1-click Autofill from Active Deck / Veteran**). |
| **Rankings (`/#rankings`)** | Tab in `app/page.tsx` | **4. Rankings** (`/rankings`) | **Keep + Upgrade** | Reuses unified Track Strip + Docked Inspector; adds `Owned Only`, text search, inline editable `RaceImpactProfile`, and `Set as Trainee →`. |
| **Supports (`/supports`, `/supports/[cardId]`)** + **Characters (`/characters`, `/characters/[costumeId]`)** + **Trained Umas (`/#veterans`)** | 2 App Router trees + 1 hash tab | **5. Database** (`/database` hub + sub-tabs `Supports` \| `Characters` \| `Trained Umas`; canonical URLs `/supports`, `/supports/[cardId]`, `/characters`, `/characters/[costumeId]`, `/veterans`) | **Unify Shell + Upgrade** | Virtualized grids, SSR `generateMetadata` + real 404, detail pages double as quick-inspect drawers; merges `TrainedUmaModal` with `PartnerCard` model; adds `Add to Deck` / `Set as Trainee`. |
| **`ImportModal` (mounted 5×)** + **`/import`** + `VeteransView` dropzone | 3 duplicated implementations | **1 Shared `ingestKyumaruData()` Service** + Shell `ImportDialog` + thin `/import` route (`#data=` auto-ingest) | **Merge** | Eliminates 100-line copy-paste drift, fixes `almondeye_last_sync` on veterans import, adds chrome/theme toggle to `/import`. |
| **`SkillScannerDialog` (mounted 2×)** + Global Search | Global bar + `AceComplementFinder` | **`⌘K` Command Palette & Skill Reverse-Lookup Drawer** (with OCR paste/upload/camera trigger) | **Merge** | One global shortcut searches Cards, Characters, Skills, Tracks, Presets, and Japanese OCR screenshots → clickable source links. |
| **Partner Card (`/partner#v=...`)** | Standalone bare page | **`/partner`** (keeps clean share card view + consistent header & `ThemeToggle`) | **Keep + Polish** | Shares `PartnerCard` renderer with `/veterans` detail view; keeps `Use as borrowed parent` + PNG export. |
| **Landing (`/landing`)** | RSC with isolated `landing.module.css` | **`/landing`** (rewritten on shared Graphite Tailwind tokens) | **Keep + Refresh** | Drops isolated CSS Module; updates feature showcase to include Rankings, Race Lab/Stamina, OCR, Partner Card. |
| **Root `guides/` (Scenario 15 Shundaisai)** | Standalone vanilla HTML/JS outside site | *(Out of scope for v2)* | **Defer** | Keep standalone outside `almond-eye-db-site` for now; revisit post-v2 if needed. |

### Component-Level Consolidations (Biggest Code Reductions)

1. **4 Skill Lists → 1 Parameterized `SkillLedger` Component**
   - Merges: `features/deck/screens/skill-list.tsx`, `features/parenting/skills/parent-skill-list.tsx`, `features/parenting/components/pedigree-skills-section.tsx`, and `features/parenting/components/inherited-skills-modal.tsx`.
   - Supports modes: `main`, `parent-deck` (`All` / `Cards` / `Parents` / `Hard-to-Get Others`), `pedigree` (`All` / `P1 Branch` / `P2 Branch`), `Unified` vs `Group by Card` vs `Group by Parent`, rarity/source/effect filters, `DuplicateSkillBadge`, `EventChainAttribution`, and `.txt`/clipboard export.
2. **3 Parent Card Discovery UIs → 1 Unified `CardPickerDrawer` + `ParentAutoPick`**
   - Merges `CardPickerPopover` (Recommended sort + Multi-Skill Target Filter) + `AceComplementFinder` (`GameRecommendedBrowser` + `GameRecommendedCardList`).
   - Keeps `ParentAutoPick` (`parent-auto-pick.worker.ts`) as the dedicated one-click deck optimizer.
3. **3 Skill Inspection UIs → 1 Docked Right `SpatialSkillInspector` + Expandable Physics Modal**
   - Merges floating `SkillHoverCard`, Visualizer's embedded `SkillDetailPanel`, and provides a 1-click **"Physics Trace & Profile"** trigger into `SkillEffectDetailsModal`.
   - On desktop (`xl:`): docked right pane with live 85-point course oval + clickable pins + dual-synced meter scrubber + Provenance/Duplicate list. On mobile/tablet: opens as a bottom sheet (`AppDialog`) on tap.
4. **2 Track Strip Renderers → 1 Unified `TrackRenderer` (`1D SVG` + `2.5D/Oval Map`)**
   - Serves `/deck` (compact telemetry curve + right oval), `/race-lab` (full 1D + 2.5D pan/zoom + unified hover telemetry tooltip), and `/rankings` (multi-skill course overlay strip).
5. **3 Share Systems → 2 Clean Protocols (with Legacy Compatibility)**
   - **Build + Lineage Share (`#share=`)**: Extend existing V4 TLV bit-packed codec (`lib/share-link/codec.ts`) with an optional `PARENTING` extension section so one link shares Main Deck + Parent Deck + Track + Lineage. Keep reading legacy `#parenting=` URLs gracefully.
   - **Partner Card Share (`/partner#v=`)**: Keep `partner-codec.ts` v1 intact (optimized specifically for a single trained veteran + PNG card).

---

## 2. Exhaustive Screen-by-Screen Feature Inventory (Port Checklist)

Every bullet below is a **must-preserve capability** unless explicitly tagged `[DEFER]` or `[REMOVE]`.

### 2.1 Global Shell, Navigation & Context Controls
- **Source files:** `app/page.tsx`, `app/tabs.ts`, `app/common/ui/controls/app-shell-header.tsx`, `app/common/ui/controls/app-mobile-navigation.tsx`, `app/components/global-controls-bar.tsx`, `app/components/global-track-bar.tsx`, `app/components/mobile-build-tools-sheet.tsx`, `app/components/application-skill-inspector-provider.tsx`, `app/components/theme-toggle.tsx`, `app/components/footer.tsx`, `features/deck/components/preset-manager.tsx`, `features/deck/components/share-modal.tsx`, `features/deck/components/shared-import-dialog.tsx`, `features/deck/components/pvp-expired-modal.tsx`.
- **Must-port capabilities:**
  - [ ] **Navigation Shell**: Collapsible left sidebar (`232px` ↔ `56px` icon rail) with **5 top-level destinations** (`Deck` [Main | Parent], `Parenting`, `Race Lab` [Visualizer | Stamina], `Rankings`, `Database` [Supports | Characters | Trained Umas]), plus **Saved Presets** list with status dots and `⌘K` trigger. Mobile bottom nav mirrors the exact same **5 destinations** 1-to-1 (no catch-all `Library` sheet).
  - [ ] **Real App Router URLs + Back/Forward History** + Legacy hash redirect layer (`/#main`, `/#parent-deck`, `/#parenting`, `/#visualizer`, `/#stamina`, `/#rankings`, `/#veterans`, `/#collection` → new canonical routes without breaking bookmarks).
  - [ ] **Error Boundaries & 404**: Add `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`.
  - [ ] **Skip-to-Content link** & `prefers-reduced-motion` + View Transitions crossfade / slot morph.
  - [ ] **Theme Switcher**: **Dark Graphite default**, 3-way `dark` / `light` / `system` (`almond_theme`) with zero-FOUC inline script in `app/layout.tsx`. English UI chrome + bilingual EN/JP game data.
  - [ ] **Preset Manager**: Quick switcher (in Sidebar + Context Bar), `+ New`, `Manage (N)` dialog (inline rename, drag-and-drop + arrow reorder, share, duplicate, delete [blocked if only 1 preset remains]).
  - [ ] **Unified Target Race Context Bar** (collapsible on desktop, inside Build Sheet on mobile):
    - [ ] Mode toggle: `CM` · `LoH` · `Master Challenge` · `Custom` (auto-disable modes with no active events).
    - [ ] `CM` / `LoH` event dropdown (`applyPvpPreset`) + read-only badges (Season, Weather / `Random` for LoH, Ground, Timezone, Turn, `No Debuff` rule).
    - [ ] `Master Challenge` grouped selector (`#id · schedule` → `Venue Lengthm`) + read-only condition chips.
    - [ ] `Custom` mode: **G1 Quick-Pick** searchable multi-column dropdown (Turf/Dirt grouped; sets track, course, season, time), interactive **RaceConditionChips** (Season, Weather, Ground Condition, Time of Day, Turn direction switching course), Venue selector, Surface (`Turf`/`Dirt`), Distance (`{length}m`).
    - [ ] Global **Running Style** (`Any`, `Runner`, `Leader`, `Betweener`, `Chaser` — *v2 fix: evaluate adding `Runaway` consistently*) and **Racers count** (`9–18` — *v2 fix: allow typing freely and clamp on blur instead of clamping empty input to `9` mid-keystroke*).
  - [ ] **Share Build Modal (`ShareModal`)**: V4 bit-packed URL (`#share=`), length indicator, `Copy Link`, `Copy Build Summary` (plain text).
  - [ ] **Shared Build Import (`SharedImportDialog`)**: Auto-opens on `#share=` / `?share=`, editable Preset Name, Track/Style/Racers summary, 6+6 deck previews, `Load into Current` vs `+ Save as New Preset`, strips share param after import.
  - [ ] **Expired PvP Event Resolver (`PvpExpiredModal`)**: Auto-prompts when presets reference ended CM/LoH events; per-preset `Delete` / `Keep Course Geometry` / `Migrate to Active Event`; bulk `Keep courses for all`, `Don't show again` (`pvp_expired_hidden.v1`), `Dismiss`.
  - [ ] **Global Skill Inspector (Dual Hover + Click)**: Fine-pointer hover (`350ms`) opens quick non-blocking preview popover so users can skim without losing the pinned skill; **clicking any skill row** pins & updates the Docked Right Spatial Skill Inspector (Bottom Sheet on mobile or when collapsed); clicking `↗` / chart button opens `SkillEffectDetailsModal`. Displays BANNED callout, `Evolves from`, Sources, Course Activation Windows per trigger group, `ConditionChips`, scaled `FormattedEffectBadges`, Tactical Verdict & Stars/Tier/Score, `RaceImpactSummary`, `CalculationBreakdownPanel`, Special Track Dynamics, and Parent Farming Note.
  - [ ] **Footer**: Fix broken links (`/#parent`, 404 `/tournament_swiss_schedule.html`, generic `github.com`), point to real repo & working routes.

---

### 2.2 Deck Workspace — Main Deck & Parent Deck (`features/deck`)
- **Source files:** `features/deck/deck-feature.tsx`, `screens/deck-picker.tsx`, `screens/skill-list.tsx`, `screens/parent-deck-view.tsx`, `components/parent-auto-pick-bar.tsx`, `components/parent-auto-pick-preview.tsx`, `components/ace-complement-finder.tsx`, `components/game-recommendation-browser.tsx`, `components/game-recommended-card-list.tsx`, `components/card-chain-selector.tsx`, `components/card-skills-sheet.tsx`, `pickers/card-picker-popover.tsx`, `pickers/card-target-skill-search.tsx`, `workers/parent-auto-pick.worker.ts`.
- **Must-port capabilities:**
  - [ ] **6-Slot Deck Grid** (unified across `Main` and `Parent` modes):
    - [ ] `Compact` vs `Large` slot size toggle (`deck_slot_size.v1`), View Transition `deck-slot-0..5` morphing between Main & Parent.
    - [ ] Slot actions: Equip/Replace (`CardPicker`), `Inspect skills` (`CardSkillsSheet`), `Chain Path` (`CardChainSelector`), `Mark/Unmark as Rental (MLB)` (max 1 per deck), `Remove`.
    - [ ] Parent-only bulk actions: `Copy from Main` (cards + chains + rental), `Clear Parent Deck`.
    - [ ] Hard constraints & banners: **Same-Uma conflict** (amber, blocks duplicate uma across 6 slots) and **Trainee Card conflict** (rose, Main Deck only when card matches Parenting `targetChara`).
  - [ ] **Continuous Chain Event Selector (`CardChainSelector`)**: SSR chain steps (`Lv 1`, `Lv 2`, climax), `RadioGroup` of choices with EN/JP text, granted skill pills (Gold/White, Gold → White in Parent mode), `statSummary` chips, `Reset` defaults.
  - [ ] **Unified Card Picker (`CardPickerPopover` + `AceComplementFinder` merged)**:
    - [ ] **Virtualized list** (572 cards — *v2 fix: single primary click row + secondary `Skills ↗` button, fixing 2,288 tab stops*).
    - [ ] **Off-thread scoring worker** (*v2 fix: move `recommendCardsForParent` + `parentCardTargetSkillsMap` off main thread, drop `250ms` `setTimeout` band-aid*).
    - [ ] Search by EN/JP card name or skill name (with `(pointer: fine)` mobile focus guard).
    - [ ] Sort: `Recommended`, `Target Skills` (Parent), `Release Date`, `Rarity`, `Type`.
    - [ ] Toggles: `Rental · MLB` (bypasses Owned Only), `Owned Only` (when `totalOwned > 0`), `Hide duplicates`.
    - [ ] Filters: Card Type (`All`, Speed, Stamina, Power, Guts, Wit, Friend, Group), multi-select `SkillEffectFilter`, and Parent-mode **Multi-Skill Target Filter** (`ComboBox` + `TagGroup`, `ANY (OR)` / `ALL (AND)`, matched `M/N Skills` chips).
    - [ ] **Game Recommendations / Track-Active Browser** (merged as a tab/panel in Parent mode): Local style override (`Deck` / `Runner`..`Runaway`), `By Skill` (with OCR Scan shortcut + expandable granting support cards) & `By Card` (with direct `+ Slot N` quick-equip), plus collapsible `Ace & Inherited Skills — Activating (X/Y)` pill cloud.
    - [ ] Uniform 2-row card row contract (`docs/DESIGN.md` §4): Portrait, Rarity, EN Name, status badges (`Trainee Prohibited`, `In Main`, `Equipped`, `Same Uma`), `+X target skills` (Parent mode, `firesOnCourse === true`), fixed-width `w-11` ownership chip (`Unowned` / `0–3 LB` / `MLB`), Type Icon, `Skills ↗`, JP subtitle, `Release: YYYY-MM-DD`.
  - [ ] **Card Skills Inspection Sheet (`CardSkillsSheet`)**: Dynamic load for unequipped cards, `Event Skills` (chain grouping + choice attribution) + `Hint Skills`, Parent-mode badges (`Banned`, `Unique Target`, `No Activation` / `Rank Trap`, `Unselected Choice`, `In Main Deck`, `DuplicateSkillBadge`), optional `Select Card` footer CTA.
  - [ ] **Parent Auto Pick (`ParentAutoPickBar` + `ParentAutoPickPreview` + `parent-auto-pick.worker.ts`)**:
    - [ ] Farming Scenario selector (`latestScenarioLinks()`), Scenario Link (Pal) card selector (with ownership chips), multi-toggle **Counted Skill Groups** (`Target speed`, `Current speed`, `Acceleration`, `Recovery`, `Debuffs`, `Passive (green)`, `Other`), `Use rental slot` toggle, `Auto pick` CTA with clear prerequisite hints.
    - [ ] Preview modal: worker progress bar, total `+X.XX Bashin` gain, proposed 6 cards with `Scenario Link` / `Rental` / ownership chips, per-card `+gain`, nested counted skill breakdown (`+value`, `flat`, event choice), `Skills ↗`, atomic `Apply` (sets cards + optimal chains + rental).
  - [ ] **Parent Lineage Summary Strip**: Trainee, Affinity (`◎/◯/△ +score`), Parent 1, Parent 2, `Manage Lineage ↗` jump to `/parenting`.
  - [ ] **Main & Parent Skill Lists (via Unified `SkillLedger`)**:
    - [ ] Main mode: Running Style sync, Search, Rarity (`All`/`White`/`Gold`/`Unique`/`Evolved`), Source (`All`/`Event`/`Hint`), View (`Unified` vs `Group by Card`), Amber `DuplicateSkillBadge` breakdown popover, Core Skill Row anatomy (rarity surface tint + official skill icon + EN/JP stack + description + card mini portrait + `EVENT`/`HINT` pill + `C1 Option 1` chain attribution; `#id` omitted on rows).
    - [ ] Parent mode: Search, Source (`All Sources`, `Cards Only`, `Parents Only`, `Others` [Hard-to-Get track-active Uma-only skills]), View (`Unified`, `Group by Card`, `Group by Parent`), Filter Tabs (`All`, `Inherit Only`, `Unique Targets`, `In Main Deck`, `Parent Dupes`, `Card Hints`, `Card Events`, `Parent Unique`, `Bloodline Factors`), `Effect Filter` (in `Others`), Sky `DuplicateSkillBadge`, `GoldOriginLabel`, and **Text Export** (`Copy list (N)` + `Download .txt`).

---

### 2.3 Parenting Hub (`features/parenting`)
- **Source files:** `features/parenting/parenting-view.tsx`, `loop-optimizer.tsx`, `pedigree/parent-pedigree-canvas.tsx`, `pedigree/ancestor-sheet.tsx`, `pedigree/pedigree-tree.tsx` (`SparkInput` only), `components/lineage-affinity-header.tsx`, `components/trainee-spotlight.tsx`, `components/farm-focus-toggles.tsx`, `components/aptitude-controls.tsx`, `components/pink-spark-fields.tsx`, `components/genetic-indicator.tsx`, `components/character-picker-modal.tsx`, `components/inherited-skills-modal.tsx`, `components/pedigree-skills-section.tsx`, `workers/slot-recommendations.worker.ts`.
- **Must-port capabilities:**
  - [ ] **Toolbar Actions**: `Share Plan` (unified into V4 share link or `#parenting=` backward-compatible link), `Share Parent` (`ParentShareButton` → `PartnerShareSheet` when P1/P2 is an owned non-borrow veteran), `Reset Setup`, `Go to Parent Deck` CTA.
  - [ ] **Affinity & Trainee Stage**:
    - [ ] Live **Affinity Score** (`◎` / `◯` / `△` + total) with popover breakdown (`Trainee ↔ P1`, `Trainee ↔ P2`, `P1 ↔ P2`).
    - [ ] **Trainee Spotlight**: click to open `CharacterPickerModal` (EN/JP search + rarity stars), displays summed lineage Blue Stat bonuses, base 5-stat bar with rank badges, 10 base aptitudes (collapsible disclosure on mobile).
    - [ ] **Inherited Skills & White Factors Summary** (merged cleanly with `SkillLedger` or accessible quick drawer for 6-slot Unique Skills + aggregated White Factors sorted by max stars).
  - [ ] **Ace Genetics & Farm Focus Bar**: Target Surface/Distance/Style badge + **Farm Focus** popover (`Turf`/`Dirt` + `Sprint`/`Mile`/`Medium`/`Long` toggles dynamically updating aptitude floors and career G1 overlap math).
  - [ ] **14-Ancestor Pedigree Tree Canvas (`ParentPedigreeCanvas` + `AutoFitPedigreeTree`)**:
    - [ ] 4 generations per branch: `P1`/`P2`, 4 `GP`, 8 `GGP`, 16 `GGGP` (`SparkInput` pink spark selectors).
    - [ ] Zoom toolbar (`-`, `% reset`, `+`, `0.45x`–`1.5x`, persisted to `almond_pedigree_zoom`) + responsive auto-fit.
    - [ ] **Per-Branch Spark Suggester (`BranchSparkSuggester`)**: Enabled when `P` + both `GP`s set; previews obtainable/expected on-target genetics, per-trainee pink/genetic plan (`100%`/`≈40%`), unmet targets, junk warnings, and 1-click `Apply to N slots`.
    - [ ] **Ancestor Cards (P & GP)**: Click portrait → `VeteranPickerModal` (powered by `slot-recommendations.worker.ts` + `veteran-picker-evaluation.worker.ts`, 1-borrow awareness, same-uma exclusion), individual `×` clear, 10 interactive `AptitudeCell`s (boosted projection, genetic farmability `6–11★ ≈40%` / `12★ 100%`, popover breakdown + Target Rank `E–A` radio selector), `PinkSparkFields` popover (`1–3★` / `Not set` / `No factor`), `Unique Skill` pill (opens Inspector), **Genetic Risk Indicator** (`GeneticIndicator` + `GeneticDetails` showing actual vs forecast genetics, clickable contributing ancestor jump-to-slot, automated **Pink Reduction Suggestions** with tradeoffs & lost G1 count), and `WhiteGeneticPicker` footer (up to 3 white genetic targets `≥6★`).
    - [ ] **Mobile/Tablet `AncestorSheet`**: Full inspector/editor for a single ancestor with `◀ Sibling`, `↑ Parent`, `Child ▶` navigation.
  - [ ] **Pedigree Inheritable Skills Section** (via Unified `SkillLedger`): Search, `All` / `P1 Branch` / `P2 Branch`, `Group by Parent` vs `Unified`, filter tabs (`All`, `Inherit Only`, `Unique Targets`, `In Main Deck`, `Innate`, `Awakening / Events`, `Uniques`, `Factors`), badges (`Banned`, `Evolved Inherit`, `Evolution Available`, `Unique Target`, `No Activation` / `Rank Trap`, `In Main Deck`, `Inherit Only`).

---

### 2.4 Race Lab — Visualizer & Stamina (`features/visualizer` + `features/stamina`)
- **Source files:** `features/visualizer/visualizer-view.tsx`, `components/track-canvas.tsx`, `components/course-map-canvas.tsx`, `components/track-skill-sidebar.tsx`, `components/track-unified-tooltip.tsx`, `rendering/track-render.ts`, `rendering/course-map-render.ts`, `app/common/ui/skills/effect-details/skill-effect-details-modal.tsx`, `features/stamina/stamina-view.tsx`, `components/*`, `workers/stamina.worker.ts`.
- **Must-port capabilities — Sub-view A: Track Visualizer & Physics Trace**:
  - [ ] **Layout Switcher**: `Map + Timeline` (`all`), `1D Timeline` (`1d`), `2.5D Map` (`map`).
  - [ ] **1D SVG Track Renderer (`track-render.ts`)**: Elevation/slope profile (`↗`/`↘` grade %), phase dividers, straight/corner segments, colored skill trigger zones per group (solid deterministic vs dashed random), speed/race-impact trace lane, bidirectional synced hover hairline.
  - [ ] **2.5D Course Map (`course-map-canvas.tsx` + `course-map-render.ts`)**: Real 3D spline shapes (`course-shapes.json`), horizontal bottom final straight, chirality preserved, badges (turn direction, straight orientation, slope count), Zoom In/Out/Reset, wheel zoom (`1.0x–3.5x`), drag pan, nearest-meter raycast synced with 1D timeline.
  - [ ] **Unified Floating Telemetry Tooltip (`TrackUnifiedTooltip`)**: Exact meter, Race Phase, Section `N/24`, baseline time `t`, Trajectory Speed (`m/s` + `+delta`), Distance Gain (`+m` & `Bashin`), Activation Probability / Eligibility, active Trigger Zone (`T1`, `T2`, …).
  - [ ] **Skill Pool Selector**: `Main` (Main Deck + Trainee kit) vs `Parent` (Parent Deck + Lineage) + *v2 upgrade: ad-hoc skill search & multi-skill overlay*, Rarity filter, triggerable-first sort, provenance badges, per-row **Effect Graph** trigger.
  - [ ] **Skill Effect Details Modal (`SkillEffectDetailsModal`)**: Scrubbable `SpeedTimeChart`, `GainPositionChart` (best-meter marker), `ActivationStrip`, summary metrics (Expected, When Fires, Min–Max Bashin, Useful %, Recovery HP %, Physics status), `Unique Level Stepper` (`Lv 1–6` w/ delta vs Lv 1), `ModelAssumptions`, and global editable **`RaceImpactProfilePanel`** (5 reference stats `1–3000` + Reset, saved to `visualizer.impact-profile.v1`).
- **Must-port capabilities — Sub-view B: Stamina Simulator (`stamina.worker.ts`)**:
  - [ ] Active course caption & automatic `groundCondition` lock sync from Global Track Bar; auto-reset results on `courseId` change.
  - [ ] *v2 Upgrade*: **"Fill from Active Deck / Veteran / Reference Profile"** quick-fill button.
  - [ ] **5 Raw Stats** (`1–2500`, clamped on blur, live Uma rank badge icons), **Strategy** (`Runner`, `Leader`, `Betweener`, `Chaser`, `Runaway`), **Mood** (`Great`..`Awful` w/ icons), **3 Aptitudes** (Track, Distance, Strategy `S–G` w/ rank icons).
  - [ ] **Green Stat Skill Buckets** (`BucketCounter 0–20` per stat tier: Speed +120..+20, Stamina +80..+40, Power +120..+20, Guts +100..+40, Wit +100..+40).
  - [ ] **Recovery Skill Buckets** (7 tiers: `9.5%`, `7.5%`, `5.5%`, `3.5%`, `1.5%`, `0.5%`, `0.35%`).
  - [ ] **HP-Loss / Debuff Buckets** (6 tiers: `4%`, `3%`, `2%`, `1%`, `0.5%`, `0.25%`).
  - [ ] **Mechanic Toggles** (EN/JP): `Dueling (追い比べ)`, `Spot Struggle (位置取り争い)`, `Kakari (掛かり)` + editable `Ground Condition` when unlocked.
  - [ ] `Calculate` (Monte Carlo in `stamina.worker.ts`, latest-request-wins) + `Reset inputs`.
  - [ ] **3 SVG Progress Rings (`ResultCircles`)**: `Goal reach (%)`, `Max spurt (%)` + `≈ X HP surplus`, `Stamina Keep (%)`, run count, stale-input dimming, provisional disclaimer.

---

### 2.5 Character Rankings (`features/rankings`)
- **Source files:** `features/rankings/rankings-view.tsx`, `components/{course-strip,style-tabs,score-switch,character-card}.tsx`, `hooks/use-rankings.ts`, `workers/rankings.worker.ts`.
- **Must-port capabilities:**
  - [ ] **Course Strip** (unified 1D track renderer overlaying selected character's 3–4 chosen skills + numbered segments).
  - [ ] **Style Tabs**: `All`, `Runner`, `Leader`, `Betweener`, `Chaser` (persisted to `rankings.v1`).
  - [ ] **Score Switch**: `Average` vs `Best case` (both totals visible on every row; active metric drives sorting & best evolution branch selection).
  - [ ] **Filters**: `Include lower aptitude` checkbox + *v2 upgrades: `Owned Only` toggle & character name search bar*.
  - [ ] **Assumptions Dialog**: Shows `ModelAssumptions` + *v2 upgrade: embed editable `RaceImpactProfilePanel` directly here*.
  - [ ] **Worker Execution & List**: `rankings.worker.ts` with progress bar (`Ranking characters…` — *fixing the copy-paste bug that currently says "Ranking support cards..."*), 8-entry LRU cache, skeleton loading, `Retry` button, top 50 cap paged by 20 (`Show 20 more`), each row showing Rank #, portrait, EN/JP name, aptitudes, style, `avg · max` Bashin, recovery HP %, 3–4 clickable Skill Pills (Unique + Evo 1/2/[3] w/ `Banned`/`Partially modeled`/`Not modeled`), opening `SkillEffectDetailsModal` with `SkillEffectRail`.
  - [ ] *v2 Upgrade*: 1-click **`Set as Trainee →`** action into `/parenting` and link to `/characters/[costumeId]`.

---

### 2.6 Database — Supports & Characters (`features/collection` + `app/supports/*` + `app/characters/*`)
- **Source files:** `features/collection/supports-view.tsx`, `characters-view.tsx`, `support-detail-route.tsx`, `character-detail-route.tsx`, `components/{cards-collection-tab,characters-collection-tab,support-card-detail-sheet,character-detail-sheet,owned-first-toggle}.tsx`.
- **Must-port capabilities — Supports (`/supports` + `/supports/[cardId]`)**:
  - [ ] Header: Owned / MLB counters, `Sync / Import Data` (via single Shell modal), `Owned first` toggle.
  - [ ] Search (EN/JP name, title, charName — *v2 upgrade: also search by granted skill name*), filters: Card Type (`All`, Speed, Stamina, Power, Guts, Wit/Intelligence, Friend, Group), Rarity (`All`, SSR, SR, R), *v2 upgrade: wire unused `OwnershipFilter` (`All`/`Owned`/`Unowned`/`MLB`) + Sort dropdown*.
  - [ ] **Virtualized responsive card grid** (572 cards), LB badge + amber MLB border, click opens `/supports/[cardId]` (with SSR `generateMetadata` + 404).
  - [ ] **Support Detail Page**: Hero art, Rarity/Type/Release, **Ownership & LB Stepper** (`0–3 LB`, `MLB`, `Add to Owned`, `Remove`), Track Compatibility bar (`X/Y Active`), **Event Skills** (chain grouping + choice attribution + `statSummary`) & **Hint Skills** (all wired to Global Skill Inspector + course activation badges + Banned state), **Unique Effect** box, **5-Column Effects Table** (`0 LB`–`MLB`, active column highlighted), *v2 upgrade: `+ Add to Main/Parent Deck` action*.
- **Must-port capabilities — Characters (`/characters` + `/characters/[costumeId]`)**:
  - [ ] Header: Owned / 5★ counters, `Sync / Import Data`, `Owned first` toggle.
  - [ ] Search (EN/JP name & title), Initial Stars filter (`All`, `3★`, `2★`, `1★`), Sort (`Release: Newest`, `Distance: Aptitude A`, `Style: Aptitude A`), filtered count, *v2 upgrade: aptitude & ownership filters*.
  - [ ] **Virtualized responsive grid** (276 costumes), click opens `/characters/[costumeId]` (SSR `generateMetadata` + 404).
  - [ ] **Character Detail Page**: Related sibling costumes strip (`charId`), Hero stand art & metadata, **Ownership Editing** (`1–5★` stepper, `Talent Lv 1–7` selector, `Add`/`Remove`), **Growth Rates** (*fixed once data pipeline restores `growthRates` for all 276 chars!*) + **Aptitudes Grid** (*v2 upgrade: also display Base Stats + Career G1 schedule*), Track Compatibility + Tier badge + **Eval Style Selector** (`Auto` recommended style + manual override + reset), **3 Skill Sections**: Unique + Inherited Unique, Awakening Lv 1–5 + indented Lv 3 & Lv 5 Evolutions (*v2 fix: render `labelBadge` branch tags*), and Training Event Skills. *v2 upgrade: `Set as Trainee →` CTA*.

---

### 2.7 Trained Umas / Hall of Fame (`features/veterans`)
- **Source files:** `features/veterans/veterans-view.tsx`, `components/trained-uma-card.tsx`, `components/trained-uma-modal.tsx`, `pickers/veteran-picker-modal.tsx`, `pickers/veteran-picker-evaluation.worker.ts`, `lib/IndexDB/veterans-db.ts`.
- **Must-port capabilities:**
  - [ ] **Empty State**: Drag-and-drop `veterans.json` + file picker + `Open Sync Modal` (routed through shared `ingestKyumaruData()`).
  - [ ] **Roster Header & Toolbar**: Horse count, `Sync / Upload`, `Clear Roster` (*replace native `confirm()` with `AppDialog`!*), Search (EN/JP name/title), **Sort** (`Newest`, `Target Factors` [when Parent Deck targets active], `Score`, `Compatibility Affinity` [vs Parenting trainee], `Lineage Blue Stars`, `Speed/Stamina/Power` — *v2: add Guts/Wit*), **`Only Parents` toggle** (`🧬` manual override per horse persisted in `almondeye_parent_manual_overrides`), **`Lineage Blue Stars` filter** (`All`, `3★+`, `6★+`, `8★+`, `9★+`), *v2 upgrade: Pink/White spark & character filters + virtualized grid*.
  - [ ] **Status Bar**: `Showing X of Y`, `Target Skills active in Parent Deck` badge, `Top Evaluation` (fix `Math.max(...spread)` on empty/huge arrays).
  - [ ] **Card Tile**: Portrait, rank badge, 3 primary self-spark pills, `🧬` Parent Candidate toggle, `+N target factor(s)` hover breakdown across Self/P1/P2.
  - [ ] **Unified Veteran Detail Modal (Merged with `PartnerCard` model)**:
    - [ ] Header: Avatar, EN/JP name, rank/score, `create_time`, multi-run switcher (`Run #X of N`), quick **`+ P1`** / **`+ P2`** Parenting assignment buttons, **`Share`** (`PartnerShareSheet`).
    - [ ] Displays: **5 Stats**, **Aptitudes**, **6 Support Cards Used**, **G1 Wins** *(newly brought in from `PartnerCard`)*, **Learned Skills tab** (searchable, rarity-sorted, `Target` badge, wired to `SkillInspector`), and **Sparks & Factors tab** (`Self` / `P1` / `P2` scope switcher, Parent Deck Target Factors summary box, 4 grouped spark lists: Blue Stat w/ bonus, Pink Aptitude, Green Unique w/ inherited skill chips, White Skill/Race/Scenario w/ hinted skill chips).
  - [ ] **`VeteranPickerModal` (invoked from Parenting Hub)**:
    - [ ] 4 Tabs: `Recommended` (`Your Umas` + `Friend Borrow` w/ `1 borrow` tracking, reasons, genetic warnings, unique tier, score), `Owned Umas` (collection characters + career G1 overlap + HoF/Untrained badge), `My Hall of Fame` (grouped by `charId`, best run + expandable accordion of all runs), `All Character Templates`.
    - [ ] Search + 6 Sort modes (`Minmax Genetics`, `Compatibility Affinity`, `Evaluation Score`, `Lineage Blue Stars`, `Unique Skill Effect`, `Unique Rating S/A/B/C`).
    - [ ] Powered by `veteran-picker-evaluation.worker.ts` (v2: receives data slices via `postMessage` instead of bundling 2.64 MB JSON!).

---

### 2.8 Utility Tools & Standalone Routes

#### A. Unified Kyumaru Importer (`features/importer` + `app/import/page.tsx`)
- [ ] Single `ingestKyumaruData()` service supporting:
  1. `/import#data=<base64url>` raw DEFLATE auto-ingest (strips hash after import).
  2. Paste full URL / `#data=` snippet / raw JSON.
  3. Drag-and-drop or File Picker `.json` auto-detecting `veterans.json`, `inventory.json`, or compact `{ cards, umas }`.
- [ ] Displays live current counts (`Cards [X MLB]`, `Owned Umas`, `Trained Veterans`) + last sync timestamp (`almondeye_last_sync` updated for ALL import types).
- [ ] `Reset Data` action via `AppDialog` (replaces native `confirm()`), `PartnerShareHint` after veterans import, consistent App Chrome + `ThemeToggle` on `/import`.
- [ ] Fix `docs/DESIGN.md` §4 violation: `"MLB Cards (4★)"` → `"MLB Cards"`.

#### B. Unified `⌘K` Command Palette + OCR Skill Scanner (`features/skill-scan`)
- [ ] Global `⌘K` modal for instant fuzzy search across Supports, Characters, Skills, Tracks, and Presets.
- [ ] Integrated **OCR Skill Scanner** tab/trigger (also callable with `onUseSkill` callback from Parent Recommendation search):
  - [ ] Drag & drop, `Ctrl/Cmd+V` clipboard paste, `Choose image`, mobile `Take photo` (`environment` camera), preview thumbnail.
  - [ ] `<canvas>` upscaling (`MIN_OCR_WIDTH = 1600`, `MAX_UPSCALE = 3`), lazy `tesseract.js` (`jpn` LSTM, cached in IndexedDB) with `ProgressBar`.
  - [ ] Editable recognized text `<textarea>` (also supports direct JP/EN typing without image).
  - [ ] `matchSkillsFromOcrText` fuzzy Levenshtein matcher (up to 8 candidates w/ confidence `RadioGroup`).
  - [ ] Grouped **Skill Source Lookup** (`Chain event`, `Support event`, `Support hint`, `Unique skill`, `Trainee event`, `Potential level`, `Trainee innate`) — *v2 upgrade: make every source row clickable to inspect/navigate or add to deck!*

#### C. Shareable Partner Card (`features/partner` + `app/partner/page.tsx`)
- [ ] `/partner#v=<deflate-base64url>` (`partner-codec.ts` v1, privacy-preserving — excludes trainer name & friend ID).
- [ ] Sender (`PartnerShareSheet`): P1/P2 selector (from Parenting), 5 section inclusion toggles (`Support Cards`, `Skills`, `Sparks`, `Affinity`, `G1 Wins`), Copy link, Open preview, Download PNG (`<canvas>` w/ CORS fallback).
- [ ] Viewer (`/partner`): Section visibility toggles, Copy link, Download PNG (including chosen trainee affinity), **`Use as borrowed parent`** (writes `parent2` + `p2IsBorrow: true` → navigates to `/parenting`), interactive `Pick/Change trainee` (`CharacterPickerModal`) for live Affinity breakdown (`Relations + Shared G1 wins`), consistent header + `ThemeToggle`.

#### D. Landing Page (`features/landing` + `app/landing/page.tsx`)
- [ ] Rewrite on shared Graphite Tailwind tokens (drop standalone `landing.module.css`).
- [ ] Keep Server Component data curation (`loadLandingData`), Hero, Sample 6-Card Deck + Pedigree preview, Interactive Tokyo 2000m `SkillZoneDemo`, Database links, and add showcase links to Rankings, Race Lab/Stamina, OCR Scanner, and Partner Card.

#### E. Out of Scope for v2: Scenario Guides (root `guides/`)
- `[DEFERRED]` Root `guides/` (Scenario 15 Shundaisai — 5 Rituals, Transmutation Forge Simulator, 10 Teachings Explorer, Keiko Lv 1–10 Buffs) stays standalone outside `almond-eye-db-site` during the v2 redesign.

---

## 3. Dead / Legacy Code — Explicitly Do NOT Port

| File / Dependency | Reason to Drop |
|---|---|
| `features/visualizer/components/track-3d-canvas.tsx` (459 LOC) + `lib/track-geometry/mesh-builder.ts` (297 LOC) + `three` & `@types/three` | Never rendered in production; superseded by `CourseMapCanvas` (2.5D). |
| `features/deck/components/legacy-skill-picker-modal.tsx` (692 LOC) | Unmounted legacy picker; superseded by `CardPickerPopover` + `AceComplementFinder` + `⌘K` reverse lookup. |
| `features/deck/components/recommended-shelf.tsx` | Unmounted; superseded by `AceComplementFinder` + `ParentAutoPick`. |
| `features/parenting/pedigree/pedigree-tree.tsx` (`PedigreeTree` export) + `ancestor-tile.tsx` + `components/factor-pills.tsx` | Unmounted legacy pedigree UI (keep only the small `SparkInput` helper for GGGP slots). |
| `features/collection/components/collection-route-frame.tsx` | Replaced by single persistent Root Layout. |
| `features/landing/landing.module.css` | Replaced by unified Tailwind v4 Graphite design tokens. |
| Duplicate helper functions in `veteran-picker-modal.tsx` (`loadSort`, `loadTab`, `cacheProjection`, etc.) | Already owned by `use-veteran-picker-view-model.ts`. |
| Unwired `MenuIcon` button in `AppShellHeader` | Dead control; replaced by real collapsible Sidebar + Mobile sheet. |

---

## 4. Persistence, URL & Web Worker Compatibility Matrix

### `localStorage` & `IndexedDB` Contract

| Store / Key | Owner Domain | v2 Policy | Notes |
|---|---|---|---|
| `IndexedDB: almondeye_db / veterans` | Veterans / Kyumaru | **Keep verbatim** | KeyPath `trained_chara_id`; keep `almondeye_veterans_updated` event. |
| `presets.v2` | Deck + Track + Parenting | **Keep verbatim** | Core user builds (`DeckPreset[]`). Validate strictly via Zod on load. |
| `almondeye_active_preset_id` | Deck Presets | **Keep verbatim** | Active preset ID. |
| `almondeye_owned_cards` | Collection / Importer | **Keep verbatim** | `Record<cardId, 0..4>`. Keep `almondeye_inventory_updated` event. |
| `almondeye_owned_umas` | Collection / Importer | **Keep verbatim** | `Record<costumeId, [rarity, talent]>`. |
| `almondeye_last_sync` | Importer | **Keep + Fix** | Update on veterans-only imports too. |
| `almondeye_parenting_setup` | Parenting Hub | **Keep verbatim** | Mirror/fallback key for active preset's parenting setup. |
| `almondeye_parent_manual_overrides` | Veterans / Parenting | **Keep verbatim** | Manual `🧬` Parent Candidate overrides. |
| `parent_autopick.v1` | Parent Auto Pick | **Keep verbatim** | Scenario, pal per scenario, enabled skill groups, rental flag. |
| `visualizer.impact-profile.v1` | Race Lab / Rankings / Inspector | **Keep verbatim** | Global reference stats profile for physics scoring. |
| `stamina.v1` | Race Lab (Stamina) | **Keep verbatim** | Saved stamina calculator inputs. |
| `rankings.v1` | Rankings | **Keep verbatim** | Saved `{ styleTab, score }`. |
| `deck_slot_size.v1` | Deck Workspace | **Keep verbatim** | `"compact" | "large"`. |
| `almond_pedigree_zoom` | Parenting Canvas | **Keep verbatim** | Pedigree zoom factor. |
| `almond_theme` | Global Shell | **Keep verbatim** | `"system" | "dark" | "light"`. |
| `pvp_expired_hidden.v1` | PvP Expired Modal | **Keep verbatim** | Dismissed `presetId::eventId` pairs. |
| `almond_controls_collapsed`, `almond_skill_view_mode`, `almond_pedigree_view_mode`, `almond_parent_picker_sort`, `almond_parent_picker_tab`, `almond_ace_finder_*` | UI View Prefs | **Keep or Consolidate** | Safe to consolidate into a clean `almond_ui_prefs.v2` (with 1-time read fallback from old keys). |
| `chain_choices.v1`, `visualizer.v1` | Legacy | **Retire** | `chain_choices.v1` already migrated; `visualizer.v1` superseded by `presets.v2`. |

### URL Routes & Hash Protocols

| URL Pattern | v2 Handling |
|---|---|
| `/#share=<v4>` and `/?share=<v4>` | **Must preserve 100%** (V4 TLV bit-packed codec; add optional `PARENTING` TLV extension in v2). |
| `/#parenting=<deflate>` | **Keep decode compatibility** on `/parenting` (and redirect from `/#parenting=...`). |
| `/import#data=<deflate>` | **Must preserve 100%** (external Kyumaru Rust plugin hardcodes this URL). |
| `/partner#v=<deflate>` | **Must preserve 100%** (shared Partner Card links). |
| `/#main`, `/#parent-deck`, `/#parenting`, `/#visualizer`, `/#stamina`, `/#rankings`, `/#veterans`, `/#collection` | **Client redirect shim** on `/` → canonical v2 routes (`/deck`, `/deck/parent`, `/parenting`, `/race-lab`, `/race-lab/stamina`, `/rankings`, `/veterans`, `/supports`). |

### Web Workers Inventory (v2 Zero-Duplication Contract)

| Worker | Current Built Size | v2 Architecture Contract |
|---|---|---|
| `rankings.worker.ts` | 54 KB (clean) | Keep `postMessage` slice pattern. |
| `stamina.worker.ts` | 15 KB (clean) | Keep `postMessage` input pattern. |
| `parent-auto-pick.worker.ts` | **2.36 MB** (bloated!) | **Remove `registry.ts` static import** → receive data shard via `postMessage` or shared Cache API fetch (<80 KB target). |
| `slot-recommendations.worker.ts` | **2.92 MB** (bloated!) | **Remove `registry.ts` static import** → receive data shard via `postMessage` or Cache API (<80 KB target). |
| `veteran-picker-evaluation.worker.ts` | **2.64 MB** (bloated!) | **Remove `registry.ts` static import** → receive data shard via `postMessage` or Cache API (<80 KB target). |
| **NEW: `card-picker-scoring.worker.ts`** | *(currently runs sync on main thread!)* | Offload `recommendCardsForParent` + `parentCardTargetSkillsMap` (eliminates `250ms` `setTimeout` hack). |
| `tesseract.js` OCR Worker | Lazy (~2 MB model in IDB) | Keep lazy singleton initialization in `features/skill-scan`. |

---

## 5. Data Pipeline v2 & Execution Plan Summary

### Single-Command TypeScript (Bun) DAG (`bun run pipeline`)
Replaces all legacy Python scripts and Node/Bun split execution with a single deterministic, typed DAG:
1. **`stages/fetch-akamaized.ts`** *(pluggable slot — pending user's Akamaized CDN documentation)*: Pulls official game master data / icons / art assets directly from the game's Akamaized CDN with local hash cache & retry/backoff.
2. **`stages/extract-mdb.ts`** (`bun:sqlite`): Extracts `cards`, `characters` (including alt costumes & `growthRates`), `card-effects`, `skills`, `skills-inherit`, `gold-to-white`, `character-evolutions`, `affinity`, `careers`, `g1-calendar`, `g1-races`, `factors-compact`, `succession-factors`, `scenario-links`, `course-flags`, `succession-evo` (`skill_upgrade_succession_skill`), and `skill-level-coef`.
3. **`stages/fetch-translations.ts`**: Auto-fetches & merges Hachimi EN text data + GameTora metadata (with cache, rate limit, retry/backoff, and `titleEn` fix) — zero reliance on stale root `../skills.json` or sibling `../hakuraku/`.
4. **`stages/validate-and-shard.ts`** (**Zod + FK Integrity**): Strips intra-dataset duplication (`skill-meta` duplicate text, `racetracks.data` duplicate arrays, `character-evolutions` duplicate metadata), validates every record & foreign key, and emits content-hashed shards + `manifest.json` (`core`, `parenting`, `visualizer`, `collection`).
5. **`stages/optimize-and-publish-r2.ts`**: Converts `rank/` (154 MB PNG → ~3–5 MB WebP), `skills/`, `statusrank/`, `track_conditions/`, and card/character art to optimized WebP and publishes shards + assets + `manifest.json` to Cloudflare R2 (`https://cdn.almond-eye.tech`, `Cache-Control: immutable`). Supports `--dry-run`.

### Parallel Execution Plan
- **Phase 0 (Safety Gate):** Create `v2` git branch in `almond-eye-db-site`; backup/restore missing `public/assets/*` from `dist/client/assets/`; pin all exact versions in `package.json` (remove `"latest"`); add Biome + GitHub Actions CI (`tsc --noEmit` + `bun test` + `bun run test:ui` + `vinext build`).
- **Parallel Track A — Data Pipeline v2:** Scaffold `pipeline/` Bun DAG + Zod schemas + shard loader in `lib/data/registry.ts` + zero-bundle Web Workers (`parent-auto-pick`, `slot-recommendations`, `veteran-picker-evaluation`) + pluggable `fetch-akamaized` slot.
- **Parallel Track B — UI Shell & Core Primitives v2:** Implement Graphite Dark/Light design tokens, Persistent Root Layout (5-item Sidebar + 5-item Mobile Bar + Global Race Context Bar), Core Skill Row (matching uploaded reference UI without `#id`), Unified `SkillLedger`, Docked Right `SpatialSkillInspector` (dual hover + click), `⌘K` Command Palette + OCR, and `ingestKyumaruData()`.
- **Phase 3 — Vertical Screen Ports & Cleanup:** Port `/deck`, `/race-lab`, `/parenting`, `/rankings`, `/database` (`Supports`, `Characters`, `Veterans + PartnerCard`), `/import`, `/partner`, `/landing`; add `@tanstack/react-virtual` & `card-picker-scoring.worker.ts`; delete all Section 3 dead legacy files and verify 100% test + build green.
