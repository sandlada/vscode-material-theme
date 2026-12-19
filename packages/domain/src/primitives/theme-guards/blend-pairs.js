/** Blended-selection checks: [foreground ID, wash ID, underlying background ID]. */
export const BLEND_PAIRS = Object.freeze([
    ['editor.foreground', 'editor.selectionBackground', 'editor.background'],
    ['editor.foreground', 'editor.inactiveSelectionBackground', 'editor.background'],
    ['input.foreground', 'selection.background', 'input.background'],
    ['list.activeSelectionForeground', 'list.activeSelectionBackground', 'sideBar.background'],
    ['terminal.foreground', 'terminal.selectionBackground', 'terminal.background']
]);
