export function observeReader(win: Window, doc: Document, refresh: () => void, isOwnMutation?: (target: Node) => boolean): { queue: () => void; followUp: () => void; destroy: () => void }
