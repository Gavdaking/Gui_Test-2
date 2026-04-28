// ============================================================================
// gameService.js — Data / Logic Layer (the Subject in Observer Pattern)
// ============================================================================
//
// LAYER RULES:
//   1. NO DOM. No document, no querySelector, nothing from the browser UI.
//   2. All communication to the outside world is through emitted events.
//   3. Internal state is NEVER exposed — only event payloads reveal it.
// ============================================================================

const SYMBOLS = [
  '🦜', '🐆', '🌊', '🏝️', '🐢', '🥥',
  '🌴', '🥭', '🦈', '🐬', '🦩', '🐠',
  '☀️',  '⛰️', '🌺', '🦎', '🦀', '🛶',
];

const TOTAL_PAIRS        = SYMBOLS.length;   // 18
const TOTAL_CARDS        = TOTAL_PAIRS * 2;  // 36
const FLIP_BACK_DELAY_MS = 900;
const TIMER_INTERVAL_MS  = 1000;

export function createGameService(eventBus) {
  if (!eventBus || typeof eventBus.emit !== 'function') {
    throw new TypeError('createGameService requires an event bus.');
  }

  // -------------------------------------------------------------------------
  // Private state — everything the game needs to track, sealed in closure.
  // -------------------------------------------------------------------------
  let state = createInitialState();

  function createInitialState() {
    return {
      status:         'idle',    // 'idle' | 'playing' | 'won'
      cards:          [],        // array of Card objects
      firstPickId:    null,      // id of first card flipped this turn
      secondPickId:   null,      // id of second card flipped this turn
      moves:          0,         // completed pair attempts
      elapsedSeconds: 0,         // seconds since game started
      matchedCount:   0,         // total CARDS matched (pairs * 2)
      isLocked:       false,     // true during the 900ms flip-back window
      timerId:        null,      // setInterval handle, null when stopped
    };
  }

  // -------------------------------------------------------------------------
  // TODO (1): DONE — Pure Fisher-Yates shuffle
  // "Pure" means it never touches the original array — it clones first.
  // Fisher-Yates works by walking backward through the array and swapping
  // each element with a randomly chosen element before it (inclusive).
  // -------------------------------------------------------------------------
  function shuffle(arr) {
    const copy = [...arr];                        // clone — don't mutate input
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)); // random index 0..i
      [copy[i], copy[j]] = [copy[j], copy[i]];       // swap
    }
    return copy;
  }

  // -------------------------------------------------------------------------
  // TODO (2): DONE — Build the deck
  // Duplicate every symbol to make pairs, shuffle, then give each card an id.
  // -------------------------------------------------------------------------
  function buildDeck() {
    // Each symbol appears twice: flatMap([s]) turns each symbol into [s, s]
    const doubled  = SYMBOLS.flatMap(symbol => [symbol, symbol]);
    const shuffled = shuffle(doubled);
    // Map to Card objects. id = position in the shuffled array (0-35).
    return shuffled.map((symbol, index) => ({
      id:        index,
      symbol,
      isFlipped: false,
      isMatched: false,
    }));
  }

  // -------------------------------------------------------------------------
  // TODO (3): DONE — Find a card by its numeric id
  // -------------------------------------------------------------------------
  function getCardById(id) {
    return state.cards.find(card => card.id === id);
  }

  // -------------------------------------------------------------------------
  // TODO (4): DONE — Start the 1-second timer
  // Guard against double-start: if timerId is already set, bail out.
  // -------------------------------------------------------------------------
  function startTimer() {
    if (state.timerId !== null) return;           // already running — do nothing
    state.timerId = setInterval(() => {
      state.elapsedSeconds += 1;
      eventBus.emit('game:timerTick', { elapsedSeconds: state.elapsedSeconds });
    }, TIMER_INTERVAL_MS);
  }

  // -------------------------------------------------------------------------
  // TODO (5): DONE — Stop the timer
  // -------------------------------------------------------------------------
  function stopTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  // -------------------------------------------------------------------------
  // TODO (6): DONE — Start (or restart) a game
  // Order matters: emit 'game:started' BEFORE startTimer so the UI has the
  // board rendered before the first tick fires.
  // -------------------------------------------------------------------------
  function start() {
    stopTimer();                                  // kill any running timer first
    state              = createInitialState();    // wipe all state clean
    state.cards        = buildDeck();             // build a fresh shuffled deck
    state.status       = 'playing';

    eventBus.emit('game:started', {
      cards:      state.cards,
      totalPairs: TOTAL_PAIRS,
    });

    startTimer();                                 // start AFTER emitting started
  }

  // -------------------------------------------------------------------------
  // TODO (7): DONE — Handle a card flip click
  // This is the heart of the game. Follow the comments step by step.
  // -------------------------------------------------------------------------
  function flipCard(cardId) {
    // STEP A — Validate. Any of these conditions means we ignore the click.
    if (state.status !== 'playing')  return;  // game not running
    if (state.isLocked)              return;  // mid flip-back window
    const card = getCardById(cardId);
    if (!card)             return;            // card doesn't exist
    if (card.isFlipped)    return;            // already face-up
    if (card.isMatched)    return;            // already permanently matched
    if (state.secondPickId !== null) return;  // already have two picks

    // STEP B — Flip the card face-up in state and tell the UI.
    card.isFlipped = true;
    eventBus.emit('game:cardFlipped', { cardId, symbol: card.symbol });

    // STEP C — Is this the first pick or the second?
    if (state.firstPickId === null) {
      // First pick: just store the id and wait for the next click.
      state.firstPickId = cardId;
      return;
    }

    // Second pick — we now have a complete pair attempt.
    state.secondPickId = cardId;
    state.moves       += 1;
    eventBus.emit('game:moveCountChanged', { moves: state.moves });

    const firstCard  = getCardById(state.firstPickId);
    const secondCard = getCardById(state.secondPickId);
    const firstId    = state.firstPickId;
    const secondId   = state.secondPickId;

    if (firstCard.symbol === secondCard.symbol) {
      // ── MATCH ─────────────────────────────────────────────────────────────
      firstCard.isMatched  = true;
      secondCard.isMatched = true;
      state.matchedCount  += 2;              // 2 cards matched
      state.firstPickId    = null;
      state.secondPickId   = null;

      eventBus.emit('game:matchFound', {
        firstId,
        secondId,
        matchedCount: state.matchedCount,
      });

      // Win check: all cards matched?
      if (state.matchedCount === TOTAL_CARDS) {
        state.status = 'won';
        stopTimer();
        eventBus.emit('game:won', {
          moves:          state.moves,
          elapsedSeconds: state.elapsedSeconds,
        });
      }
    } else {
      // ── NO MATCH ──────────────────────────────────────────────────────────
      // Lock the board so no clicks sneak in during the viewing window.
      state.isLocked = true;
      eventBus.emit('game:matchFailed', { firstId, secondId });

      // After the delay, flip both cards back and unlock.
      setTimeout(() => {
        firstCard.isFlipped  = false;
        secondCard.isFlipped = false;
        state.firstPickId    = null;
        state.secondPickId   = null;
        state.isLocked       = false;
        // NOTE: we do NOT emit any event here — the UI handles the DOM
        // flip-back on its own 900ms timer triggered by 'game:matchFailed'.
      }, FLIP_BACK_DELAY_MS);
    }
  }

  // -------------------------------------------------------------------------
  // TODO (8): DONE — Restart: just delegate to start()
  // start() already stops the timer, resets state, shuffles the deck.
  // -------------------------------------------------------------------------
  function restart() {
    start();
  }

  // Cleanup hook — stops the timer when the service is torn down.
  function destroy() {
    stopTimer();
  }

  return Object.freeze({ start, flipCard, restart, destroy });
}
