import { parseDuration } from '../util/cssUnits.ts';
import { formatNumber } from '../util/htmlAttr.ts';
import { getFootnote } from '../util/utility.ts';

const popoverDelayMouseenterDefault = '100ms';
const popoverDelayMouseleaveDefault = '500ms';

export default class extends HTMLElement {
	/* Light DOM elements */
	readonly #$anchor: HTMLAnchorElement;
	readonly #$popoverContentSlotted: HTMLElement;

	/* Shadow DOM elements */
	readonly #$popover: HTMLElement;

	/* Attributes */
	#ignoreSelectors: string | undefined;
	#popoverLabel: string | undefined;
	#popoverDelayMouseenter: string | undefined;
	#popoverDelayMouseleave: string | undefined;

	/* etc */
	#popoverTimeoutId?: NodeJS.Timeout; // ポップオーバーを表示する際のタイマーの識別 ID（`clearTimeout()` で使用）

	static get observedAttributes(): string[] {
		return ['ignore', 'popover-label', 'popover-delay-mouseenter', 'popover-delay-mouseleave'];
	}

	constructor() {
		super();

		const htmlString = `
			<slot name="anchor"></slot>
			<div popover="" id="popover" part="popover">
				<div part="popover__content">
					<slot name="popover__content"></slot>
				</div>
				<button type="button" popovertarget="popover" popovertargetaction="hide" part="popover__hide">
					<slot name="popover__hide">Close</slot>
				</button>
			</div>
		`;

		const cssString = `
			:host {
				display: inline flow-root;
			}

			slot[name="anchor"]::slotted(:any-link) {
				anchor-name: --footnote-reference;
				cursor: default;
			}

			[part~="popover"] {
				all: initial;
				position: absolute;
				position-anchor: --footnote-reference;
				position-area: block-end span-inline-end;
				position-try: flip-inline;
				position-try-order: most-inline-size;
				container-type: anchored;
				border: revert;
				background-color: revert;
				padding: revert;
				overflow: revert;
				color: revert;

				&:not(:popover-open) {
					display: none;
				}
			}
		`;

		const shadow = this.attachShadow({ mode: 'open' });
		shadow.setHTMLUnsafe(htmlString);

		const css = new CSSStyleSheet();
		css.replaceSync(cssString);
		shadow.adoptedStyleSheets.push(css);

		this.#$popover = shadow.querySelector<HTMLElement>('#popover')!;

		/* Light DOM 側のアンカー要素 */
		const $anchor = shadow.querySelector<HTMLSlotElement>('slot[name="anchor"]')!.assignedNodes().at(0);
		if ($anchor === undefined) {
			throw new Error(`Element \`[slot=anchor]\` not found: \`${this.outerHTML.trim()}\``);
		}
		if (!($anchor instanceof HTMLAnchorElement)) {
			throw new TypeError(`Element \`${($anchor.cloneNode(false) as HTMLElement).outerHTML.trim()}\` must be a \`<a>\` element`);
		}
		$anchor.role = 'button';
		$anchor.ariaExpanded = 'false'; // popovertarget's mapping <https://www.w3.org/TR/html-aam-1.0/#att-popovertarget>
		this.#$anchor = $anchor;

		/* 脚注をクローンするための器を用意する */
		const $popoverContentSlotted = document.createElement('div');
		$popoverContentSlotted.slot = 'popover__content';
		this.append($popoverContentSlotted);
		this.#$popoverContentSlotted = $popoverContentSlotted;

		/* 閉じるボタンのカスタマイズ；Light DOM 側は <template> 要素なので Shadow DOM への埋め込みは <slot> に頼らず自前処理で行う */
		const $popoverHideButtonTemplate = shadow.querySelector<HTMLSlotElement>('slot[name="popover__hide"]')!.assignedNodes().at(0);
		if ($popoverHideButtonTemplate !== undefined) {
			if (!($popoverHideButtonTemplate instanceof HTMLTemplateElement)) {
				throw new TypeError(`Element \`${($popoverHideButtonTemplate.cloneNode(false) as HTMLElement).outerHTML.trim()}\` must be a \`<template>\` element`);
			}

			shadow.querySelector<HTMLButtonElement>('[part~="popover__hide"]')!.append($popoverHideButtonTemplate.content);
		}
	}

	connectedCallback(): void {
		if (this.#ignoreSelectors === undefined) /* 除外セレクター設定時は先に attributeChangedCallback() で処理されている */ {
			const $footnoteClone = getFootnote(this.#$anchor);
			this.#$popoverContentSlotted.replaceChildren(...$footnoteClone.childNodes);
		}

		this.#$anchor.addEventListener('click', this.#anchorClickEvent);
		this.#$anchor.addEventListener('pointerenter', this.#anchorPointerenterEvent, { passive: true });
		this.#$anchor.addEventListener('pointerleave', this.#anchorPointerleaveEvent, { passive: true });

		this.#$popover.addEventListener('toggle', this.#popoverToggleEvent, { passive: true });
		this.#$popover.addEventListener('click', this.#popoverClickEvent, { passive: true });
		this.#$popover.addEventListener('pointerenter', this.#popoverPointerenterEvent, { passive: true });
		this.#$popover.addEventListener('pointerleave', this.#popoverPointerleaveEvent, { passive: true });
	}

	disconnectedCallback(): void {
		this.#$anchor.removeEventListener('click', this.#anchorClickEvent);
		this.#$anchor.removeEventListener('pointerenter', this.#anchorPointerenterEvent);
		this.#$anchor.removeEventListener('pointerleave', this.#anchorPointerleaveEvent);

		this.#$popover.removeEventListener('toggle', this.#popoverToggleEvent);
		this.#$popover.removeEventListener('click', this.#popoverClickEvent);
		this.#$popover.removeEventListener('pointerenter', this.#popoverPointerenterEvent);
		this.#$popover.removeEventListener('pointerleave', this.#popoverPointerleaveEvent);
	}

	attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
		switch (name) {
			case 'ignore': {
				this.ignore = newValue ?? undefined;
				break;
			}
			case 'popover-label': {
				this.popoverLabel = newValue ?? undefined;
				break;
			}
			case 'popover-delay-mouseenter': {
				this.popoverDelayMouseenter = newValue ?? undefined;
				break;
			}
			case 'popover-delay-mouseleave': {
				this.popoverDelayMouseleave = newValue ?? undefined;
				break;
			}
			default:
		}
	}

	get ignore(): string | undefined {
		return this.#ignoreSelectors;
	}

	set ignore(value: string | undefined) {
		this.#ignoreSelectors = value;

		const $footnoteClone = getFootnote(this.#$anchor, {
			ignoreSelectors: value,
		});
		this.#$popoverContentSlotted.replaceChildren(...$footnoteClone.childNodes);
	}

	get popoverLabel(): string | undefined {
		return this.#popoverLabel;
	}

	set popoverLabel(value: string | undefined) {
		this.#popoverLabel = value;

		this.#$popover.ariaLabel = value ?? null;
	}

	get popoverDelayMouseenter(): string | undefined {
		return this.#popoverDelayMouseenter;
	}

	set popoverDelayMouseenter(value: string | undefined) {
		this.#popoverDelayMouseenter = value;
	}

	get popoverDelayMouseleave(): string | undefined {
		return this.#popoverDelayMouseleave;
	}

	set popoverDelayMouseleave(value: string | undefined) {
		this.#popoverDelayMouseleave = value;
	}

	/**
	 * ポップオーバーを表示する
	 *
	 * @param _eventType - イベントの識別名
	 */
	readonly #showPopover = (_eventType: string): void => {
		this.#$popover.showPopover();
	};

	/**
	 * ポップオーバーを非表示にする
	 *
	 * @param _eventType - イベントの識別名
	 */
	readonly #hidePopover = (_eventType: string): void => {
		this.#$popover.hidePopover();
	};

	/**
	 * Anchor: `click` event
	 *
	 * @param event - Event
	 */
	readonly #anchorClickEvent = (event: PointerEvent): void => {
		event.preventDefault();

		clearTimeout(this.#popoverTimeoutId);

		this.#showPopover(event.type);
	};

	/**
	 * Anchor: `pointerenter` event
	 *
	 * @param event - Event
	 */
	readonly #anchorPointerenterEvent = (event: PointerEvent): void => {
		if (event.pointerType !== 'mouse') {
			return;
		}

		clearTimeout(this.#popoverTimeoutId);

		this.#popoverTimeoutId = setTimeout(
			(): void => {
				this.#showPopover(event.type);
			},
			parseDuration(this.#popoverDelayMouseenter ?? popoverDelayMouseenterDefault),
		);
	};

	/**
	 * Anchor: `pointerleave` event
	 *
	 * @param event - Event
	 */
	readonly #anchorPointerleaveEvent = (event: PointerEvent): void => {
		if (event.pointerType !== 'mouse') {
			return;
		}

		clearTimeout(this.#popoverTimeoutId);

		this.#popoverTimeoutId = setTimeout(
			(): void => {
				this.#hidePopover(event.type);
			},
			parseDuration(this.#popoverDelayMouseleave ?? popoverDelayMouseleaveDefault),
		);
	};

	/**
	 * Popover: `toggle` event
	 *
	 * @param event - Event
	 */
	readonly #popoverToggleEvent = (event: ToggleEvent): void => {
		if (event.newState === 'open') {
			this.#$anchor.ariaExpanded = 'true';

			{
				const { x, y } = this.#$popover.getBoundingClientRect();
				this.#$popover.dataset['x'] = formatNumber(x);
				this.#$popover.dataset['y'] = formatNumber(y);
			}
			{
				const { x, y, width, height } = this.#$anchor.getBoundingClientRect();
				this.#$popover.dataset['anchorX'] = formatNumber(x);
				this.#$popover.dataset['anchorY'] = formatNumber(y);
				this.#$popover.dataset['anchorWidth'] = formatNumber(width);
				this.#$popover.dataset['anchorHeight'] = formatNumber(height);
			}
		} else {
			this.#$anchor.ariaExpanded = 'false';

			delete this.#$popover.dataset['x'];
			delete this.#$popover.dataset['y'];
			delete this.#$popover.dataset['anchorX'];
			delete this.#$popover.dataset['anchorY'];
			delete this.#$popover.dataset['anchorWidth'];
			delete this.#$popover.dataset['anchorHeight'];
		}
	};

	/**
	 * Popover: `click` event
	 *
	 * @param _event - Event
	 */
	readonly #popoverClickEvent = (_event: PointerEvent): void => {
		clearTimeout(this.#popoverTimeoutId); // タッチデバイスで閉じるボタンをタップした際に `pointerenter` イベントの発火により表示処理が遅延実行されるのを防ぐ
	};

	/**
	 * Popover: `pointerenter` event
	 *
	 * @param event - Event
	 */
	readonly #popoverPointerenterEvent = (event: PointerEvent): void => {
		if (event.pointerType !== 'mouse') {
			return;
		}

		clearTimeout(this.#popoverTimeoutId);

		this.#popoverTimeoutId = setTimeout(
			(): void => {
				this.#showPopover(event.type);
			},
			parseDuration(this.#popoverDelayMouseenter ?? popoverDelayMouseenterDefault),
		);
	};

	/**
	 * Popover: `pointerleave` event
	 *
	 * @param event - Event
	 */
	readonly #popoverPointerleaveEvent = (event: PointerEvent): void => {
		if (event.pointerType !== 'mouse') {
			return;
		}

		clearTimeout(this.#popoverTimeoutId);

		this.#popoverTimeoutId = setTimeout(
			(): void => {
				this.#hidePopover(event.type);
			},
			parseDuration(this.#popoverDelayMouseleave ?? popoverDelayMouseleaveDefault),
		);
	};
}
