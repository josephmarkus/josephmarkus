export interface DreamsScene {
	/** The slide currently shown: 0 is the moon waiting in the dark. */
	readonly slide: number;
	/** Plays the next press, as the right arrow key does. False while an animation still has to finish. */
	next(): boolean;
	/** Milliseconds until the scene will accept the next press. */
	busyFor(): number;
	/** Builds a slide's state instantly. Only call on a freshly mounted scene. */
	jumpTo(slide: number): void;
	/** Stops painting the canvases, for while the scene is off-screen. */
	setPaused(paused: boolean): void;
	/** Stops every timer and animation frame and empties the root element. */
	destroy(): void;
}

export interface MountOptions {
	/** Listen for → / Space (next) and ← (onBack) on the window. */
	keyboard?: boolean;
	/** Called after every press that moves the scene on. */
	onSlide?: (slide: number) => void;
	/** Called when ← is pressed with keyboard: true. */
	onBack?: () => void;
}

export function mount(root: HTMLElement, options?: MountOptions): DreamsScene;
export const SLIDES: readonly { beat: number; step: number }[];
export const SUBTITLES: readonly string[];
