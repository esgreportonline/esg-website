let handler: (() => void) | null = null;

export function registerLocaleSwitchHandler(next: (() => void) | null): void {
  handler = next;
}

export function runLocaleSwitchHandler(): void {
  handler?.();
}
