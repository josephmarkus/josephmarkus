type Props = {
	revealed: boolean;
	onToggle: () => void;
	/** Nothing to show — the eye is there, but there is no note behind it. */
	disabled: boolean;
};

const ICON_PROPS = {
	width: 16,
	height: 16,
	viewBox: "0 0 24 24",
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 2,
	strokeLinecap: "round",
	strokeLinejoin: "round",
} as const;

/** Lucide's "eye", inlined so the package has no icon dependency. */
function EyeIcon() {
	return (
		<svg {...ICON_PROPS} aria-hidden="true" data-icon="eye">
			<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
			<circle cx="12" cy="12" r="3" />
		</svg>
	);
}

/** Lucide's "eye-off", inlined. */
function EyeOffIcon() {
	return (
		<svg {...ICON_PROPS} aria-hidden="true" data-icon="eye-off">
			<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
			<path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
			<path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
			<path d="m2 2 20 20" />
		</svg>
	);
}

/** The locker note's eye affix: fixed width and a fixed icon size, so toggling
 *  can't resize the field or shift the note beside it. */
export function LockerNoteReveal({ revealed, onToggle, disabled }: Props) {
	return (
		<button
			type="button"
			onClick={onToggle}
			disabled={disabled}
			aria-pressed={revealed}
			aria-label={revealed ? "Hide note" : "View note"}
			className="locker-note__reveal"
		>
			{revealed ? <EyeOffIcon /> : <EyeIcon />}
		</button>
	);
}
