/**
 * True on phones and tablets (a finger, no mouse). There the games show their own on-screen
 * keys instead of the system keyboard, which would cover half the board and does not open
 * on its own when a game focuses an input.
 */
export function isTouchDevice(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
}
