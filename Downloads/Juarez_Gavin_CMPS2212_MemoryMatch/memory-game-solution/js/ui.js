// ============================================================================
// ui.js — View Layer (the Observer in Observer Pattern)
// ============================================================================
//
// LAYER RULES:
//   1. This is the ONLY file allowed to touch the DOM.
//   2. NO game logic here. No match checking, no move counting, no timers.
//   3. The only way to know game state is from event payloads.
//   4. The only way to affect the game is by calling service public methods.
// ============================================================================

const FLIP_BACK_DELAY_MS = 900;  // must match gameService constant
const TOTAL_PAIRS        = 18;

export function createUI(eventBus, gameService, rootEl) {

  // -------------------------------------------------------------------------
  // DOM element cache — resolved once in mount(), reused everywhere else.
  // Avoids repeated querySelector calls throughout the UI.
  // -------------------------------------------------------------------------
  const els = {
    board:      null,   // <section data-role="board">
    moves:      null,   // <span data-role="moves">
    timer:      null,   // <span data-role="timer">
    matched:    null,   // <span data-role="matched">
    restart:    null,   // <button data-role="restart">
    playAgain:  null,   // <button data-role="play-again">
    winOverlay: null,   // <div data-role="win-overlay">
    winMoves:   null,   // <span data-role="win-moves">
    winTime:    null,   // <span data-role="win-time">
  };

  // Track every subscription so unmount() can remove them all cleanly.
  // Each entry is { event: string, handler: Function }.
  const subscriptions = [];

  // -------------------------------------------------------------------------
  // Pure formatting helpers — these are NOT game logic.
  // They only transform data into display strings.
  // -------------------------------------------------------------------------
  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  // -------------------------------------------------------------------------
  // TODO (1): DONE — Build one card's DOM element
  //
  // The structure matches what styles.css expects:
  //   <button class="card" data-card-id="5" type="button">
  //     <div class="card-inner">
  //       <div class="card-face card-back"></div>
  //       <div class="card-face card-front"><span>🦜</span></div>
  //     </div>
  //   </button>
  //
  // CSS handles the flip animation by checking for .is-flipped on the button.
  // -------------------------------------------------------------------------
  function buildCardElement(card) {
    const button   = document.createElement('button');
    button.type    = 'button';
    button.className = 'card';
    button.dataset.cardId = card.id;             // data-card-id="N"

    const inner    = document.createElement('div');
    inner.className = 'card-inner';

    const back     = document.createElement('div');
    back.className  = 'card-face card-back';     // the hidden side

    const front    = document.createElement('div');
    front.className = 'card-face card-front';    // the revealed side

    const span     = document.createElement('span');
    span.textContent = card.symbol;              // textContent — never innerHTML

    front.appendChild(span);
    inner.appendChild(back);
    inner.appendChild(front);
    button.appendChild(inner);

    return button;
  }

  // -------------------------------------------------------------------------
  // TODO (2): DONE — Render all 36 cards onto the board
  //
  // DocumentFragment batches all DOM insertions into a single reflow
  // instead of 36 separate ones — much faster.
  // -------------------------------------------------------------------------
  function renderBoard(cards) {
    els.board.replaceChildren();                 // wipe the board clean first
    const fragment = document.createDocumentFragment();
    cards.forEach(card => fragment.appendChild(buildCardElement(card)));
    els.board.appendChild(fragment);             // one single DOM write
  }

  // -------------------------------------------------------------------------
  // TODO (3): DONE — Reset the HUD displays for a fresh game
  // -------------------------------------------------------------------------
  function resetHud(totalPairs) {
    els.moves.textContent   = '0';
    els.timer.textContent   = '0:00';
    els.matched.textContent = `0 / ${totalPairs}`;
  }

  // -------------------------------------------------------------------------
  // TODO (4): DONE — Update the moves counter display
  // -------------------------------------------------------------------------
  function updateMoves(moves) {
    els.moves.textContent = String(moves);
  }

  // -------------------------------------------------------------------------
  // TODO (5): DONE — Update the timer display
  // -------------------------------------------------------------------------
  function updateTimer(elapsedSeconds) {
    els.timer.textContent = formatTime(elapsedSeconds);
  }

  // -------------------------------------------------------------------------
  // TODO (6): DONE — Update the matched pairs counter
  // matchedCardCount is raw CARDS (e.g. 4), so divide by 2 to get pairs (2).
  // -------------------------------------------------------------------------
  function updateMatchedCount(matchedCardCount) {
    const pairs = matchedCardCount / 2;
    els.matched.textContent = `${pairs} / ${TOTAL_PAIRS}`;
  }

  // -------------------------------------------------------------------------
  // TODO (7): DONE — Flip one card face-up (add .is-flipped)
  // CSS transitions kick in automatically when this class is added.
  // -------------------------------------------------------------------------
  function flipCardFaceUp(cardId) {
    const el = els.board.querySelector(`[data-card-id="${cardId}"]`);
    if (el) el.classList.add('is-flipped');
  }

  // -------------------------------------------------------------------------
  // TODO (8): DONE — Mark both matched cards permanently face-up
  // They already have .is-flipped from the earlier cardFlipped event.
  // .is-matched adds the glow/highlight and prevents further clicks (via CSS).
  // -------------------------------------------------------------------------
  function markCardsMatched(firstId, secondId) {
    const first  = els.board.querySelector(`[data-card-id="${firstId}"]`);
    const second = els.board.querySelector(`[data-card-id="${secondId}"]`);
    if (first)  first.classList.add('is-matched');
    if (second) second.classList.add('is-matched');
  }

  // -------------------------------------------------------------------------
  // TODO (9): DONE — Flip two unmatched cards back face-down
  // Called after the 900ms delay so the player had time to see the mismatch.
  // -------------------------------------------------------------------------
  function flipCardsFaceDown(firstId, secondId) {
    const first  = els.board.querySelector(`[data-card-id="${firstId}"]`);
    const second = els.board.querySelector(`[data-card-id="${secondId}"]`);
    if (first)  first.classList.remove('is-flipped');
    if (second) second.classList.remove('is-flipped');
  }

  // -------------------------------------------------------------------------
  // TODO (10): DONE — Show the win overlay with final stats
  // -------------------------------------------------------------------------
  function showWinOverlay(moves, elapsedSeconds) {
    els.winMoves.textContent = String(moves);
    els.winTime.textContent  = formatTime(elapsedSeconds);
    els.winOverlay.classList.add('is-visible');
    els.winOverlay.setAttribute('aria-hidden', 'false');
  }

  // -------------------------------------------------------------------------
  // TODO (11): DONE — Hide the win overlay (called on new game)
  // -------------------------------------------------------------------------
  function hideWinOverlay() {
    els.winOverlay.classList.remove('is-visible');
    els.winOverlay.setAttribute('aria-hidden', 'true');
  }

  // -------------------------------------------------------------------------
  // TODO (12): DONE — Handle click on the board via event delegation
  //
  // Instead of attaching 36 listeners (one per card), we attach ONE listener
  // to the board container. When a click happens anywhere inside the board,
  // we walk UP the DOM tree from the clicked element looking for a .card.
  // This is event delegation — cheap, scalable, and handles dynamic content.
  // -------------------------------------------------------------------------
  function onBoardClick(domEvent) {
    // closest() walks up from the clicked target until it finds a .card,
    // or returns null if there isn't one (e.g., clicked the gap between cards).
    const cardEl = domEvent.target.closest('.card');
    if (!cardEl) return;                         // clicked outside a card

    const id = Number(cardEl.dataset.cardId);    // read the data attribute
    gameService.flipCard(id);                    // forward to service — no logic here
  }

  // -------------------------------------------------------------------------
  // TODO (13): DONE — Handle New Game / Play Again button clicks
  // -------------------------------------------------------------------------
  function onRestartClick() {
    gameService.restart();
  }

  // -------------------------------------------------------------------------
  // TODO (14): DONE — Wire all 7 event subscriptions
  //
  // subscribe() is a helper that both registers AND tracks the subscription
  // so unmount() can remove all of them in one sweep.
  // -------------------------------------------------------------------------
  function subscribe(eventName, handler) {
    eventBus.on(eventName, handler);
    subscriptions.push({ event: eventName, handler });
  }

  function wireSubscriptions() {
    // A new game started — render the board and reset all displays.
    subscribe('game:started', ({ cards, totalPairs }) => {
      renderBoard(cards);
      resetHud(totalPairs);
      hideWinOverlay();
    });

    // A card was flipped face-up — show it in the DOM.
    subscribe('game:cardFlipped', ({ cardId }) => {
      flipCardFaceUp(cardId);
    });

    // A pair matched — mark both permanently and update the counter.
    subscribe('game:matchFound', ({ firstId, secondId, matchedCount }) => {
      markCardsMatched(firstId, secondId);
      updateMatchedCount(matchedCount);
    });

    // A pair did NOT match — wait 900ms then flip both back face-down.
    subscribe('game:matchFailed', ({ firstId, secondId }) => {
      setTimeout(() => flipCardsFaceDown(firstId, secondId), FLIP_BACK_DELAY_MS);
    });

    // Move count changed — update the HUD.
    subscribe('game:moveCountChanged', ({ moves }) => {
      updateMoves(moves);
    });

    // Timer ticked — update the clock display.
    subscribe('game:timerTick', ({ elapsedSeconds }) => {
      updateTimer(elapsedSeconds);
    });

    // Game won — show the overlay with final stats.
    subscribe('game:won', ({ moves, elapsedSeconds }) => {
      showWinOverlay(moves, elapsedSeconds);
    });
  }

  // -------------------------------------------------------------------------
  // LIFECYCLE
  // -------------------------------------------------------------------------

  function mount() {
    // Resolve all DOM element references once.
    els.board      = rootEl.querySelector('[data-role="board"]');
    els.moves      = rootEl.querySelector('[data-role="moves"]');
    els.timer      = rootEl.querySelector('[data-role="timer"]');
    els.matched    = rootEl.querySelector('[data-role="matched"]');
    els.restart    = rootEl.querySelector('[data-role="restart"]');
    els.playAgain  = rootEl.querySelector('[data-role="play-again"]');
    els.winOverlay = rootEl.querySelector('[data-role="win-overlay"]');
    els.winMoves   = rootEl.querySelector('[data-role="win-moves"]');
    els.winTime    = rootEl.querySelector('[data-role="win-time"]');

    // Attach DOM event listeners.
    els.board.addEventListener('click', onBoardClick);
    els.restart.addEventListener('click', onRestartClick);
    els.playAgain.addEventListener('click', onRestartClick);

    // Subscribe to service events.
    wireSubscriptions();
  }

  function unmount() {
    // Remove DOM listeners.
    els.board.removeEventListener('click', onBoardClick);
    els.restart.removeEventListener('click', onRestartClick);
    els.playAgain.removeEventListener('click', onRestartClick);

    // Remove all event bus subscriptions we registered.
    subscriptions.forEach(({ event, handler }) => eventBus.off(event, handler));
    subscriptions.length = 0;  // clear the tracking array
  }

  return Object.freeze({ mount, unmount });
}
