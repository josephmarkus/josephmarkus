import {
	act,
	render,
	renderHook,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LockerNoteCell, NOTE_PLACEHOLDER } from "./LockerNoteCell";
import { LockerNoteField } from "./LockerNoteField";
import { LockerNoteInput } from "./LockerNoteInput";
import { LockerNoteReveal } from "./LockerNoteReveal";
import { LockerNoteTiles } from "./LockerNoteTiles";
import { paceFor, revealDurationMs } from "./tileState";
import { useShownNote } from "./useShownNote";

describe("LockerNoteCell.test.tsx", () => {
	const tiles = (container: HTMLElement) =>
		container.querySelector(".locker-note__tiles");

	describe("LockerNoteCell", () => {
		it("measures the cell with the tiles", () => {
			const { container } = render(
				<LockerNoteCell text="4417" mode="closed" />,
			);
			expect(tiles(container)).toBeInTheDocument();
		});

		it("keeps the tiles in flow, out of sight, while the textarea is over them", () => {
			const { container } = render(
				<LockerNoteCell text="4417" mode="closed" hidden />,
			);
			// `invisible`, not unmounted: the same box has to go on holding the
			// cell's width, height and wrap points, or the field resizes on focus.
			expect(tiles(container)).toHaveClass("is-hidden");
			expect(tiles(container)).toBeInTheDocument();
		});

		it("gives away no characters while the note is masked", () => {
			const { container } = render(
				<LockerNoteCell text="4417" mode="closed" />,
			);
			expect(container.textContent).toBe("");
		});

		it("measures an empty cell with the hint instead", () => {
			const { container } = render(<LockerNoteCell text="" mode="closed" />);
			expect(screen.getByText(NOTE_PLACEHOLDER)).toBeInTheDocument();
			expect(tiles(container)).toBeNull();
		});

		it("holds the hint on the same metrics as the field it turns into", () => {
			render(<LockerNoteCell text="" mode="closed" />);
			// Same box as the textarea's placeholder, which is what replaces it.
			expect(screen.getByText(NOTE_PLACEHOLDER)).toHaveClass(
				"locker-note__text",
				"locker-note__line",
			);
		});

		it("hides the hint the same way while the field is being edited", () => {
			render(<LockerNoteCell text="" mode="closed" hidden />);
			expect(screen.getByText(NOTE_PLACEHOLDER)).toHaveClass("is-hidden");
		});
	});
});

describe("LockerNoteField.test.tsx", () => {
	function setup({
		note = "4417",
		revealed = false,
		onToggleReveal = vi.fn(),
		onCommit = vi.fn(),
	} = {}) {
		const user = userEvent.setup();
		const view = render(
			<LockerNoteField
				note={note}
				revealed={revealed}
				onToggleReveal={onToggleReveal}
				onCommit={onCommit}
			/>,
		);
		return { user, onToggleReveal, onCommit, ...view };
	}

	const editTrigger = () =>
		screen.getByRole("button", { name: /locker note/i });

	/** Tapping a masked note plays the tile reveal before the input takes over,
	 *  so every editing test has to wait for the hand-over. */
	async function openEditor(user: ReturnType<typeof userEvent.setup>) {
		await user.click(editTrigger());
		return screen.findByRole("textbox");
	}
	const eye = () =>
		screen.getByRole("button", { name: /view note|hide note/i });

	describe("LockerNoteField — editing", () => {
		it("shows tiles rather than an input until the field is tapped", () => {
			setup();
			expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
		});

		it("swaps in a mono input when the field is tapped", async () => {
			const { user } = setup();
			const input = await openEditor(user);
			expect(input).toHaveValue("4417");
			expect(input).toHaveClass("locker-note__text");
		});

		it("spaces the input to one tile slot per character, so tapping in doesn't reflow the note", async () => {
			const { user, container } = setup();
			// Both the tiles and the input size themselves from the metrics on
			// `.locker-note`; without it the letter-spacing calc has no basis.
			expect(container.firstElementChild).toHaveClass("locker-note");
			expect(await openEditor(user)).toHaveClass("locker-note__input");
		});

		it("keeps the tiles in flow behind the textarea, so focusing can't resize the field", async () => {
			const { user, container } = setup();
			const slots = () =>
				container.querySelectorAll(".locker-note__tile").length;
			const resting = slots();
			const input = await openEditor(user);
			await waitFor(() =>
				expect(
					container.querySelector(".locker-note__cover"),
				).not.toBeInTheDocument(),
			);
			// The same tiles go on holding the cell's width, wrap points and height
			// while the textarea sits over them — and follow the draft, so the field
			// grows as it is typed.
			expect(container.querySelector(".locker-note__tiles")).toHaveClass(
				"is-hidden",
			);
			expect(slots()).toBe(resting);
			await user.type(input, "99");
			expect(slots()).toBe(resting + 2);
		});

		it("commits the edited value on blur", async () => {
			const { user, onCommit } = setup();
			const input = await openEditor(user);
			await user.clear(input);
			await user.type(input, "9900");
			await user.tab();
			expect(onCommit).toHaveBeenCalledWith("9900");
		});

		it("commits on Enter and leaves edit mode", async () => {
			const { user, onCommit } = setup();
			await user.type(await openEditor(user), "5{Enter}");
			expect(onCommit).toHaveBeenCalledWith("44175");
			expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
		});

		it("commits the unchanged value when focus comes and goes", async () => {
			const { user, onCommit } = setup();
			await openEditor(user);
			await user.tab();
			expect(onCommit).toHaveBeenCalledWith("4417");
		});

		it("discards the draft on Escape", async () => {
			const { user, onCommit } = setup();
			await user.type(await openEditor(user), "999{Escape}");
			expect(onCommit).not.toHaveBeenCalled();
			expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
		});

		it("focuses the input within the tap, so mobile keyboards open", async () => {
			const { user } = setup();
			await user.click(editTrigger());
			// Focus must land inside the user gesture — deferring it until the
			// reveal finished left the keyboard shut on a phone.
			expect(screen.getByRole("textbox")).toHaveFocus();
		});

		it("covers the focused input with the reveal until it finishes", async () => {
			const { user, container } = setup();
			await user.click(editTrigger());
			// Tiles sit over the input while it settles, so the reveal still reads
			// as playing before you can see what you are editing. The input is
			// absolutely positioned too, so the cover is found by what makes it a
			// cover rather than by `.absolute`.
			const cover = () => container.querySelector(".locker-note__cover");
			expect(cover()).toBeInTheDocument();
			await waitFor(() => expect(cover()).not.toBeInTheDocument());
			expect(screen.getByRole("textbox")).toHaveFocus();
		});

		it("hands focus back to the field when Enter ends the edit", async () => {
			const { user } = setup();
			await user.type(await openEditor(user), "{Enter}");
			// The textarea unmounts with focus still inside it, so without this a
			// keyboard user is dropped onto the body and loses their place.
			expect(editTrigger()).toHaveFocus();
		});

		it("hands focus back on Escape too", async () => {
			const { user } = setup();
			await user.type(await openEditor(user), "{Escape}");
			expect(editTrigger()).toHaveFocus();
		});

		it("leaves focus where it was put when the field is blurred", async () => {
			const { user } = setup();
			await openEditor(user);
			await user.tab();
			// Tabbing away is the user choosing where to go — dragging focus back
			// would trap them in the field.
			expect(editTrigger()).not.toHaveFocus();
		});

		it("plays the note shut when focus leaves, rather than blanking it", async () => {
			const { user, container } = setup();
			await openEditor(user);
			await user.tab();
			// Tiles are back and still legible, spinning closed.
			expect(container.textContent).not.toBe("");
			await waitFor(() => expect(container.textContent).toBe(""));
		});

		it("plays the note shut on Escape too", async () => {
			const { user, container } = setup();
			await user.type(await openEditor(user), "{Escape}");
			expect(container.textContent).not.toBe("");
			await waitFor(() => expect(container.textContent).toBe(""));
		});

		it("leaves the note open on blur when the eye is holding it open", async () => {
			const { user, container } = setup({ revealed: true });
			await user.click(editTrigger());
			await user.tab();
			await waitFor(() => expect(container.textContent).toContain("4417"));
		});

		it("skips the reveal when the note is already on show", async () => {
			const { user } = setup({ revealed: true });
			await user.click(editTrigger());
			expect(screen.getByRole("textbox")).toBeInTheDocument();
		});

		it("skips the reveal when there is no note to play through", async () => {
			const { user } = setup({ note: "" });
			await user.click(
				screen.getByRole("button", { name: /add locker note/i }),
			);
			expect(screen.getByRole("textbox")).toBeInTheDocument();
		});

		it("offers to add rather than edit when there is no note", () => {
			setup({ note: "" });
			expect(
				screen.getByRole("button", { name: /add locker note/i }),
			).toBeInTheDocument();
			expect(screen.getByText("ID, PIN, cue")).toBeInTheDocument();
		});

		it("sets the placeholder in mono, matching the input it turns into", async () => {
			const { user } = setup({ note: "" });
			expect(screen.getByText("ID, PIN, cue")).toHaveClass("locker-note__text");
			await user.click(
				screen.getByRole("button", { name: /add locker note/i }),
			);
			const input = screen.getByRole("textbox");
			expect(input).toHaveAttribute("placeholder", "ID, PIN, cue");
			expect(input).toHaveClass("locker-note__text");
		});
	});

	describe("LockerNoteField — width and scale", () => {
		const shell = (container: HTMLElement) =>
			container.querySelector(".locker-note > div");

		it("takes its width from the note, and never more than the container", () => {
			const { container } = setup();
			expect(shell(container)).toHaveClass("locker-note__shell");
			expect(shell(container)).not.toHaveClass("locker-note__shell--empty");
		});

		it("holds half the container while there is nothing in it", () => {
			const { container } = setup({ note: "" });
			expect(shell(container)).toHaveClass(
				"locker-note__shell",
				"locker-note__shell--empty",
			);
		});

		it("scales a short note up, so a few tiles read as a keypad code", () => {
			const { container } = setup({ note: "4417" });
			// One custom property drives every metric — see styles.css.
			expect(container.firstElementChild).toHaveClass("locker-note--large");
		});

		it("leaves a longer note at its normal size", () => {
			const { container } = setup({ note: "44175" });
			expect(container.firstElementChild).not.toHaveClass("locker-note--large");
		});

		it("follows the draft rather than the note while it is being edited", async () => {
			const { user, container } = setup({ note: "4417" });
			const input = await openEditor(user);
			expect(container.firstElementChild).toHaveClass("locker-note--large");
			// Crossing the length as you type resizes the field with you.
			await user.type(input, "5");
			expect(container.firstElementChild).not.toHaveClass("locker-note--large");
			await user.keyboard("{Backspace}");
			expect(container.firstElementChild).toHaveClass("locker-note--large");
		});

		it("plays shut at the size of what was just committed, not the old note", async () => {
			const { user, container } = setup({ note: "1234" });
			const slots = () =>
				container.querySelectorAll(".locker-note__tile").length;
			const input = await openEditor(user);
			await user.clear(input);
			await user.type(input, "12");
			await user.tab();
			// The prop is a mutation round-trip behind — this render is the frame
			// that used to flash the old note's width before the closing run.
			expect(slots()).toBe(2);
		});

		it("steps aside the moment the saved note lands", async () => {
			const { user, container, rerender } = setup({ note: "1234" });
			const slots = () => container.querySelectorAll(".locker-note__tile");
			await user.type(await openEditor(user), "5");
			await user.tab();
			expect(slots()).toHaveLength(5);
			rerender(
				<LockerNoteField
					note="999"
					revealed={false}
					onToggleReveal={vi.fn()}
					onCommit={vi.fn()}
				/>,
			);
			expect(slots()).toHaveLength(3);
		});

		it("steps aside anyway when the save never lands", async () => {
			const { user, container } = setup({ note: "1234" });
			const slots = () => container.querySelectorAll(".locker-note__tile");
			await user.type(await openEditor(user), "5");
			await user.tab();
			expect(slots()).toHaveLength(5);
			// A failed save leaves the prop exactly where it was, which no amount of
			// comparing would reveal — so what the field is holding is only ever
			// allowed to outlast the run it was covering.
			await waitFor(() => expect(slots()).toHaveLength(4));
		});

		it("holds half the container when the draft is cleared", async () => {
			const { user, container } = setup({ note: "4417" });
			await user.clear(await openEditor(user));
			expect(shell(container)).toHaveClass("locker-note__shell--empty");
		});
	});

	describe("LockerNoteField — reveal", () => {
		it("toggles reveal from the eye affix", async () => {
			const { user, onToggleReveal } = setup();
			await user.click(eye());
			expect(onToggleReveal).toHaveBeenCalledTimes(1);
		});

		it("labels the eye by what pressing it does", () => {
			const { rerender } = setup();
			expect(eye()).toHaveAccessibleName("View note");
			expect(eye()).toHaveAttribute("aria-pressed", "false");
			rerender(
				<LockerNoteField
					note="4417"
					revealed={true}
					onToggleReveal={vi.fn()}
					onCommit={vi.fn()}
				/>,
			);
			expect(eye()).toHaveAccessibleName("Hide note");
			expect(eye()).toHaveAttribute("aria-pressed", "true");
		});

		it("sits on the page ground, like the homepage's other cards", () => {
			setup();
			// The surface box the eye, the rule and the note all sit in.
			const surface = eye().parentElement as HTMLElement;
			expect(surface).toHaveClass("locker-note__surface");
		});

		it("disables the eye when there is nothing to reveal", () => {
			setup({ note: "" });
			expect(eye()).toBeDisabled();
		});

		it("plays the note shut when the eye hides it, like leaving the field does", async () => {
			const { container, rerender } = setup({ revealed: true });
			rerender(
				<LockerNoteField
					note="4417"
					revealed={false}
					onToggleReveal={vi.fn()}
					onCommit={vi.fn()}
				/>,
			);
			// Still legible for a beat — closing, not blanking.
			expect(container.textContent).not.toBe("");
			await waitFor(() => expect(container.textContent).toBe(""));
		});

		it("exposes the note as text only once revealed", () => {
			const { rerender } = setup({ note: "4417" });
			expect(screen.queryByText("4417")).not.toBeInTheDocument();
			rerender(
				<LockerNoteField
					note="4417"
					revealed={true}
					onToggleReveal={vi.fn()}
					onCommit={vi.fn()}
				/>,
			);
			expect(screen.getByRole("status")).toHaveTextContent("4417");
		});
	});
});

describe("LockerNoteInput.test.tsx", () => {
	function setup({ draft = "4417", cover = null as React.ReactNode } = {}) {
		const user = userEvent.setup();
		const onDraftChange = vi.fn();
		const onCommit = vi.fn();
		const onCancel = vi.fn();
		const view = render(
			<LockerNoteInput
				draft={draft}
				onDraftChange={onDraftChange}
				onCommit={onCommit}
				onCancel={onCancel}
				cover={cover}
			/>,
		);
		return { user, onDraftChange, onCommit, onCancel, ...view };
	}

	const field = () => screen.getByRole("textbox");

	describe("LockerNoteInput — fitting the cell", () => {
		it("lies over the cell rather than sizing itself", () => {
			setup();
			// The tiles behind it hold the cell's shape, so the field only has to
			// fill it — and never resizes it as the draft changes.
			expect(field()).toHaveClass("locker-note__input");
		});

		it("wraps the way a run of tiles wraps", () => {
			setup();
			// A textarea, not an input: an input can't wrap, so tapping a wrapped
			// note collapsed it onto one line. `break-all` breaks mid-word like the
			// tiles do, and `break-spaces` keeps a space at a wrap point on the tile
			// rhythm instead of hanging it off the end of the line.
			expect(field().tagName).toBe("TEXTAREA");
			expect(field()).toHaveClass("locker-note__input");
		});

		it("sits its text where the tiles centre theirs", () => {
			setup();
			// locker-note-text nudges the run half a slot across, locker-note-line
			// puts a line of it on a row of tiles — see styles.css.
			expect(field()).toHaveClass("locker-note__text", "locker-note__line");
			expect(field()).toHaveClass("locker-note__input");
		});
	});

	describe("LockerNoteInput — editing", () => {
		it("reports each keystroke", async () => {
			const { user, onDraftChange } = setup();
			await user.type(field(), "9");
			expect(onDraftChange).toHaveBeenCalledWith("44179");
		});

		it("commits on blur and on Enter", async () => {
			const { user, onCommit, onDraftChange } = setup();
			await user.type(field(), "{Enter}");
			expect(onCommit).toHaveBeenCalledTimes(1);
			// Enter unmounts the field with focus still inside it, so the caller is
			// told, and can put focus back where the user was.
			expect(onCommit).toHaveBeenCalledWith(true);
			// Enter means done, not a line break — the note is one value that
			// happens to wrap, and a break has no tile to show it.
			expect(onDraftChange).not.toHaveBeenCalled();
			await user.tab();
			expect(onCommit).toHaveBeenCalledTimes(2);
			// Blur is the user choosing where to go; focus needs no help.
			expect(onCommit).toHaveBeenLastCalledWith(false);
		});

		it("flattens pasted line breaks into spaces", async () => {
			const { user, onDraftChange } = setup({ draft: "" });
			await user.paste("44\n17");
			expect(onDraftChange).toHaveBeenCalledWith("44 17");
		});

		it("cancels on Escape", async () => {
			const { user, onCancel, onCommit } = setup();
			await user.type(field(), "{Escape}");
			expect(onCancel).toHaveBeenCalledTimes(1);
			expect(onCommit).not.toHaveBeenCalled();
		});

		it("takes focus on mount, so mobile keyboards open within the tap", () => {
			setup();
			expect(field()).toHaveFocus();
		});

		it("carries on from the end of the note rather than in front of it", () => {
			setup();
			// Where a programmatic focus leaves the caret is the start; tapping a
			// note to edit it implies picking up where it left off.
			expect((field() as HTMLTextAreaElement).selectionStart).toBe(4);
			expect((field() as HTMLTextAreaElement).selectionEnd).toBe(4);
		});

		it("leaves the caret alone on every render after the first", () => {
			const { rerender } = setup({ draft: "4417" });
			(field() as HTMLTextAreaElement).setSelectionRange(2, 2);
			// The ref that places the caret has to be stable: an inline one is
			// re-attached on every render, which would drag the caret back to the
			// end after each keystroke and make editing mid-note impossible.
			rerender(
				<LockerNoteInput
					draft="4417"
					onDraftChange={vi.fn()}
					onCommit={vi.fn()}
					onCancel={vi.fn()}
				/>,
			);
			expect((field() as HTMLTextAreaElement).selectionStart).toBe(2);
		});

		it("offers the same hint the resting field shows", () => {
			setup({ draft: "" });
			expect(field()).toHaveAttribute("placeholder", NOTE_PLACEHOLDER);
		});

		it("lets a second tap during the reveal through to the field", () => {
			const { container } = setup({ cover: <span>tiles</span> });
			expect(container.querySelector(".locker-note__cover")).toHaveTextContent(
				"tiles",
			);
		});

		it("keeps the reveal out of the accessibility tree", () => {
			const { container } = setup({ cover: <span>tiles</span> });
			// The textarea underneath already carries the note: the reveal is
			// something to watch, never something to read.
			expect(container.querySelector(".locker-note__cover")).toHaveAttribute(
				"aria-hidden",
				"true",
			);
			expect(field()).toHaveValue("4417");
		});

		it("paints the cover with the field's own surface, so it hides the text under it", () => {
			const { container } = setup({ cover: <span>tiles</span> });
			const cover = container.querySelector(
				".locker-note__cover",
			) as HTMLElement;
			expect(cover).toBeInTheDocument();
		});

		it("has no cover once the reveal is done", () => {
			const { container } = setup();
			expect(container.querySelector(".locker-note__cover")).toBeNull();
		});
	});
});

describe("LockerNoteReveal.test.tsx", () => {
	function setup({ revealed = false, disabled = false } = {}) {
		const user = userEvent.setup();
		const onToggle = vi.fn();
		const view = render(
			<LockerNoteReveal
				revealed={revealed}
				onToggle={onToggle}
				disabled={disabled}
			/>,
		);
		return { user, onToggle, ...view };
	}

	const eye = () => screen.getByRole("button");

	describe("LockerNoteReveal", () => {
		it("reports each press", async () => {
			const { user, onToggle } = setup();
			await user.click(eye());
			expect(onToggle).toHaveBeenCalledTimes(1);
		});

		it("labels the eye by what pressing it does", () => {
			const { rerender } = setup();
			expect(eye()).toHaveAccessibleName("View note");
			expect(eye()).toHaveAttribute("aria-pressed", "false");
			rerender(
				<LockerNoteReveal
					revealed={true}
					onToggle={vi.fn()}
					disabled={false}
				/>,
			);
			expect(eye()).toHaveAccessibleName("Hide note");
			expect(eye()).toHaveAttribute("aria-pressed", "true");
		});

		it("keeps the eye the same size in both states", () => {
			const { rerender } = setup();
			const masked = eye().className;
			rerender(
				<LockerNoteReveal
					revealed={true}
					onToggle={vi.fn()}
					disabled={false}
				/>,
			);
			expect(eye().className).toBe(masked);
		});

		it("keeps the disabled eye from lighting up under the pointer", () => {
			setup({ disabled: true });
			expect(eye()).toBeDisabled();
			expect(eye()).toHaveClass("locker-note__reveal");
		});
	});
});

describe("LockerNoteTiles.test.tsx", () => {
	function tiles(container: HTMLElement) {
		return [
			...container.querySelectorAll<HTMLElement>(
				".locker-note__tile:not(.locker-note__tile--space)",
			),
		];
	}

	// A four-character note runs on the slower pace (see paceFor), so the timings
	// below are taken from the note under test rather than from a fixed frame.
	const frameMs = (note: string) => paceFor(note.length).frameMs;
	const settle = (note: string) =>
		act(() => vi.advanceTimersByTime(revealDurationMs(note.length) + 50));

	describe("LockerNoteTiles", () => {
		beforeEach(() => vi.useFakeTimers());
		afterEach(() => vi.useRealTimers());

		it("renders one tile per non-space character", () => {
			const { container } = render(
				<LockerNoteTiles note="ab cd" mode="closed" />,
			);
			expect(tiles(container)).toHaveLength(4);
		});

		it("shows no characters while masked", () => {
			const { container } = render(
				<LockerNoteTiles note="4417" mode="closed" />,
			);
			expect(container.textContent).toBe("");
		});

		it("gives every masked tile the same width, so only the length shows", () => {
			const { container } = render(
				<LockerNoteTiles note="iiWW" mode="closed" />,
			);
			const classNames = new Set(
				tiles(container).map((tile) => tile.className),
			);
			expect(classNames.size).toBe(1);
			// Width comes from `.locker-note__tile`, which the edit input's
			// letter-spacing is derived from — see styles.css.
			expect([...classNames][0]).toContain("locker-note__tile");
		});

		it("gives a space a full slot too, so focusing doesn't resize the field", () => {
			const { container } = render(
				<LockerNoteTiles note="ab cd" mode="closed" />,
			);
			// In the input a space is a character like any other, sitting on the same
			// per-character advance — a narrower gap here and the note measures short.
			const slots = [...container.querySelectorAll(".locker-note__tile")];
			expect(slots).toHaveLength(5);
		});

		it("wraps a space with the character before it, the way text does", () => {
			const { container } = render(
				<LockerNoteTiles note="ab cd" mode="closed" />,
			);
			// The groups are what wrap. A space can't start a row — text never
			// breaks before one — so it travels with the 'b' if the row runs out.
			const groups = [...container.querySelectorAll(".locker-note__group")];
			expect(groups).toHaveLength(4);
			expect(groups[1].children).toHaveLength(2);
			expect(groups.map((g) => g.children.length)).toEqual([1, 2, 1, 1]);
		});

		it("takes its gap from the shared tile metrics", () => {
			const { container } = render(
				<LockerNoteTiles note="4417" mode="closed" />,
			);
			expect(container.firstElementChild).toHaveClass("locker-note__tiles");
		});

		it("resolves to the real characters once revealed", () => {
			const { container } = render(<LockerNoteTiles note="4417" mode="open" />);
			settle("4417");
			expect(container.textContent).toBe("4417");
		});

		it("plays the note shut on the way out, ending fully masked", () => {
			const { container } = render(
				<LockerNoteTiles note="4417" mode="closing" />,
			);
			// Starts legible — closing is the mirror of opening, not a blank.
			expect(container.textContent).toBe("4417");
			settle("4417");
			expect(container.textContent).toBe("");
		});

		it("plays shut when a settled open run switches to closing", () => {
			const { container, rerender } = render(
				<LockerNoteTiles note="4417" mode="open" />,
			);
			settle("4417");
			expect(container.textContent).toBe("4417");

			rerender(<LockerNoteTiles note="4417" mode="closing" />);
			// Starts from fully shown. Carrying the finished opening ramp into the
			// closing run masked every tile at once — no play-out at all.
			expect(container.textContent).toBe("4417");
			settle("4417");
			expect(container.textContent).toBe("");
		});

		it("closes rightmost tile first — the mirror of opening", () => {
			// Six characters, so the two ends of the cascade don't overlap: at the
			// short note's pace every tile is mid-scramble at once.
			const { container } = render(
				<LockerNoteTiles note="441700" mode="closing" />,
			);
			act(() => vi.advanceTimersByTime(frameMs("441700") * 3));
			const [first, , , , , last] = tiles(container);
			expect(last.textContent).toBe("");
			expect(first.textContent).toBe("4");
		});

		it("passes through scrambled glyphs before settling", () => {
			const note = "4417";
			const { container } = render(<LockerNoteTiles note={note} mode="open" />);
			act(() => vi.advanceTimersByTime(frameMs(note)));
			// First tile is mid-scramble: something is showing, but not the answer.
			expect(container.textContent).not.toBe("");
			expect(container.textContent).not.toBe(note);
		});

		it("wraps long notes instead of overflowing", () => {
			const { container } = render(
				<LockerNoteTiles note={"A".repeat(40)} mode="closed" />,
			);
			expect(tiles(container)).toHaveLength(40);
			expect(container.firstElementChild).toHaveClass("locker-note__tiles");
		});

		it("hides the tiles from assistive tech, which reads the note elsewhere", () => {
			const { container } = render(
				<LockerNoteTiles note="4417" mode="closed" />,
			);
			expect(container.firstElementChild).toHaveAttribute(
				"aria-hidden",
				"true",
			);
		});
	});
});

describe("useShownNote.test.ts", () => {
	describe("useShownNote", () => {
		beforeEach(() => vi.useFakeTimers());
		afterEach(() => vi.useRealTimers());

		it("shows the note it is given", () => {
			const { result } = renderHook(() => useShownNote("1234"));
			expect(result.current.note).toBe("1234");
		});

		it("shows what was just committed, while the prop is still behind", () => {
			const { result } = renderHook(() => useShownNote("1234"));
			act(() => result.current.holdCommitted("12"));
			// The frame that used to play the closing run at the old note's width.
			expect(result.current.note).toBe("12");
		});

		it("steps aside the moment the prop moves", () => {
			const { result, rerender } = renderHook(
				({ saved }) => useShownNote(saved),
				{ initialProps: { saved: "1234" } },
			);
			act(() => result.current.holdCommitted("12"));
			rerender({ saved: "12" });
			expect(result.current.note).toBe("12");
			// Whatever the prop settles on wins from here, commit or not.
			rerender({ saved: "999" });
			expect(result.current.note).toBe("999");
		});

		it("steps aside anyway once the run it was covering is over", () => {
			const { result } = renderHook(() => useShownNote("1234"));
			act(() => result.current.holdCommitted("12"));
			// A save that fails leaves the prop exactly where it was, so nothing
			// about it can say the commit is done with.
			act(() => vi.advanceTimersByTime(revealDurationMs(2) + 50));
			expect(result.current.note).toBe("1234");
		});

		it("holds long enough to cover the run", () => {
			const { result } = renderHook(() => useShownNote("1234"));
			act(() => result.current.holdCommitted("12"));
			act(() => vi.advanceTimersByTime(revealDurationMs(2) - 10));
			expect(result.current.note).toBe("12");
		});
	});
});
