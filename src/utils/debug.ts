/// <reference types="vite/client" />

/**
 * Debug flag: true in development, false in production builds.
 *
 * Use this to gate console logging of world state and other diagnostics
 * that should not run in the shipped build.
 */
export const DEBUG = import.meta.env.DEV;

/**
 * Game speed multipliers offered by the debug-mode speed dropdown, in the order
 * they are listed.
 */
export const GAME_SPEEDS = [1, 5, 10, 25, 100, 250, 1000] as const;
