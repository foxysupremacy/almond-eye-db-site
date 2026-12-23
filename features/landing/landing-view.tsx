import type { ReactNode } from "react";
import CardTypeIcon from "@/app/common/ui/cards/card-type-icon";
import { BrandMark } from "@/app/common/ui/primitives/brand-mark";
import { CharacterPortrait } from "@/app/common/ui/primitives/character-portrait";
import {
  ChevronDownIcon,
  DatabaseIcon,
  DeckIcon,
  FlagIcon,
  LineageIcon,
  LinkIcon,
  ScanTextIcon,
  TimerIcon,
  TrophyIcon,
} from "@/app/common/ui/primitives/icons";
import PaletteToggle from "@/app/components/palette-toggle";
import ThemeToggle from "@/app/components/theme-toggle";
import { LandingImage } from "./components/landing-image";
import { SkillZoneDemo } from "./components/skill-zone-demo";
import type { LandingCharacter, LandingData } from "./types";

function ToolLink({
  href,
  children,
  variant = "link",
}: {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "topbar" | "link";
}) {
  const styles =
    variant === "primary"
      ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-black/15 bg-[var(--turf-fill)] px-5 py-2.5 text-sm font-semibold text-white shadow-[var(--btn-sheen)] transition-colors duration-150 hover:bg-[var(--turf-hover)] active:scale-[0.98]"
      : variant === "secondary"
        ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--line-strong)] bg-[var(--bg-panel)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-1)] shadow-[var(--card-shadow)] transition-colors duration-150 hover:border-[var(--ink-2)] hover:bg-[var(--bg-raised)] active:scale-[0.98]"
        : variant === "topbar"
          ? "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-black/15 bg-[var(--gold)] px-4 py-2 text-xs font-semibold text-[#2E1F08] shadow-[var(--btn-sheen)] transition-colors duration-150 hover:bg-[var(--gold-hover)] active:scale-[0.98] md:min-h-8"
          : "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--turf-ink)] transition-colors duration-150 hover:underline md:min-h-8";

  return (
    <a href={href} className={styles}>
      <span>{children}</span>
      <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90" />
    </a>
  );
}

function PedigreeNode({
  character,
  trainee = false,
  compact = false,
}: {
  character: LandingCharacter | undefined;
  trainee?: boolean;
  compact?: boolean;
}) {
  if (!character) {
    return (
      <div className="flex min-w-0 flex-col items-center pt-3 text-center">
        <LineageIcon className="h-14 w-14 text-[var(--ink-3)]" />
        <span className="mt-2 text-xs text-[var(--ink-2)]">Choose an Uma</span>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-col items-center pt-3 text-center">
      <CharacterPortrait
        src={character.portraitUrl}
        className={
          trainee
            ? "h-[84px] w-[84px] shrink-0"
            : compact
              ? "h-[56px] w-[56px] shrink-0"
              : "h-[68px] w-[68px] shrink-0"
        }
      />
      <span className={`mt-2 font-semibold leading-tight text-[var(--ink-1)] ${compact ? "text-[11px]" : "text-xs"}`}>
        {character.nameEn}
      </span>
      <span lang="ja" className="mt-0.5 max-w-full truncate text-[11px] leading-tight text-[var(--ink-3)]">
        {character.nameJp}
      </span>
    </div>
  );
}

function PedigreePreview({ characters }: { characters: LandingCharacter[] }) {
  const character = (id: number) => characters.find((entry) => entry.id === id);
  return (
    <figure
      className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] sm:p-6"
      aria-label="Example pedigree: Almond Eye as trainee, Kitasan Black and Special Week as parents, with four grandparents"
    >
      <figcaption className="mb-4 text-xs font-medium text-[var(--ink-2)]">
        An example pedigree
      </figcaption>
      <div className="mb-3 text-center text-[11px] font-semibold text-[var(--ink-3)]">
        Grandparents
      </div>
      <div className="grid grid-cols-2 gap-4 sm:gap-6">
        <div className="relative grid grid-cols-2 gap-2 pb-5">
          <PedigreeNode character={character(101301)} compact />
          <PedigreeNode character={character(100301)} compact />
          <div className="pointer-events-none absolute inset-x-1/4 bottom-0 h-3.5 border border-t-0 border-[var(--turf-line)]" />
        </div>
        <div className="relative grid grid-cols-2 gap-2 pb-5">
          <PedigreeNode character={character(101701)} compact />
          <PedigreeNode character={character(100401)} compact />
          <div className="pointer-events-none absolute inset-x-1/4 bottom-0 h-3.5 border border-t-0 border-[var(--turf-line)]" />
        </div>
      </div>

      <div className="relative mt-2 grid grid-cols-2 gap-4 pb-6 sm:gap-6">
        <div className="relative">
          <div className="mx-auto h-4 w-px bg-[var(--turf-line)]" />
          <PedigreeNode character={character(106801)} />
        </div>
        <div className="relative">
          <div className="mx-auto h-4 w-px bg-[var(--turf-line)]" />
          <PedigreeNode character={character(100101)} />
        </div>
        <div className="pointer-events-none absolute inset-x-1/4 bottom-0 h-4 border border-t-0 border-[var(--turf-line)]" />
      </div>

      <div className="relative z-10 mx-auto -mt-2.5 w-fit bg-[var(--bg-panel)] px-2.5 text-[11px] font-semibold text-[var(--ink-3)]">
        Parents
      </div>

      <div className="relative mt-1 flex flex-col items-center">
        <div className="h-4 w-px bg-[var(--turf-line)]" />
        <PedigreeNode character={character(112901)} trainee />
        <div className="mt-2 rounded-md bg-[var(--turf-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--turf-ink)]">
          Trainee
        </div>
      </div>
    </figure>
  );
}

export function LandingFeature({ data }: { data: LandingData }) {
  const heroCards = [data.cards[1], data.cards[0], data.cards[3]].filter((card) => card != null);

  return (
    <div id="top" className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-1)]">
      <a
        href="#landing-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-[var(--turf-fill)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Signature 56px Turf Green Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--topbar-border)] bg-[var(--topbar-bg)] text-[var(--topbar-ink)]">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
          <a href="/landing" className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-[var(--topbar-ink)]" aria-label="AlmondEye DB landing page">
            <BrandMark />
            <span className="text-base sm:text-lg">
              AlmondEye <span className="font-normal text-[var(--topbar-accent)]">DB</span>
            </span>
          </a>

          <nav aria-label="Landing navigation" className="ml-auto hidden items-center gap-6 md:flex">
            <a href="#decks" className="text-xs font-medium text-[var(--topbar-ink)]/85 transition-colors hover:text-[var(--topbar-ink)]">
              Decks
            </a>
            <a href="#parenting" className="text-xs font-medium text-[var(--topbar-ink)]/85 transition-colors hover:text-[var(--topbar-ink)]">
              Parenting
            </a>
            <a href="#visualizer" className="text-xs font-medium text-[var(--topbar-ink)]/85 transition-colors hover:text-[var(--topbar-ink)]">
              Race Lab
            </a>
            <a href="#features" className="text-xs font-medium text-[var(--topbar-ink)]/85 transition-colors hover:text-[var(--topbar-ink)]">
              Tools
            </a>
            <a href="#library" className="text-xs font-medium text-[var(--topbar-ink)]/85 transition-colors hover:text-[var(--topbar-ink)]">
              Database
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <PaletteToggle tone="topbar" />
            <ThemeToggle tone="topbar" />
            <ToolLink href="/deck" variant="topbar">
              Open app
            </ToolLink>
          </div>
        </div>
      </header>

      <main id="landing-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        {/* Hero */}
        <section
          className="grid grid-cols-1 items-center gap-10 py-14 lg:min-h-[560px] lg:grid-cols-[1.1fr_1fr] lg:py-16"
          aria-labelledby="landing-title"
        >
          <div className="relative z-10">
            <p className="inline-flex items-center gap-2 rounded-md border border-[var(--turf-line)] bg-[var(--turf-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--turf-ink)]">
              <FlagIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Uma Musume: Pretty Derby</span>
            </p>
            <h1
              id="landing-title"
              className="mt-5 text-4xl font-bold leading-[1.06] tracking-tight text-[var(--ink-1)] sm:text-5xl lg:text-6xl"
            >
              <span className="block">Build your deck.</span>
              <span className="block text-[var(--turf-ink)]">Know your race.</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-[var(--ink-2)] sm:text-lg">
              Plan support decks, trace 4-generation inheritance, check stamina survival, and inspect skill activation zones on every course.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ToolLink href="/deck" variant="primary">
                Build a deck
              </ToolLink>
              <ToolLink href="#visualizer" variant="secondary">
                Try the visualizer
              </ToolLink>
            </div>
          </div>

          <div
            className="relative mx-auto h-[340px] w-full max-w-[440px] sm:h-[420px] lg:max-w-none"
            aria-label="Almond Eye, Kitasan Black and Fine Motion support card artwork"
          >
            {heroCards.map((card, index) => {
              const posClass =
                index === 0
                  ? "top-16 left-[2%] z-10 -rotate-12"
                  : index === 1
                    ? "top-4 left-[28%] z-30 rotate-2"
                    : "top-20 right-[1%] z-20 rotate-12";
              return (
                <figure
                  key={card.id}
                  className={`absolute w-[42%] overflow-hidden rounded-xl border-4 border-[var(--bg-panel)] bg-[var(--bg-raised)] shadow-[var(--float-shadow)] ${posClass}`}
                >
                  <LandingImage
                    src={card.imgUrl}
                    alt={`${card.nameEn} support card`}
                    width={384}
                    height={512}
                    priority={index === 1}
                    className="block aspect-[3/4] h-auto w-full object-cover"
                  />
                </figure>
              );
            })}
            {!heroCards.length && <BrandMark className="mx-auto mt-20 h-40 w-40 opacity-50" />}
          </div>
        </section>

        {/* Deck Showcase */}
        <section id="decks" className="border-t border-[var(--divider)] py-16 sm:py-20" aria-labelledby="deck-title">
          <div className="max-w-xl">
            <h2 id="deck-title" className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-1)] sm:text-4xl">
              Six cards.
              <br />
              A clearer plan.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--ink-2)]">
              Build your main deck. Find the right support for your parent deck.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-6" aria-label="Example six-card support deck">
            {data.cards.map((card) => (
              <figure key={card.id} className="min-w-0">
                <LandingImage
                  src={card.imgUrl}
                  alt={`${card.nameEn} support card artwork`}
                  width={256}
                  height={342}
                  className="block aspect-[3/4] h-auto w-full rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] object-cover shadow-[var(--card-shadow)]"
                />
                <figcaption className="mt-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[var(--ink-1)]">
                      {card.nameEn}
                    </span>
                    <CardTypeIcon type={card.type} size={18} className="h-[18px] w-[18px] shrink-0 object-contain" />
                  </div>
                  <p lang="ja" title={card.nameJp} className="mt-0.5 truncate text-[11px] text-[var(--ink-3)]">
                    {card.nameJp}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-5 text-xs text-[var(--ink-3)]">
            A sample support deck. Make it yours in the builder.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-8 border-t border-[var(--divider)] pt-8 md:grid-cols-2 md:gap-12">
            <div className="flex items-start gap-4">
              <DeckIcon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--turf-ink)]" />
              <div>
                <h3 className="text-lg font-semibold text-[var(--ink-1)]">Main Deck</h3>
                <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[var(--ink-2)]">
                  Bring your support skills together. See what each card adds, and where your deck overlaps.
                </p>
                <div className="mt-2">
                  <ToolLink href="/deck">Build your deck</ToolLink>
                </div>
              </div>
            </div>
            <div className="flex items-start gap-4">
              <LineageIcon className="mt-0.5 h-6 w-6 shrink-0 text-[var(--turf-ink)]" />
              <div>
                <h3 className="text-lg font-semibold text-[var(--ink-1)]">Parent Deck</h3>
                <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[var(--ink-2)]">
                  Find support cards for the skills you want to inherit, with Parent Auto Pick optimization.
                </p>
                <div className="mt-2">
                  <ToolLink href="/deck/parent">Plan a parent deck</ToolLink>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Parenting Section */}
        <section
          id="parenting"
          className="grid grid-cols-1 items-center gap-10 border-t border-[var(--divider)] py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20"
          aria-labelledby="parenting-title"
        >
          <PedigreePreview characters={data.characters} />
          <div>
            <h2 id="parenting-title" className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-1)] sm:text-4xl">
              Good inheritance
              <br />
              starts with a plan.
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-[var(--ink-2)]">
              Bring parents, grandparents, pink spark forecasts, and support skills into one view before committing to your next run.
            </p>
            <div className="mt-6">
              <ToolLink href="/parenting">Plan your pedigree</ToolLink>
            </div>
          </div>
        </section>

        {/* Track Demo Section */}
        <section id="visualizer" className="border-t border-[var(--divider)] py-16 sm:py-20" aria-labelledby="visualizer-title">
          <div className="max-w-xl">
            <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--turf-ink)]">
              <FlagIcon className="h-4 w-4 shrink-0" />
              <span>Try it on the track</span>
            </p>
            <h2 id="visualizer-title" className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-1)] sm:text-4xl">
              See where your skills
              <br />
              can activate.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--ink-2)]">
              Pick a skill. Follow its activation zones across Tokyo&apos;s 2000m turf course.
            </p>
          </div>
          <SkillZoneDemo data={data.demo} />
        </section>

        {/* Tools Showcase */}
        <section id="features" className="border-t border-[var(--divider)] py-16 sm:py-20" aria-labelledby="features-title">
          <div className="max-w-xl">
            <p className="mb-3 text-xs font-semibold text-[var(--turf-ink)]">
              Telemetry & Analysis
            </p>
            <h2 id="features-title" className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-1)] sm:text-4xl">
              Every tool in the paddock.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--ink-2)]">
              Evaluate character tiers on your exact course, run stamina Monte Carlo simulations, scan Japanese skill screenshots, and share trained parents.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <a
              href="/rankings"
              className="group flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div>
                <TrophyIcon className="h-6 w-6 text-[var(--turf-ink)]" />
                <h3 className="mt-3 text-base font-semibold text-[var(--ink-1)]">
                  Character Rankings
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-2)]">
                  Score every trainee&apos;s unique & evolution skills in Bashin for the active CM, LoH, or custom track.
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-[var(--turf-ink)] group-hover:underline">
                Open Rankings →
              </span>
            </a>

            <a
              href="/race-lab/stamina"
              className="group flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div>
                <TimerIcon className="h-6 w-6 text-[var(--turf-ink)]" />
                <h3 className="mt-3 text-base font-semibold text-[var(--ink-1)]">
                  Race Lab & Stamina
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-2)]">
                  Explore 2.5D course splines, velocity traces, and Monte Carlo stamina survival rates with recovery buckets.
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-[var(--turf-ink)] group-hover:underline">
                Open Stamina Sim →
              </span>
            </a>

            <a
              href="/deck"
              className="group flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div>
                <ScanTextIcon className="h-6 w-6 text-[var(--turf-ink)]" />
                <h3 className="mt-3 text-base font-semibold text-[var(--ink-1)]">
                  ⌘K & OCR Skill Scanner
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-2)]">
                  Paste or photograph Japanese skill names to jump straight to every granting support card and trainee event.
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-[var(--turf-ink)] group-hover:underline">
                Try ⌘K in Workspace →
              </span>
            </a>

            <a
              href="/veterans"
              className="group flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--bg-panel)] p-5 shadow-[var(--card-shadow)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-[var(--sakura)] hover:bg-[var(--bg-raised)] hover:shadow-[var(--card-shadow-hover)]"
            >
              <div>
                <LinkIcon className="h-6 w-6 text-[var(--turf-ink)]" />
                <h3 className="mt-3 text-base font-semibold text-[var(--ink-1)]">
                  Shareable Partner Cards
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-2)]">
                  Export privacy-safe <code className="font-mono">/partner</code> cards with stats, 6 support cards, sparks, G1 wins, and one-click borrow.
                </p>
              </div>
              <span className="mt-4 text-xs font-semibold text-[var(--turf-ink)] group-hover:underline">
                Browse Trained Umas →
              </span>
            </a>
          </div>
        </section>

        {/* Database Section */}
        <section
          id="library"
          className="grid grid-cols-1 items-center gap-10 border-t border-[var(--divider)] py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:py-20"
          aria-labelledby="library-title"
        >
          <div>
            <h2 id="library-title" className="text-3xl font-semibold leading-tight tracking-tight text-[var(--ink-1)] sm:text-4xl">
              Your collection.
              <br />
              Your next build.
            </h2>
            <p className="mt-4 max-w-sm text-base leading-relaxed text-[var(--ink-2)]">
              Keep your support cards, playable characters, and trained Umas close to your plans.
            </p>
          </div>

          <div className="min-w-0 divide-y divide-[var(--divider)] border-y border-[var(--line)]">
            <a
              href="/supports"
              className="group flex min-h-24 items-center gap-5 py-5 transition-colors hover:text-[var(--turf-ink)]"
            >
              <DeckIcon className="h-7 w-7 shrink-0 text-[var(--turf-ink)]" />
              <span className="flex flex-1 flex-col gap-1">
                <strong className="text-lg font-medium text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                  Supports
                </strong>
                <span className="text-xs text-[var(--ink-2)]">
                  Track limit breaks, search granted skills, and add directly to decks.
                </span>
              </span>
              <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90 text-[var(--turf-ink)]" />
            </a>

            <a
              href="/characters"
              className="group flex min-h-24 items-center gap-5 py-5 transition-colors hover:text-[var(--turf-ink)]"
            >
              <DatabaseIcon className="h-7 w-7 shrink-0 text-[var(--turf-ink)]" />
              <span className="flex flex-1 flex-col gap-1">
                <strong className="text-lg font-medium text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                  Characters
                </strong>
                <span className="text-xs text-[var(--ink-2)]">
                  Browse every playable costume, base stats, evolutions, and career G1s.
                </span>
              </span>
              <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90 text-[var(--turf-ink)]" />
            </a>

            <a
              href="/veterans"
              className="group flex min-h-24 items-center gap-5 py-5 transition-colors hover:text-[var(--turf-ink)]"
            >
              <TrophyIcon className="h-7 w-7 shrink-0 text-[var(--turf-ink)]" />
              <span className="flex flex-1 flex-col gap-1">
                <strong className="text-lg font-medium text-[var(--ink-1)] group-hover:text-[var(--turf-ink)]">
                  Trained Umas
                </strong>
                <span className="text-xs text-[var(--ink-2)]">
                  Inspect your Hall of Fame runners, sparks, support cards, and G1 wins.
                </span>
              </span>
              <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90 text-[var(--turf-ink)]" />
            </a>
          </div>

          <div className="col-span-full mt-8 flex flex-col items-start justify-between gap-6 border-t border-[var(--divider)] pt-10 sm:flex-row sm:items-center">
            <h3 className="text-2xl font-semibold tracking-tight text-[var(--ink-1)] sm:text-3xl">
              Make your next deck count.
            </h3>
            <ToolLink href="/deck" variant="primary">
              Open AlmondEye DB
            </ToolLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)] bg-[var(--bg-panel)]">
        <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
          <div className="flex items-center justify-between gap-4">
            <a href="/landing" className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-1)]">
              <BrandMark className="h-7 w-7 lg:h-7 lg:w-7" />
              <span>
                AlmondEye <span className="font-normal text-[var(--turf-ink)]">DB</span>
              </span>
            </a>
            <ToolLink href="#top">Back to top</ToolLink>
          </div>
          <div className="mt-5 flex flex-col items-start justify-between gap-3 text-xs leading-relaxed text-[var(--ink-2)] sm:flex-row sm:items-end">
            <p>
              An unofficial, non-commercial Uma Musume fan tool.
              <br />
              Uma Musume: Pretty Derby and related media belong to Cygames, Inc.
            </p>
            <span className="shrink-0 text-[var(--ink-3)]">© {new Date().getFullYear()} AlmondEye DB</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
