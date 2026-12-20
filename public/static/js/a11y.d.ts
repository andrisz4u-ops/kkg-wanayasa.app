export function getFontScale(): 'normal' | 'large' | 'xlarge';
export function setFontScale(scale: 'normal' | 'large' | 'xlarge'): 'normal' | 'large' | 'xlarge';
export function cycleFontScale(): 'normal' | 'large' | 'xlarge';
export function initA11y(): void;
export function announce(message: string, priority?: string): void;
export function renderSkipLinks(): string;
