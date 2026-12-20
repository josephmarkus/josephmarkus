import type { DreamsScene } from "@josephmarkus/dreams-scene";
import "@josephmarkus/dreams-scene/scene.css";
import { SUBTITLES } from "@josephmarkus/dreams-scene/subtitles";
import {
	LANGUAGES,
	TRANSLATIONS,
} from "@josephmarkus/dreams-scene/translations";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import "./DreamsPlayer.css";

type Props = {
	/** "inline": a card on the timeline. "page": the standalone /dreams route. */
	mode: "inline" | "page";
	/**
	 * Inline only: a still shown in place of the scene. With one, the engine isn't loaded until the
	 * viewer presses Start, which brings up the first slide.
	 */
	poster?: { src: string; srcSet: string };
};

const TOTAL = SUBTITLES.length;
const VIDEO_URL = "https://youtu.be/hlF9CM7DgRE";

/** Subtitle languages: English is the talk's own words, the rest are the video's translated captions. */
const LANG_KEY = "dreams-subtitle-language";
const textFor = (lang: string) => TRANSLATIONS[lang] ?? SUBTITLES;
const languageOf = (code: string) =>
	LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
/** A saved choice first, then the first of the browser's languages we have, else English. */
const initialLanguage = () => {
	try {
		const saved = localStorage.getItem(LANG_KEY);
		if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
	} catch {}
	for (const tag of navigator.languages ?? []) {
		const code = tag.toLowerCase().split("-")[0];
		if (LANGUAGES.some((l) => l.code === code)) return code;
	}
	return "en";
};

/** Slides are shown and linked 1-based ("Slide 9 / 18", /dreams#9); the engine counts from 0. */
const fromHash = (hash: string) => {
	const n = Number.parseInt(hash.replace("#", ""), 10);
	return Number.isFinite(n) ? Math.min(TOTAL - 1, Math.max(0, n - 1)) : 0;
};

export default function DreamsPlayer({ mode, poster }: Props) {
	const playerRef = useRef<HTMLDivElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const subtitleRef = useRef<HTMLDivElement>(null);
	const sceneRef = useRef<DreamsScene | null>(null);
	const mountRef = useRef<
		typeof import("@josephmarkus/dreams-scene").mount | null
	>(null);
	const backRef = useRef(() => {});
	// Inline, the scene costs nothing until someone engages with it, and nothing while it's off-screen.
	const engagedRef = useRef(mode === "page");
	const visibleRef = useRef(true);
	const applyPause = useCallback(() => {
		const offscreen = !visibleRef.current && !document.fullscreenElement;
		sceneRef.current?.setPaused(
			mode === "inline" && (!engagedRef.current || offscreen),
		);
	}, [mode]);
	const engage = useCallback(() => {
		engagedRef.current = true;
		applyPause();
	}, [applyPause]);
	const [slide, setSlide] = useState(0);
	/** How long the current slide's animation runs, so its pill can fill over exactly that time. */
	const [fillMs, setFillMs] = useState(0);
	const [ready, setReady] = useState(false);
	/** Whether the engine has been asked for: at once, unless a poster stands in until Start. */
	const [requested, setRequested] = useState(!(mode === "inline" && poster));
	const [busy, setBusy] = useState(false);
	const [fullscreen, setFullscreen] = useState(false);
	const [canFullscreen, setCanFullscreen] = useState(true);
	const [hidden, setHidden] = useState(false);
	// English on the server and the first render, so hydration matches; then the viewer's language.
	const [lang, setLang] = useState("en");
	useEffect(() => setLang(initialLanguage()), []);
	const chooseLanguage = (code: string) => {
		setLang(code);
		try {
			localStorage.setItem(LANG_KEY, code);
		} catch {}
	};
	const lines = textFor(lang);
	const overlay = mode === "page" || fullscreen;

	// Next is disabled exactly while the slide animates: until the engine's lock runs out, checked
	// again at that moment in case the scene has extended it.
	const busyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const trackBusy = useCallback(() => {
		clearTimeout(busyTimer.current);
		const ms = sceneRef.current?.busyFor() ?? 0;
		setBusy(ms > 0);
		if (ms > 0) busyTimer.current = setTimeout(trackBusy, ms + 20);
	}, []);
	useEffect(() => () => clearTimeout(busyTimer.current), []);

	const show = useCallback(
		(n: number) => {
			setSlide(n);
			setFillMs(0);
			setBusy(n > 0);
			// The engine reports the press before it sets its lock, so read the lock a tick later.
			setTimeout(() => {
				setFillMs(sceneRef.current?.busyFor() ?? 0);
				trackBusy();
			}, 0);
			if (mode === "page")
				history.replaceState(null, "", n > 0 ? `#${n + 1}` : location.pathname);
		},
		[mode, trackBusy],
	);

	// Going back, or skipping more than one press ahead, rebuilds the scene and lays the target
	// slide down instantly: the engine only animates forwards, one press at a time.
	const rebuild = useCallback(
		(n: number) => {
			const mount = mountRef.current;
			const root = stageRef.current;
			if (!mount || !root) return;
			sceneRef.current?.destroy();
			const scene = mount(root, {
				keyboard: mode === "page",
				onSlide: show,
				onBack: () => backRef.current(),
			});
			sceneRef.current = scene;
			applyPause();
			scene.jumpTo(n);
			show(n);
		},
		[mode, show, applyPause],
	);

	const next = () => {
		if (!requested) {
			// The poster's Start: load the scene and show its first slide.
			engagedRef.current = true;
			setRequested(true);
			return;
		}
		engage();
		sceneRef.current?.next();
	};

	const back = () => {
		const current = sceneRef.current?.slide ?? 0;
		if (current === 0) return;
		engagedRef.current = true;
		rebuild(current - 1);
	};
	// The engine's ← key calls back through this, so it never holds a stale `rebuild`.
	backRef.current = back;

	const goTo = (n: number) => {
		// Like Next, the pills wait for the current slide to finish.
		if (n === slide || busy) return;
		if (n === slide + 1) next();
		else {
			engagedRef.current = true;
			rebuild(n);
		}
	};

	// Mount the engine (loaded on demand: it's most of this island's weight).
	useEffect(() => {
		if (!requested) return;
		let cancelled = false;
		import("@josephmarkus/dreams-scene").then(({ mount }) => {
			if (cancelled) return;
			mountRef.current = mount;
			rebuild(mode === "page" ? fromHash(location.hash) : 0);
			setReady(true);
		});
		return () => {
			cancelled = true;
			sceneRef.current?.destroy();
			sceneRef.current = null;
		};
	}, [mode, rebuild, requested]);

	// Inline, track whether the card is on screen (see applyPause).
	useEffect(() => {
		if (mode !== "inline" || !playerRef.current) return;
		const io = new IntersectionObserver(([entry]) => {
			visibleRef.current = entry.isIntersecting;
			applyPause();
		});
		io.observe(playerRef.current);
		return () => io.disconnect();
	}, [mode, applyPause]);

	// Fullscreen: element fullscreen where the browser has it (not iPhone Safari).
	useEffect(() => {
		setCanFullscreen(
			Boolean(
				document.fullscreenEnabled && playerRef.current?.requestFullscreen,
			),
		);
		const onChange = () =>
			setFullscreen(document.fullscreenElement === playerRef.current);
		document.addEventListener("fullscreenchange", onChange);
		return () => document.removeEventListener("fullscreenchange", onChange);
	}, []);

	const toggleFullscreen = () => {
		if (document.fullscreenElement) document.exitFullscreen();
		else playerRef.current?.requestFullscreen();
	};

	// Arrow keys while fullscreen inline (the page mode has the engine's own listener).
	useEffect(() => {
		if (!fullscreen || mode === "page") return;
		const onKey = (e: KeyboardEvent) => {
			if (e.code === "ArrowRight") next();
			else if (e.code === "ArrowLeft") back();
		};
		addEventListener("keydown", onKey);
		return () => removeEventListener("keydown", onKey);
	});

	// Over the scene, the controls stay put until the viewer hides them with their own button;
	// then a tap, click or key anywhere brings them back.
	const hideControls = () => {
		if (document.activeElement instanceof HTMLElement)
			document.activeElement.blur();
		setHidden(true);
	};
	useEffect(() => {
		if (!overlay) setHidden(false);
	}, [overlay]);
	useEffect(() => {
		if (!hidden) return;
		const show = () => setHidden(false);
		// Added after this click has finished, so the press on Hide doesn't undo itself.
		const id = setTimeout(() => {
			addEventListener("pointerdown", show);
			addEventListener("keydown", show);
		}, 0);
		return () => {
			clearTimeout(id);
			removeEventListener("pointerdown", show);
			removeEventListener("keydown", show);
		};
	}, [hidden]);

	// Touch screens draw no lasting scrollbar, whatever the CSS asks, so the subtitle box keeps its
	// own: a thumb sized and placed from the scroll position, and a fade at either edge while
	// there's more text past it.
	const updateScrollCue = useCallback(() => {
		const el = subtitleRef.current;
		const box = el?.parentElement;
		if (!el || !box) return;
		const { scrollTop, scrollHeight, clientHeight } = el;
		const overflows = scrollHeight > clientHeight + 1;
		box.toggleAttribute("data-overflows", overflows);
		el.toggleAttribute("data-above", overflows && scrollTop > 1);
		el.toggleAttribute(
			"data-more",
			overflows && scrollTop + clientHeight < scrollHeight - 1,
		);
		if (!overflows) return;
		box.style.setProperty(
			"--thumb-size",
			`${(clientHeight / scrollHeight) * 100}%`,
		);
		box.style.setProperty("--thumb-at", `${(scrollTop / scrollHeight) * 100}%`);
	}, []);
	useEffect(() => {
		const el = subtitleRef.current;
		if (!el) return;
		const ro = new ResizeObserver(updateScrollCue);
		ro.observe(el);
		return () => ro.disconnect();
	}, [updateScrollCue]);

	// Each slide's script starts at the top of the subtitle box: reset before paint, so the new
	// text never shows at the old scroll position.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs on every slide change by design
	useLayoutEffect(() => {
		if (subtitleRef.current) subtitleRef.current.scrollTop = 0;
		updateScrollCue();
	}, [slide]);

	// A cross-fade in place: the outgoing text stays exactly where the reader had scrolled it
	// (offset by that scroll), fading out, while the incoming text fades in from its top.
	const [subtitles, setSubtitles] = useState<{
		current: number;
		leaving: number | null;
		scrolled: number;
	}>({
		current: slide,
		leaving: null,
		scrolled: 0,
	});
	if (subtitles.current !== slide)
		setSubtitles({
			current: slide,
			leaving: subtitles.current,
			scrolled: subtitleRef.current?.scrollTop ?? 0,
		});

	const atStart = slide === 0;
	/** "Start" leads the talk off: the poster's button inline, the first slide's on /dreams. */
	const showStart = poster && mode === "inline" ? !requested : atStart;
	/**
	 * Before Start (inline, with a poster) only the poster, Start and the screen buttons show; Start
	 * unfolds the subtitles, counter and pills. "revealing" keeps them clipped while they open up.
	 */
	const [intro, setIntro] = useState<"waiting" | "revealing" | null>(
		poster && mode === "inline" ? "waiting" : null,
	);
	useEffect(() => {
		if (!requested) return;
		setIntro((now) => (now === "waiting" ? "revealing" : now));
		// Until the rows have opened (see the reveal timings in the CSS).
		const id = setTimeout(() => setIntro(null), 1200);
		return () => clearTimeout(id);
	}, [requested]);
	const waiting = intro === "waiting";
	/** Start pressed, scene still downloading. */
	const loading = Boolean(poster) && requested && !ready;

	// The subtitle box hugs the opening line, then opens up on Start (and closes again back at the
	// start). Its height goes between "fits the text" and a fixed size, which CSS can't animate in
	// every browser, so the change is played with the Web Animations API from the last height seen.
	const subtitleHeight = useRef(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs when the talk starts or returns to the start
	useLayoutEffect(() => {
		const el = subtitleRef.current;
		if (!el) return;
		const from = subtitleHeight.current;
		const to = el.getBoundingClientRect().height;
		subtitleHeight.current = to;
		if (
			!from ||
			from === to ||
			matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		el.animate([{ height: `${from}px` }, { height: `${to}px` }], {
			duration: 500,
			easing: "cubic-bezier(0.22, 1, 0.36, 1)",
		});
	}, [atStart]);

	const atEnd = slide === TOTAL - 1;

	return (
		<div
			ref={playerRef}
			className="dreams-player"
			data-mode={mode}
			data-overlay={overlay || undefined}
			data-hidden={hidden || undefined}
			data-intro={intro ?? undefined}
		>
			<div className="dreams-player__screen">
				<div ref={stageRef} className="dreams-player__stage" />
				{poster && mode === "inline" && (
					<img
						className="dreams-player__poster"
						src={poster.src}
						srcSet={poster.srcSet}
						sizes="(max-width: 46rem) calc(100vw - 4rem), 42rem"
						alt="Freud vs Jung on dreams"
						data-gone={ready || undefined}
						loading="lazy"
						decoding="async"
					/>
				)}
				{!ready && !poster && (
					<p className="dreams-player__loading">Loading the night…</p>
				)}
				{loading && (
					<p
						className="dreams-player__loading"
						data-over-poster=""
						role="status"
					>
						<span>
							Loading
							<span className="dreams-player__dots" aria-hidden="true">
								<span>.</span>
								<span>.</span>
								<span>.</span>
							</span>
						</span>
					</p>
				)}
			</div>

			<div className="dreams-player__chrome">
				<div className="dreams-player__subtitle-box" inert={waiting}>
					<div
						ref={subtitleRef}
						className="dreams-player__subtitle"
						data-started={!atStart || undefined}
						aria-live="polite"
						onScroll={updateScrollCue}
						// biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so keyboard users need to reach it
						tabIndex={0}
					>
						{subtitles.leaving !== null && (
							<p
								key={subtitles.leaving}
								className="dreams-player__line"
								data-leaving=""
								aria-hidden="true"
								lang={lang}
								onAnimationEnd={() =>
									setSubtitles((s) => ({ ...s, leaving: null }))
								}
							>
								<span
									className="dreams-player__scrolled"
									style={{ translate: `0 ${-subtitles.scrolled}px` }}
								>
									{subtitles.leaving === 0 && <SubtitlesTag lang={lang} />}
									{lines[subtitles.leaving]}
								</span>
							</p>
						)}
						<p key={slide} className="dreams-player__line" lang={lang}>
							{slide === 0 && <SubtitlesTag lang={lang} />}
							{lines[slide]}
						</p>
					</div>
					<span className="dreams-player__scrollbar" aria-hidden="true" />
				</div>

				<div className="dreams-player__controls">
					<button
						type="button"
						className="dreams-player__button dreams-player__button--prev"
						onClick={back}
						disabled={atStart || !ready}
						data-hidden={atStart || undefined}
						aria-label="Previous slide"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="m15 18-6-6 6-6" />
						</svg>
					</button>

					<p
						className="dreams-player__counter"
						aria-hidden={waiting || undefined}
					>
						Slide {slide + 1} / {TOTAL}
					</p>

					<button
						type="button"
						className="dreams-player__button dreams-player__button--next"
						onClick={next}
						disabled={atEnd || (requested && !ready)}
						aria-disabled={busy || undefined}
						aria-label={showStart ? "Start" : "Next slide"}
						title={busy ? "Wait for the slide to finish" : undefined}
					>
						{/* Always rendered, so it can fade and fold away once the talk has begun. */}
						<span
							className="dreams-player__label"
							data-hidden={!showStart || undefined}
							aria-hidden="true"
						>
							Start
						</span>
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<path d="m9 18 6-6-6-6" />
						</svg>
					</button>

					<span className="dreams-player__spacer" />

					{/* The same talk, narrated, on YouTube (the card on the home page links it already). */}
					{mode === "page" && (
						<a
							className="dreams-player__button"
							href={VIDEO_URL}
							target="_blank"
							rel="noopener noreferrer"
							title="Watch the video on YouTube"
						>
							<span className="visually-hidden">
								Watch the video on YouTube (opens in a new tab)
							</span>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<rect x="2" y="5" width="20" height="14" rx="4" />
								<path d="m10 9 5 3-5 3z" />
							</svg>
						</a>
					)}

					{/* A native select (so it works with every keyboard, screen reader and touch picker), laid
    invisibly over a pill that shows the language's code. */}
					<label className="dreams-player__button dreams-player__language">
						<svg viewBox="0 0 24 24" aria-hidden="true">
							<circle cx="12" cy="12" r="10" />
							<path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
						</svg>
						<span aria-hidden="true">{lang.toUpperCase()}</span>
						<select
							value={lang}
							onChange={(e) => chooseLanguage(e.target.value)}
							aria-label="Subtitle language"
						>
							{LANGUAGES.map((l) => (
								<option key={l.code} value={l.code} lang={l.code}>
									{l.name}
								</option>
							))}
						</select>
					</label>

					{overlay && (
						<button
							type="button"
							className="dreams-player__button"
							onClick={hideControls}
						>
							<span className="visually-hidden">Hide controls</span>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M10.7 5.1A10 10 0 0 1 12 5c7 0 10 7 10 7a13 13 0 0 1-1.7 2.7M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" />
							</svg>
						</button>
					)}

					{mode === "inline" &&
						(canFullscreen ? (
							<button
								type="button"
								className="dreams-player__button"
								onClick={toggleFullscreen}
							>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									{fullscreen ? (
										<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
									) : (
										<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
									)}
								</svg>
								<span>{fullscreen ? "Exit full screen" : "Full screen"}</span>
							</button>
						) : (
							<a
								className="dreams-player__button"
								href={`/dreams#${slide + 1}`}
							>
								<svg viewBox="0 0 24 24" aria-hidden="true">
									<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
								</svg>
								<span>Full screen</span>
							</a>
						))}
					{mode === "page" && (
						<a className="dreams-player__button" href="/">
							<span className="visually-hidden">Back to Joseph Markus</span>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M18 6 6 18M6 6l12 12" />
							</svg>
						</a>
					)}
				</div>

				<ol className="dreams-player__pills" inert={waiting}>
					{SUBTITLES.map((_, n) => {
						// Nothing is selected until the scene is up.
						let state = "upcoming";
						if (ready && n < slide) state = "done";
						else if (ready && n === slide) state = "current";
						return (
							// biome-ignore lint/suspicious/noArrayIndexKey: slides are positional
							<li key={n}>
								<button
									type="button"
									className="dreams-player__pill"
									data-state={state}
									aria-label={`Slide ${n + 1}`}
									aria-current={state === "current" ? "step" : undefined}
									onClick={() => goTo(n)}
									disabled={!ready}
									aria-disabled={(busy && n !== slide) || undefined}
									title={
										busy && n !== slide
											? "Wait for the slide to finish"
											: undefined
									}
								>
									{loading && n === 0 && (
										// No byte count for a module import, so the bar eases most of the way and
										// the scene's arrival completes it (slide 1's fill is instant).
										<span className="dreams-player__fill" data-loading="" />
									)}
									{state === "current" && (
										// Keyed on the slide and duration, so the fill restarts with every press.
										<span
											key={`${slide}-${fillMs}`}
											className="dreams-player__fill"
											style={{ animationDuration: `${fillMs}ms` }}
										/>
									)}
									{n < slide && (
										// A fresh element as the pill finishes, so its solid fill fades down to the done colour.
										<span
											key="done"
											className="dreams-player__fill"
											data-done=""
										/>
									)}
								</button>
							</li>
						);
					})}
				</ol>
			</div>
		</div>
	);
}

/** Before the start, says what the text under the scene is: the talk's own words, slide by slide. */
function SubtitlesTag({ lang }: { lang: string }) {
	const { label } = languageOf(lang);
	// French puts a (no-break) space before a colon; Japanese uses a full-width colon.
	const colon = lang === "ja" ? "：" : lang === "fr" ? "\u00a0: " : ": ";
	return (
		<span className="dreams-player__tag">
			{label}
			{colon}
		</span>
	);
}
