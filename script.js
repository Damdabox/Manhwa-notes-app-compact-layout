const SUPABASE_URL = 'https://frqqrpqwtuxdwizockzn.supabase.co' ;
const SUPABASE_ANON_KEY = 'sb_publishable_w4vMi-reeCIjNY95HiWFDw_FnNdaRIc' ;
// --- Email-link info from the URL (read BEFORE the client exists) ---
// A password-reset link lands here as #access_token=...&type=recovery;
// an expired/used link as #error=...&error_code=otp_expired. Supabase
// reads (and may clear) the hash once the client below starts, so note
// what kind of link this was first. Nothing else is taken from the URL.
const PASSWORD_RECOVERY_STORAGE_KEY = 'damdaPasswordRecoveryPending';
const startupAuthLink = (function () {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const queryParams = new URLSearchParams(window.location.search);
  return {
    isRecovery: hashParams.get('type') === 'recovery',
    hasError: hashParams.has('error_code') || queryParams.has('error_code'),
    hasAuthParams: hashParams.has('access_token') || hashParams.has('type') ||
      hashParams.has('error') || hashParams.has('error_code') ||
      queryParams.has('error') || queryParams.has('error_code') || queryParams.has('code')
  };
})();
if (startupAuthLink.isRecovery) {
  // Survives a reload of this tab, so the "Set a new password" screen
  // can't be skipped by refreshing once the token is gone from the URL.
  try {
    sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1');
  } catch (err) {
    // Private mode etc.: the in-memory flag below still covers this load.
  }
}

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Contact address shown in the Privacy & Contact popup. This is the ONLY
// place it's written - change it here and the mailto: link updates too.
const CONTACT_EMAIL = 'hello@getdamda.com';

// These two settings control the size of EVERY image uploaded to the
// cloud (covers and character pictures). resizeImageForUpload() shrinks
// any image wider than IMAGE_MAX_WIDTH pixels down to that width
// (keeping its shape), then saves it as a JPEG at IMAGE_QUALITY
// (0 = smallest/worst, 1 = largest/best). Change them here only.
const IMAGE_MAX_WIDTH = 600;
const IMAGE_QUALITY = 0.8;

// Grab the elements we need from the page
const titleInput = document.getElementById('titleInput');
const typeInput = document.getElementById('typeInput');
const authorInput = document.getElementById('authorInput');
const chapterInput = document.getElementById('chapterInput');
const volumeInput = document.getElementById('volumeInput');
const pageInput = document.getElementById('pageInput');
const episodeInput = document.getElementById('episodeInput');
const linkInput = document.getElementById('linkInput');
const statusInput = document.getElementById('statusInput');
const tagInput = document.getElementById('tagInput');
const addTagButton = document.getElementById('addTagButton');
const tagsPreview = document.getElementById('tagsPreview');
const addButton = document.getElementById('addButton');
const bulkAddButton = document.getElementById('bulkAddButton');
const bulkAddPanel = document.getElementById('bulkAddPanel');
const bulkAddTextarea = document.getElementById('bulkAddTextarea');
const bulkAddStatusInput = document.getElementById('bulkAddStatusInput');
const bulkAddTypeInput = document.getElementById('bulkAddTypeInput');
const bulkTypePillButtons = document.querySelectorAll('.bulk-type-pill-row .type-pill');
const bulkAddSubmitButton = document.getElementById('bulkAddSubmitButton');
const bulkAddCancelButton = document.getElementById('bulkAddCancelButton');
const quickNotesButton = document.getElementById('quickNotesButton');
// Only the Add Entry form's pills - Bulk Add has its own set (see
// bulkTypePillButtons below), which must not drive #typeInput.
const typePillButtons = document.querySelectorAll('.form .type-pill');
const addEntrySheetOverlay = document.getElementById('addEntrySheetOverlay');
const openAddEntrySheetButton = document.getElementById('openAddEntrySheetButton');
const addEntrySheetCloseButton = document.getElementById('addEntrySheetCloseButton');
const sheetBulkAddLink = document.getElementById('sheetBulkAddLink');
const sheetQuickNoteLink = document.getElementById('sheetQuickNoteLink');
const bulkAddSheetCloseButton = document.getElementById('bulkAddSheetCloseButton');
const quickNoteModalOverlay = document.getElementById('quickNoteModalOverlay');
const quickNoteModalTitleInput = document.getElementById('quickNoteModalTitleInput');
const quickNoteModalTextInput = document.getElementById('quickNoteModalTextInput');
const quickNoteModalSaveButton = document.getElementById('quickNoteModalSaveButton');
const quickNoteModalDeleteButton = document.getElementById('quickNoteModalDeleteButton');
const quickNoteModalCloseButton = document.getElementById('quickNoteModalCloseButton');
const quickNoteModalEditButton = document.getElementById('quickNoteModalEditButton');
const quickNoteModalReadView = document.getElementById('quickNoteModalReadView');
const manhwaList = document.getElementById('manhwaList');
const charactersList = document.getElementById('charactersList');
const listsView = document.getElementById('listsView');
const libraryEmptyState = document.getElementById('libraryEmptyState');
const libraryEmptyStateAddButton = document.getElementById('libraryEmptyStateAddButton');
const tabEmptyState = document.getElementById('tabEmptyState');

// Tracks the most recent loadFromSupabase() call, purely so the UI can
// tell "loaded successfully and really empty" apart from "still
// loading" or "load failed / offline". Only updateEmptyStates() reads
// it; it never affects what data is loaded or synced.
//   'idle'    - not signed in / no load attempted yet
//   'loading' - a load is in progress
//   'loaded'  - the last load succeeded
//   'error'   - the last load failed (offline, auth error, etc.)
let libraryLoadState = 'idle';

// When entries were last successfully loaded from Supabase (Date.now()),
// or 0 if never. Set by loadFromSupabase(); the foreground refresh (see
// "Foreground refresh" near the bottom of this file) uses it to wait at
// least a minute between refreshes.
let lastDataRefreshAt = 0;

const filterTabs = document.querySelectorAll('.filter-tab');
const statusFilterRow = document.getElementById('statusFilterRow');
const statusAllButton = document.getElementById('statusAllButton');
const statusDropdown = document.getElementById('statusDropdown');
const statusDropdownButton = document.getElementById('statusDropdownButton');
const statusDropdownLabel = document.getElementById('statusDropdownLabel');
const statusDropdownMenu = document.getElementById('statusDropdownMenu');
// Phone-only compact filter pills (see index.html and the "Phone filter
// pills" section below) - the Status pill mirrors #statusFilterRow's
// "All" button + dropdown combined into one dropdown, and the Type pill
// mirrors the four Type tabs (All/Manhwa/Other Comics/Videos).
const phoneStatusDropdown = document.getElementById('phoneStatusDropdown');
const phoneStatusDropdownButton = document.getElementById('phoneStatusDropdownButton');
const phoneStatusDropdownLabel = document.getElementById('phoneStatusDropdownLabel');
const phoneStatusDropdownMenu = document.getElementById('phoneStatusDropdownMenu');
const typeFilterDropdown = document.getElementById('typeFilterDropdown');
const typeFilterDropdownButton = document.getElementById('typeFilterDropdownButton');
const typeFilterDropdownLabel = document.getElementById('typeFilterDropdownLabel');
const typeFilterDropdownMenu = document.getElementById('typeFilterDropdownMenu');
const searchInput = document.getElementById('searchInput');
const clearSearchButton = document.getElementById('clearSearchButton');
const zoomSlider = document.getElementById('zoomSlider');
const zoomValueLabel = document.getElementById('zoomValueLabel');
const zoomInButton = document.getElementById('zoomInButton');
const zoomOutButton = document.getElementById('zoomOutButton');
const privacyToggleInput = document.getElementById('privacyToggleInput');
const libraryView = document.getElementById('libraryView');
const detailView = document.getElementById('detailView');
const backButton = document.getElementById('backButton');
const detailTitle = document.getElementById('detailTitle');
const detailStatusBadge = document.getElementById('detailStatusBadge');
const detailChapter = document.getElementById('detailChapter');
const detailAuthor = document.getElementById('detailAuthor');
const detailLink = document.getElementById('detailLink');
const detailDetailsCredit = document.getElementById('detailDetailsCredit');
const detailDetailsCreditLink = document.getElementById('detailDetailsCreditLink');
const detailTags = document.getElementById('detailTags');
const detailRating = document.getElementById('detailRating');
const linkPopup = document.getElementById('linkPopup');
const linkPopupOpenButton = document.getElementById('linkPopupOpenButton');
const linkPopupCopyButton = document.getElementById('linkPopupCopyButton');

// --- Detail page "Edit" form (second edit entry point) ---
// detailViewFields wraps everything above (title through rating) plus
// the Edit button, so showDetailView() and the Save/Cancel handlers
// below can hide/show that whole group in one line, in exchange for
// showing/hiding detailEditForm instead. See the big comment in
// index.html right above #detailViewFields for the full picture.
const detailViewFields = document.getElementById('detailViewFields');
const editEntryButton = document.getElementById('editEntryButton');
const detailEditForm = document.getElementById('detailEditForm');
const editEntryTitle = document.getElementById('editEntryTitle');
const editEntryType = document.getElementById('editEntryType');
const editEntryAuthor = document.getElementById('editEntryAuthor');
const editEntryChapter = document.getElementById('editEntryChapter');
const editEntryVolume = document.getElementById('editEntryVolume');
const editEntryPage = document.getElementById('editEntryPage');
const editEntryEpisode = document.getElementById('editEntryEpisode');
const editEntryLink = document.getElementById('editEntryLink');
const editEntryStatus = document.getElementById('editEntryStatus');
const editEntryTagsPreview = document.getElementById('editEntryTagsPreview');
const editEntryTagInput = document.getElementById('editEntryTagInput');
const editEntryTagAddButton = document.getElementById('editEntryTagAddButton');
const saveEntryEditButton = document.getElementById('saveEntryEditButton');
const cancelEntryEditButton = document.getElementById('cancelEntryEditButton');

const detailNotesTextarea = document.getElementById('detailNotesTextarea');
const saveNotesButton = document.getElementById('saveNotesButton');
const detailScenesList = document.getElementById('detailScenesList');
const addSceneButton = document.getElementById('addSceneButton');
const addSceneForm = document.getElementById('addSceneForm');
const sceneDescriptionInput = document.getElementById('sceneDescriptionInput');
const sceneLinkInput = document.getElementById('sceneLinkInput');
const saveSceneButton = document.getElementById('saveSceneButton');
const cancelSceneButton = document.getElementById('cancelSceneButton');
const detailCoverColumn = document.getElementById('detailCoverColumn');
const detailCoverBox = document.getElementById('detailCoverBox');
const coverImageInput = document.getElementById('coverImageInput');
const removeCoverImageButton = document.getElementById('removeCoverImageButton');
const detailCharactersList = document.getElementById('detailCharactersList');
const addCharacterButton = document.getElementById('addCharacterButton');
const addCharacterForm = document.getElementById('addCharacterForm');
const characterNameInput = document.getElementById('characterNameInput');
const characterImageInput = document.getElementById('characterImageInput');
const removeCharacterImageButton = document.getElementById('removeCharacterImageButton');
const characterFormPreviewBox = document.getElementById('characterFormPreviewBox');
const saveCharacterButton = document.getElementById('saveCharacterButton');
const cancelCharacterButton = document.getElementById('cancelCharacterButton');

// --- Icons ---
// These are small SVG (Scalable Vector Graphics) pictures, written out
// as plain text. A browser can draw an <svg> the same way it draws any
// other HTML element - no image file, icon library, or internet
// connection needed, which is why this still works fully offline.
//
// How to read one, using the link icon below as an example:
//   - <svg viewBox="0 0 24 24" ...> sets up a 24x24 unit drawing
//     "canvas" that the shapes inside are positioned on.
//   - width="14" height="14" is how big it actually shows up on the
//     page (much smaller than the 24x24 canvas - it just scales down).
//   - fill="none" stroke="currentColor" means: don't fill the shape
//     with color, just draw its outline, and use whatever text color
//     is already active on the page. That's what makes these icons
//     automatically match each button's color (including turning
//     white on hover), instead of us having to hardcode a color.
//   - <path d="..."> is the actual line being drawn. The "d" attribute
//     is a list of drawing instructions: M = "move to" a starting
//     point, L = "draw a line to", C/a = "draw a curve", Z = "close
//     the shape back to the start". Each letter is followed by x,y
//     coordinates on that 24x24 canvas.
// You don't need to memorize the path instructions - think of each
// icon as a tiny, fixed drawing that we just paste in wherever we
// need it, the same way you'd paste in a small image.
const ICON_LINK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-svg"><path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07l-1.5 1.5"></path><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.5-1.5"></path></svg>';

const ICON_PENCIL = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-svg"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>';

const ICON_TRASH = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-svg"><path d="M3 6h18"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>';

// Cleans up a link the user typed (or one loaded from storage/Supabase)
// before it's saved or put into an href / window.open(). Only http://
// and https:// links are allowed through:
//   - "" (or only spaces)            -> ""
//   - "https://site.com/x"           -> unchanged
//   - "www.site.com/x", "site.com/x" -> "https://www.site.com/x" etc.
//   - "javascript:...", "data:...", "file:..." or any other scheme -> ""
// A "scheme" is letters/digits/+/./- before a colon at the very start
// (e.g. "javascript:"). Anything with no scheme just gets "https://"
// stuck on the front, which is always safe - at worst it makes a
// broken https link, never a script.
function safeUrl(value) {
  const trimmed = String(value || '').trim();

  if (trimmed === '') {
    return '';
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return '';
  }

  return 'https://' + trimmed;
}

// --- Star rating ---
// All three star states (full, half, empty) are drawn from the exact
// same star-shaped outline below - only the *fill* changes between
// them. Think of STAR_PATH as a cookie cutter: we can stamp it out
// solid gold, hollow, or half-and-half, and it's always the same
// shape.
//
// The half star is the interesting one. We draw it by stacking TWO
// copies of that same star directly on top of each other:
//   1. A gray outline copy on the bottom - this is what makes the
//      right half look "empty" once the gold copy covers the left.
//   2. A solid gold copy on top, but "clipped" so only its left half
//      actually shows. Clipping works like a stencil: <clipPath>
//      defines a small rectangle covering just the left half of the
//      star's 24x24 drawing area, and clip-path="url(#...)" on the
//      gold star means "only draw the parts of this shape that fall
//      inside that rectangle" - the right half of the gold star is
//      there in the code, but invisible.
// Every clipPath on a page needs its own unique id (that's just how
// SVG ids work), and a card can have more than one half star drawn on
// it over time, so halfStarIdCounter counts up by one every time we
// draw one, giving each a name like "half-star-clip-0", "-1", "-2"...
const STAR_PATH = 'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
let halfStarIdCounter = 0;

// Builds one star <svg> as an HTML string, in the requested fill state.
function buildStarSVG(fillType) {
  if (fillType === 'full') {
    // Solid gold fill = a full star.
    return '<svg viewBox="0 0 24 24" width="16" height="16" class="star-svg">' +
      '<path d="' + STAR_PATH + '" fill="#ffd700" stroke="#c9a400" stroke-width="1"></path>' +
      '</svg>';
  }

  if (fillType === 'half') {
    const clipId = 'half-star-clip-' + halfStarIdCounter;
    halfStarIdCounter++;

    return '<svg viewBox="0 0 24 24" width="16" height="16" class="star-svg">' +
      '<path d="' + STAR_PATH + '" fill="none" stroke="#999" stroke-width="1"></path>' +
      '<clipPath id="' + clipId + '"><rect x="0" y="0" width="12" height="24"></rect></clipPath>' +
      '<path d="' + STAR_PATH + '" fill="#ffd700" stroke="#c9a400" stroke-width="1" clip-path="url(#' + clipId + ')"></path>' +
      '</svg>';
  }

  // 'empty': no fill at all, just the gray outline.
  return '<svg viewBox="0 0 24 24" width="16" height="16" class="star-svg">' +
    '<path d="' + STAR_PATH + '" fill="none" stroke="#999" stroke-width="1"></path>' +
    '</svg>';
}

// Builds the whole 5-star row as one HTML string for a given rating
// (0 to 5, in .5 steps). Star index 0 (the 1st star) is full once the
// rating reaches 1, star index 1 (the 2nd star) is full once the
// rating reaches 2, and so on - so for star "i", "i + 1" is its own
// full-star threshold and "i + 0.5" is its half-star threshold.
function buildStarsHTML(rating) {
  let starsHTML = '';

  for (let i = 0; i < 5; i++) {
    if (rating >= i + 1) {
      starsHTML += buildStarSVG('full');
    } else if (rating >= i + 0.5) {
      starsHTML += buildStarSVG('half');
    } else {
      starsHTML += buildStarSVG('empty');
    }
  }

  return starsHTML;
}

// --- Tappable star rating (detail page only) ---
// buildStarsHTML() above draws a plain, read-only row of stars (used
// on the shelf card, where clicking a star isn't supported). This
// function draws the SAME 5 stars for the entry currently open on the
// detail page, but wraps each one in a real clickable element so
// tapping it sets a new rating immediately - no Edit form, no Save
// button, just tap and it's saved.
//
// Called once when the detail page first opens (see showDetailView()
// above) and again every time a star is tapped, so the filled-in stars
// on screen always match whatever entry.rating currently is.
function renderDetailRatingStars(entry) {
  // Wipe out whatever was there before (either nothing yet, or the
  // previous rating's stars) and rebuild from scratch - same
  // "clear the container, then re-add everything" approach used all
  // over this file (e.g. renderTagChips()).
  detailRating.innerHTML = '';

  // entry.rating is null until a comic has actually been rated once.
  // "entry.rating || 0" turns that null into a plain 0, so a
  // never-rated Completed comic just starts out showing 5 empty stars
  // instead of this function breaking on a null value.
  const currentRating = entry.rating || 0;

  for (let i = 0; i < 5; i++) {
    // Stars are numbered 1 through 5 for people, even though the loop
    // itself counts 0 through 4 - starNumber is that human-facing
    // number, and it's also exactly the rating that tapping this
    // star's RIGHT half should set (see the click handler below).
    const starNumber = i + 1;

    let fillType;
    if (currentRating >= starNumber) {
      fillType = 'full';
    } else if (currentRating >= starNumber - 0.5) {
      fillType = 'half';
    } else {
      fillType = 'empty';
    }

    // One <span> per star, holding that star's SVG. This span - not
    // the SVG or the shapes drawn inside it - is what the click
    // handler below measures, so it doesn't matter which exact pixel
    // inside the star icon the tap actually landed on.
    const starSlot = document.createElement('span');
    starSlot.className = 'star-slot';
    starSlot.innerHTML = buildStarSVG(fillType);

    // This is the new part: tapping/clicking a star sets a rating on
    // the spot, based on WHICH HALF of that star was tapped.
    //
    // getBoundingClientRect() gives this star's real position and
    // width on screen right now. Comparing the click's x position
    // (event.clientX) against the left edge of that box tells us how
    // far into the star (in pixels) the click landed; comparing THAT
    // to half the box's width is what tells left half from right half.
    //
    // Left half of star N -> rating N - 0.5 (e.g. left half of the
    // 3rd star sets 2.5 stars).
    // Right half of star N -> rating N, the whole number (e.g. right
    // half of the 3rd star sets 3 stars).
    starSlot.addEventListener('click', function (event) {
      const starBox = starSlot.getBoundingClientRect();
      const clickXInsideStar = event.clientX - starBox.left;
      const clickedLeftHalf = clickXInsideStar < starBox.width / 2;

      // "entry" was captured when these stars were drawn - write onto
      // the live entry with the same id instead. Gone: do nothing.
      const live = findEntryById(entry.id);
      if (!live) {
        return;
      }
      live.rating = clickedLeftHalf ? starNumber - 0.5 : starNumber;

      // Same "stamp it as just-edited, then save" pattern every other
      // edit in this file follows - see touchEntry() near the top of
      // this file. This is what makes a tapped rating count as an
      // edit for the shelf's "newest first" sort, exactly like editing
      // a rating through the old number input used to.
      touchEntry(live);
      saveToStorage();
      syncEntryToSupabase(live);

      // Redraw immediately so the newly tapped star (and every star
      // before it) fills in right away - this is the whole point of
      // making the row tappable instead of hiding rating behind Edit.
      renderDetailRatingStars(live);

      // Also redraw the shelf underneath, so this comic's card already
      // shows the new rating by the time Back is pressed.
      renderList();
    });

    detailRating.appendChild(starSlot);
  }
}

// --- Tags ---
// Tags are freeform words like "isekai" or "slow burn" that you attach
// to a comic. Unlike status (a fixed dropdown), there's no set list of
// tags - you can type anything, and each comic can have any number of
// them (including zero).
//
// The tricky part with "any number of them" is that we can't just use
// one text input like titleInput, because a single <input> can only
// hold one piece of text at a time. Instead, each comic's tags are
// kept as a plain JavaScript array of strings, e.g.
// ["isekai", "revenge"], and we build one small on-screen "chip" per
// tag in that array, each with its own little (x) remove button. Both
// of the functions below work on whatever array you hand them, which
// is what lets the exact same code run the tag picker in the
// Add-comic form AND the tag picker inside a card's edit mode - see
// newComicTags and editingTags for where those two arrays live.

// Redraws the tag chips for one tagsArray inside one container
// element. Called both right after a tag is added (so the new chip
// shows up) and right after one is removed (so the removed chip goes
// away) - it's simplest to just wipe the container and rebuild it
// from the current array every time, rather than trying to patch in
// one chip at a time.
function renderTagChips(container, tagsArray) {
  container.innerHTML = '';

  tagsArray.forEach(function (tag, index) {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = tag;

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'tag-remove-button';
    removeButton.textContent = '×'; // the "x" (multiplication sign) symbol
    removeButton.setAttribute('aria-label', 'Remove tag ' + tag);
    removeButton.addEventListener('click', function () {
      // .splice(index, 1) removes exactly one item at this chip's
      // position in the array and shifts everything after it down -
      // e.g. removing index 1 from ["a", "b", "c"] leaves ["a", "c"].
      // Because tagsArray is the *same* array object the caller is
      // holding onto (not a copy), this change is visible to them
      // immediately too, with no extra step to "save it back".
      tagsArray.splice(index, 1);

      // Redraw just this chip row so the removed chip disappears.
      renderTagChips(container, tagsArray);
    });

    chip.appendChild(removeButton);
    container.appendChild(chip);
  });
}

// Like renderTagChips() above, but for the read-only detail page: each
// tag becomes a plain chip with no (x) remove button, since there's
// nothing to edit there yet. Shows a small placeholder message instead
// of an empty row when the comic has no tags at all.
function buildReadOnlyTagChips(container, tagsArray) {
  container.innerHTML = '';

  if (tagsArray.length === 0) {
    container.textContent = 'No tags added';
    return;
  }

  tagsArray.forEach(function (tag) {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = tag;
    container.appendChild(chip);
  });
}

// --- Favorite Scenes ---
// A "scene" is a specific moment in a comic you want to be able to
// jump back to later - a short description of what happens, plus a
// link straight to that chapter/page. Like tags, each comic can have
// any number of scenes (including zero), so they're kept as a plain
// JavaScript array on the entry, e.g. entry.scenes. The difference
// from tags is that ONE tag is just a single word/string, but ONE
// scene needs to remember TWO things at once (its description and its
// link) - so instead of an array of strings, entry.scenes is an array
// of small objects, each shaped like:
//   { description: "Sung Jin-Woo awakens as a monarch", link: "https://..." }
// Everything else works the same way as tags: we redraw the whole list
// from the array any time something's added or removed, rather than
// trying to patch in one row at a time.

// Redraws every saved scene for the comic currently open on the
// detail page, into #detailScenesList. Each scene becomes one row
// with its description, its link (a real clickable link if one was
// saved, or a plain "No link added" message otherwise - same idea as
// detailLink in showDetailView() below), and a small (x) button that
// deletes just that one scene. A comic with an empty scenes array
// just leaves the list empty - no placeholder text, since empty here
// is a completely normal, expected state (most comics won't have any
// favorite scenes saved).
function renderSceneEntries(entry) {
  detailScenesList.innerHTML = '';

  entry.scenes.forEach(function (scene, index) {
    const row = document.createElement('div');
    row.className = 'scene-entry';

    const info = document.createElement('div');
    info.className = 'scene-entry-info';

    const description = document.createElement('p');
    description.className = 'scene-description';
    description.textContent = scene.description;
    info.appendChild(description);

    const link = document.createElement('a');
    link.className = 'scene-link';
    const sceneUrl = safeUrl(scene.link);
    if (sceneUrl) {
      link.href = sceneUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Open Scene';
    } else {
      link.textContent = 'No link added';
      link.classList.add('scene-link-empty');
    }
    info.appendChild(link);

    row.appendChild(info);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'scene-delete-button';
    deleteButton.textContent = '×';
    deleteButton.setAttribute('aria-label', 'Delete this scene');
    deleteButton.addEventListener('click', function () {
      // Same .splice() trick renderTagChips() uses to remove one tag -
      // this removes just this one scene (by its position in the
      // array) and shifts the rest down, then saves the shorter list
      // and redraws so the deleted row disappears.
      // Re-read by id: "entry" and "index" were captured when this row
      // was drawn. If the live object or its scenes array has changed
      // since, this row is stale - just redraw from the live entry.
      const live = findEntryById(entry.id);
      if (!live) {
        return;
      }
      if (live !== entry || !live.scenes || live.scenes[index] !== scene) {
        renderSceneEntries(live);
        return;
      }
      live.scenes.splice(index, 1);
      touchEntry(live);
      saveToStorage();
      syncEntryToSupabase(live);
      renderSceneEntries(live);
    });
    row.appendChild(deleteButton);

    detailScenesList.appendChild(row);
  });
}

// --- Favorite Characters ---
// A "character" is just a name plus an optional small picture, saved
// against ONE comic - characters can only be added/edited/deleted from
// that comic's own detail page. Same array-on-the-entry idea as tags
// and scenes above (entry.characters), so a comic with none yet is
// simply an empty array, not an error. Each character is a small object
// shaped like:
//   { id: "character-...", name: "Sung Jin-Woo", hasImage: true }
// "id" works exactly like a comic's own "id" field (see
// generateComicId() and the big "Cover images" comment further up this
// file): it's what a character's picture (if any) is saved under in
// IndexedDB, so it has to stay the same for as long as the character
// exists. "hasImage" is the same fast yes/no flag a comic's own
// hasImage is - it lives here in the small amount of data saved to
// localStorage, so rendering a character never has to ask IndexedDB
// "does this one have a picture?" before deciding whether to bother
// loading one.

// Redraws every saved character for the comic currently open on the
// detail page, into #detailCharactersList. Each character becomes one
// small row: its picture (or the plain placeholder box, if it has
// none), its name, and small Edit/Delete buttons.
function renderCharacterEntries(entry) {
  detailCharactersList.innerHTML = '';

  entry.characters.forEach(function (character) {
    const row = document.createElement('div');
    row.className = 'character-entry';

    // Same placeholder-box idea as a comic's own cover (see
    // .cover-placeholder in style.css) - just drawn much smaller here
    // via the extra "character-avatar" class. Left showing "No Photo"
    // unless this character actually has a saved picture.
    const avatarBox = document.createElement('div');
    avatarBox.className = 'cover-placeholder character-avatar';
    const avatarPlaceholderText = document.createElement('span');
    avatarPlaceholderText.className = 'cover-placeholder-text';
    avatarPlaceholderText.textContent = 'No Photo';
    avatarBox.appendChild(avatarPlaceholderText);
    row.appendChild(avatarBox);

    if (character.hasImage) {
      applyCharacterImageToElement(avatarBox, character.id);
    }

    const nameElement = document.createElement('div');
    nameElement.className = 'character-name';
    nameElement.textContent = character.name;
    row.appendChild(nameElement);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'character-actions';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'character-edit-button';
    editButton.innerHTML = ICON_PENCIL;
    editButton.title = 'Edit';
    editButton.setAttribute('aria-label', 'Edit character ' + character.name);
    editButton.addEventListener('click', function () {
      startEditCharacter(character);
    });
    actionsRow.appendChild(editButton);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'character-delete-button';
    deleteButton.innerHTML = ICON_TRASH;
    deleteButton.title = 'Delete';
    deleteButton.setAttribute('aria-label', 'Delete character ' + character.name);
    deleteButton.addEventListener('click', function () {
      deleteCharacter(entry, character);
    });
    actionsRow.appendChild(deleteButton);

    row.appendChild(actionsRow);

    detailCharactersList.appendChild(row);
  });
}

// --- Characters tab (combined list, across every comic) ---
// The "Characters" folder tab (see filterTabs' click handler and
// renderList() further down this file) doesn't filter the shelf by
// status like every other tab - it replaces the shelf entirely with
// one combined list of EVERY character saved on EVERY comic's own
// detail page, no matter which comic they belong to.
//
// "Combining them into one list" just means: loop over every comic in
// manhwaEntries, and for each one, loop over that comic's own
// entry.characters array (the same array renderCharacterEntries()
// above draws one comic's Favorite Characters from), copying each
// character out into one single flat array. The only extra thing we
// keep track of along the way is which comic each character came from
// (see "comicEntry" below) - we need that both to show the comic's
// title next to the character, and to know which comic to open if
// this character is clicked.
function buildCombinedCharacterList() {
  const combinedList = [];

  manhwaEntries.forEach(function (comicEntry) {
    // "comicEntry.characters || []" covers a comic that's never had
    // its own detail page opened yet, so it has no "characters" field
    // at all - same fallback used in showDetailView() further down
    // this file.
    (comicEntry.characters || []).forEach(function (character) {
      combinedList.push({
        character: character,
        comicEntry: comicEntry
      });
    });
  });

  // Sort alphabetically by character name. When two or more characters
  // share the exact same name, .sort() would otherwise just leave them
  // in whatever order they happened to be found in above - so as a
  // tie-breaker, sort those matching names alphabetically by their
  // comic's title instead, so the order is always predictable.
  combinedList.sort(function (a, b) {
    const nameA = a.character.name.toLowerCase();
    const nameB = b.character.name.toLowerCase();

    if (nameA < nameB) {
      return -1; // a's name comes first
    }
    if (nameA > nameB) {
      return 1; // b's name comes first
    }

    // Names are identical - break the tie using the comic title.
    const titleA = a.comicEntry.title.toLowerCase();
    const titleB = b.comicEntry.title.toLowerCase();

    if (titleA < titleB) {
      return -1;
    }
    if (titleA > titleB) {
      return 1;
    }
    return 0;
  });

  return combinedList;
}

// Rebuilds #charactersList from every comic's saved characters. Called
// by renderList() (see further down this file) whenever the
// Characters tab is the active one.
function renderCharactersList() {
  charactersList.innerHTML = '';

  const combinedList = buildCombinedCharacterList();

  combinedList.forEach(function (item) {
    const character = item.character;
    const comicEntry = item.comicEntry;

    // Same card shape as a comic card on the shelf (#manhwaList li in
    // renderList() below) - a picture box on top, then text
    // underneath - just built fresh here with the character's own
    // picture/name, plus the title of the comic they belong to, and
    // no Edit/Delete buttons, since characters can still only be
    // added/edited/deleted from their own comic's detail page, not
    // from here. See ".character-card" in style.css for the sizing
    // that makes this match the Manhwa/Other Comics cards instead of
    // looking like a small plain list row.
    const card = document.createElement('li');
    card.className = 'character-card detail-link-target';

    // Reuses the plain ".cover-placeholder" box every comic cover
    // uses (not the small ".character-avatar" variant shown on a
    // comic's own Favorite Characters list) so this picture is the
    // same size/shape as a comic cover, matching the "comic-card-
    // style tile" look asked for.
    const avatarBox = document.createElement('div');
    avatarBox.className = 'cover-placeholder';
    const avatarPlaceholderText = document.createElement('span');
    avatarPlaceholderText.className = 'cover-placeholder-text';
    avatarPlaceholderText.textContent = 'No Photo';
    avatarBox.appendChild(avatarPlaceholderText);
    if (character.hasImage) {
      applyCharacterImageToElement(avatarBox, character.id);
    }
    card.appendChild(avatarBox);

    const nameElement = document.createElement('div');
    nameElement.className = 'entry-title';
    nameElement.textContent = character.name;
    card.appendChild(nameElement);

    // The source comic's title, shown under the character's name -
    // see ".character-list-comic-title" in style.css. This is what
    // makes two characters with the same name (from two different
    // comics) easy to tell apart at a glance.
    const comicTitleElement = document.createElement('div');
    comicTitleElement.className = 'character-list-comic-title';
    comicTitleElement.textContent = comicEntry.title;
    card.appendChild(comicTitleElement);

    // Clicking anywhere on the card opens the DETAIL PAGE OF THE COMIC
    // THIS CHARACTER BELONGS TO (comicEntry) - not some "character
    // page", since characters don't have their own page anywhere in
    // this app. One listener on the whole card (rather than separate
    // ones on the picture and the text, like a comic card needs) is
    // enough here since a character card has nothing else clickable
    // on it.
    card.addEventListener('click', function () {
      showDetailView(comicEntry);
    });

    charactersList.appendChild(card);
  });
}

// Reads whatever's currently typed into inputElement, and - if it's
// not empty and not already in tagsArray - adds it as a new tag and
// redraws the chips. Shared by both the Add-comic form's "Add Tag"
// button/Enter key and the same pair inside edit mode.
function addTagFromInput(inputElement, tagsArray, container) {
  const newTag = inputElement.value.trim();

  if (newTag === '') {
    return;
  }

  // .some() checks each existing tag and stops as soon as one matches,
  // returning true/false. Comparing with .toLowerCase() on both sides
  // means "Isekai" counts as a duplicate of an existing "isekai" tag,
  // instead of letting near-identical tags pile up.
  const isDuplicate = tagsArray.some(function (existingTag) {
    return existingTag.toLowerCase() === newTag.toLowerCase();
  });

  if (!isDuplicate) {
    tagsArray.push(newTag);
    renderTagChips(container, tagsArray);
  }

  // Clear the box either way, so it's ready for the next tag to be
  // typed (also covers the duplicate case - no reason to leave a
  // rejected duplicate sitting in the box).
  inputElement.value = '';
  inputElement.focus();
}

// This array is our "data" - it holds one object per manhwa entry.
// Keeping the data separate from the page display makes it easy to
// redraw the whole list whenever something changes.
const manhwaEntries = [];
// Whose entries manhwaEntries holds (a user id), or null before the
// first Supabase load. loadFromSupabase() merges rows into the existing
// objects only when it's the same user; a different user starts fresh.
let manhwaEntriesOwnerId = null;
// The user showAuthOrApp() has loaded (or is loading) the app for, or
// null when signed out. Used to skip repeat auth events for that user.
let appSessionUserId = null;

// true only while "Delete my account" (Settings > Account) is running.
// Every background process that could write, sync, upload, queue or
// download checks it and does nothing while it's true, so nothing tries
// to write to an account that is about to disappear. Reset if the
// deletion fails. See the "Settings: Delete my account" section.
let accountDeletionInProgress = false;

// The logged-in user's Lists (see the "--- Lists ---" section further
// down). One object per list, shaped like:
//   { listId, name, description, visibility, items, updatedAt }
// where items is an array of { entry_id, added_at }, newest-added first.
// Like manhwaEntries this is a const, so it's emptied with .length = 0
// rather than reassigned. userListsOwnerId remembers whose lists these
// are, so showAuthOrApp() can clear them on a logout or user switch.
const userLists = [];
let userListsOwnerId = null;

// The tags being built up for a new comic in the Add-comic form,
// before "Add Entry" is clicked. Starts empty, grows/shrinks as tags
// are added/removed via tagInput + addTagButton, and gets copied onto
// the new entry (then reset back to empty) when the comic is added -
// see the addButton click handler below.
const newComicTags = [];

// Which tab is currently selected. Starts on "All" to match the
// "active" class already on that button in the HTML. Holds either
// "All", one of the three entry.type values ("Manhwa", "Other Comics",
// "Videos" - see the matchesFolder check inside renderList() below),
// or "Characters" (a special case handled separately, not a real
// filter at all - see the top of renderList()).
let currentFilter = 'All';

// Whatever's currently typed into the search box, already lowercased
// and trimmed (see the "input" listener near the bottom of this file
// for where it gets set). Starts empty, which means "no search typed
// yet - don't filter anything out based on search". Keeping it
// lowercased here, once, means renderList() below never has to
// remember to lowercase it itself every time it checks a comic.
let currentSearchTerm = '';

// Which display mode the shelf is in. 'cover' is the normal look:
// every comic is a card with its cover placeholder, status ribbon,
// stars, etc. 'private' swaps EVERY comic for a plain text row
// instead - no image, no ribbon, just title + compact info + the
// edit/delete icons. This is purely about how renderList() draws
// the shelf; it never changes what's stored in manhwaEntries, and it
// never hides individual comics - see the "Privacy toggle" section
// near the bottom of this file for what flips it.
let displayMode = 'cover';

// The four statuses a comic can have. Both the "Add" dropdown (in the
// HTML) and the "Edit" dropdown (built below in JS) offer these same
// choices, so they're listed once here instead of typed out twice.
const STATUS_OPTIONS = ['Reading', 'Ongoing', 'Completed', 'Recommended'];

// --- Type ---
// The three kinds of entry this app can track. Both the "Add" dropdown
// (#typeInput in the HTML) and the "Edit" dropdown (built below in JS,
// same idea as STATUS_OPTIONS just above) offer these same choices.
//
// What makes "type" special compared to status/tags/etc. is that it
// decides which *progress field(s)* apply to an entry:
//   Manhwa        -> Chapter #
//   Other Comics  -> Volume # and Page #
//   Videos        -> Episode # (optional)
// Every entry object still has ALL FOUR fields (chapter, volume, page,
// episode) no matter its type - only the one(s) that match its type
// ever get filled in by the user, the rest just stay ''. Giving every
// entry the exact same shape like this (rather than only adding the
// fields that apply) means the rest of the code never has to check
// "does this entry even have a volume field?" before reading it - see
// loadFromStorage() further down for how older saved comics (from
// before "type" existed at all) get backfilled to match this shape.
const ENTRY_TYPES = ['Manhwa', 'Other Comics', 'Videos'];

// Same three types, plus "All" in front - this is the full list of
// choices the Type tabs offer (see .filter-tab in index.html). Built
// from ENTRY_TYPES instead of typed out separately so the phone Type
// pill's menu (see buildTypeFilterDropdownMenu() below) can never drift
// out of sync with the real tabs.
//
// "Notes" is tacked on at the very end, after Videos - it's NOT one of
// ENTRY_TYPES (a Quick Note's entry.type is 'Note', not a real comic
// type - see the "Quick Notes" section further down), so it's added
// separately here rather than folded into ENTRY_TYPES itself. This is
// what makes "Notes" show up as the last option in the phone Type
// pill's menu, right after Videos - see the matchesFolder check inside
// renderList() for how picking it actually filters the shelf down to
// just Quick Notes.
const TYPE_FILTER_OPTIONS = ['All'].concat(ENTRY_TYPES).concat(['Notes']);

// --- Status filter (nested inside each type tab) ---
// Each type tab (Manhwa / Other Comics / Videos) gets its OWN status
// filter - the "All" toggle and status dropdown described in
// #statusFilterRow in index.html. The key thing the app needs to
// remember is that these three tabs must NOT share one filter: setting
// Manhwa to "Reading" and then clicking over to Other Comics should
// show whatever Other Comics had last, not "Reading".
//
// The way we do that is simple: instead of one plain variable (which
// could only remember ONE filter at a time, for whichever tab you're
// on right now), we use one object with a separate small "filter
// state" for every type, keyed by that type's own name:
//   typeStatusFilters['Manhwa']       -> Manhwa's own filter
//   typeStatusFilters['Other Comics'] -> Other Comics' own filter
//   typeStatusFilters['Videos']       -> Videos' own filter
// Switching tabs never touches the other two types' entries in this
// object, so each one just sits there holding its last value until you
// switch back to it - which is exactly what "remembers its own
// selection" means here.
//
// Each type's own filter state is itself a small object with two
// pieces:
//   mode:   'All' (show every status for this type) or 'Status' (only
//           show entries matching the status below). This is what
//           decides which of #statusAllButton / #statusDropdownButton
//           looks "active", and whether renderList() below applies a
//           status check at all.
//   status: whichever status the dropdown is currently showing as its
//           label (e.g. "Reading"). This is kept separate from "mode"
//           on purpose: clicking "All" switches mode to 'All' (so
//           everything shows) WITHOUT forgetting which status the
//           dropdown had last - so if you click "All" and then open
//           the dropdown again, it still remembers "Reading" instead
//           of resetting to the first option every time.
// Every type starts on mode: 'All', matching how the shelf looked
// before this feature existed - nothing is filtered out by status
// until you actually pick one.
// The phone Status pill is reachable from the "All" tab too (see the
// isTypeTab comment in updateStatusFilterRowUI() below), so "All" gets
// its own filter state here as well, alongside the three real types -
// otherwise picking a status while on "All" would have nowhere to save
// that choice and would silently do nothing.
const typeStatusFilters = {};
['All'].concat(ENTRY_TYPES).forEach(function (type) {
  typeStatusFilters[type] = { mode: 'All', status: STATUS_OPTIONS[0] };
});

// Closes the status dropdown menu (if it's open). Shared by every place
// that needs the menu to close: picking an option, clicking "All",
// clicking anywhere else on the page, and switching tabs.
function closeStatusDropdown() {
  statusDropdownMenu.style.display = 'none';
  statusDropdownButton.setAttribute('aria-expanded', 'false');
}

// Same idea as closeStatusDropdown() above, just for the phone-only
// status pill's own menu (see #phoneStatusDropdownMenu in index.html) -
// kept as a separate function since it's a separate element, but it
// does the exact same job.
function closePhoneStatusDropdown() {
  phoneStatusDropdownMenu.style.display = 'none';
  phoneStatusDropdownButton.setAttribute('aria-expanded', 'false');
}

// Switches the CURRENT type tab's own filter state (see
// typeStatusFilters above) to "show every status". Pulled out into its
// own function so both the desktop #statusAllButton AND the phone
// status pill's "All" option (see buildPhoneStatusDropdownMenu() below)
// can share this one copy of the logic instead of repeating it.
function selectStatusAll() {
  const filterState = typeStatusFilters[currentFilter];

  // "All" now has its own filter state (see the comment above
  // typeStatusFilters), but "Characters"/"Notes" still don't - the phone
  // Status pill is reachable from those two as well, and there's simply
  // nothing to switch to "All" in that case, so do nothing instead of
  // crashing on filterState being undefined.
  if (!filterState) {
    return;
  }

  filterState.mode = 'All';

  updateStatusFilterRowUI();
  renderList();
}

// Switches the CURRENT type tab's own filter state to "only show this
// status". Same sharing reasoning as selectStatusAll() above - both the
// desktop status-dropdown options (built below) and the phone status
// pill's options (see buildPhoneStatusDropdownMenu() below) call this
// same function.
function selectStatus(status) {
  // currentFilter (set by selectTypeFilter() further down this file)
  // tells us which type's filter state to update - so picking
  // "Completed" while the Videos tab is active only ever touches
  // typeStatusFilters['Videos'], never Manhwa's or Other Comics' own
  // filter.
  const filterState = typeStatusFilters[currentFilter];

  // Same reasoning as the guard in selectStatusAll() just above: the
  // phone Status pill is reachable from "Characters"/"Notes" too, and
  // neither one has a filterState to update.
  if (!filterState) {
    return;
  }

  filterState.status = status;
  filterState.mode = 'Status';

  updateStatusFilterRowUI();
  renderList();
}

// Builds the list of status choices inside #statusDropdownMenu, one
// button per entry in STATUS_OPTIONS. Only ever needs to run once (the
// list of possible statuses never changes while the app is running),
// unlike updateStatusFilterRowUI() below, which re-runs constantly.
function buildStatusDropdownMenu() {
  STATUS_OPTIONS.forEach(function (status) {
    const optionButton = document.createElement('button');
    optionButton.type = 'button';
    optionButton.className = 'status-dropdown-option';
    optionButton.textContent = status;
    optionButton.addEventListener('click', function () {
      selectStatus(status);
      closeStatusDropdown();
    });
    statusDropdownMenu.appendChild(optionButton);
  });
}

// Builds the list of choices inside the phone status pill's menu - the
// same STATUS_OPTIONS as buildStatusDropdownMenu() above, but with an
// "All" choice added in front (since the phone pill replaces BOTH
// #statusAllButton and the desktop status dropdown with this one
// dropdown, it needs to offer everything both of those did combined).
function buildPhoneStatusDropdownMenu() {
  const allOptionButton = document.createElement('button');
  allOptionButton.type = 'button';
  allOptionButton.className = 'status-dropdown-option';
  allOptionButton.textContent = 'All';
  allOptionButton.addEventListener('click', function () {
    selectStatusAll();
    closePhoneStatusDropdown();
  });
  phoneStatusDropdownMenu.appendChild(allOptionButton);

  STATUS_OPTIONS.forEach(function (status) {
    const optionButton = document.createElement('button');
    optionButton.type = 'button';
    optionButton.className = 'status-dropdown-option';
    optionButton.textContent = status;
    optionButton.addEventListener('click', function () {
      selectStatus(status);
      closePhoneStatusDropdown();
    });
    phoneStatusDropdownMenu.appendChild(optionButton);
  });
}

// Redraws #statusFilterRow (and its phone-pill equivalent,
// #phoneStatusDropdown) so both reflect whichever type tab is active
// right now: shows/hides the desktop row, and (when there's a real
// per-type filter to show) updates both pills' label(s)/highlight to
// match. Called every time the active tab changes, and right after the
// status filter itself changes (picking a status, or clicking "All").
function updateStatusFilterRowUI() {
  const isTypeTab = ENTRY_TYPES.includes(currentFilter);

  // The "All" top-level tab and the "Characters" tab don't get a
  // status dropdown on desktop - see the big comment above the
  // tabs-row div in index.html for why. Hiding the full-width row for
  // both of those is still correct.
  //
  // #phoneStatusDropdown is NOT hidden here anymore. It used to get
  // this exact same "isTypeTab ? '' : 'none'" treatment, which meant
  // the phone Status pill stayed invisible until you picked a Manhwa
  // /Other Comics/Videos tab - i.e. until you'd already interacted
  // with the Type pill. On phone, Status and Type are two independent
  // pills sitting side by side, so Status needs to be visible from the
  // very first page load, not just after Type is touched. Its
  // visibility is now controlled the exact same way the Type pill's
  // already was: purely by the ".phone-filter-pill" CSS rule in
  // style.css, which shows both pills unconditionally on phone widths.
  statusFilterRow.style.display = isTypeTab ? '' : 'none';

  // "All" now carries its own filter state too (see the comment above
  // typeStatusFilters), so the phone pill's label reflects it just like
  // it does for a real type tab. Only "Characters"/"Notes" still have no
  // filterState at all - for those, fall back to the static "All" label,
  // same as it shows on page load.
  const filterState = typeStatusFilters[currentFilter];
  if (!filterState) {
    phoneStatusDropdownLabel.textContent = 'All';
    return;
  }

  // The desktop #statusAllButton/#statusDropdownButton pair only exists
  // inside #statusFilterRow, which stays hidden for "All" (see above) -
  // so only update their highlight/label while a real type tab is active.
  if (isTypeTab) {
    statusAllButton.classList.toggle('active', filterState.mode === 'All');
    statusDropdownButton.classList.toggle('active', filterState.mode === 'Status');
    statusDropdownLabel.textContent = filterState.status;
  }

  // The phone pill only has room for ONE label, standing in for both
  // #statusAllButton and #statusDropdownButton at once - so it shows
  // "All" while mode is 'All', and the specific status otherwise.
  phoneStatusDropdownLabel.textContent = filterState.mode === 'All' ? 'All' : filterState.status;
}

// Figures out which progress field(s) should be visible for a given
// type, and shows/hides the real inputs to match. Used by the Add-entry
// form (whenever #typeInput changes) and can be reused for any other
// group of the same four fields, as long as you pass in that group's
// own field elements instead of the Add-form's.
function updateProgressFieldsVisibility(type, fields) {
  fields.chapterField.style.display = (type === 'Manhwa') ? '' : 'none';
  fields.volumeField.style.display = (type === 'Other Comics') ? '' : 'none';
  fields.pageField.style.display = (type === 'Other Comics') ? '' : 'none';
  fields.episodeField.style.display = (type === 'Videos') ? '' : 'none';
}

// Shows/hides one Author field based on the given type - Author only
// applies to Manhwa and Other Comics, not Videos. Same reusable idea
// as updateProgressFieldsVisibility() just above, just for a single
// field instead of a group of four, so it's used the same way by both
// the Add-entry form and the edit-mode form.
function updateAuthorFieldVisibility(type, field) {
  field.style.display = (type === 'Manhwa' || type === 'Other Comics') ? '' : 'none';
}

// Builds the short progress label shown on a card, a private-mode row,
// and the detail page - e.g. "Ch. 12", "Vol. 3, Pg. 45", "Ep. 6". Only
// includes the piece(s) that actually have something typed in, and
// returns '' (nothing shown at all) if the relevant field(s) are blank -
// this is what makes Episode # "blank-friendly" for a Videos entry with
// no episode number (a single movie, for example), and also means an
// old Manhwa entry with no chapter typed in just shows nothing instead
// of a bare "Ch. ".
function formatProgressText(entry) {
  if (entry.type === 'Other Comics') {
    const parts = [];
    if (entry.volume) {
      parts.push('Vol. ' + entry.volume);
    }
    if (entry.page) {
      parts.push('Pg. ' + entry.page);
    }
    return parts.join(', ');
  }

  if (entry.type === 'Videos') {
    return entry.episode ? ('Ep. ' + entry.episode) : '';
  }

  // Manhwa (and, as a safe fallback, anything else) uses Chapter #.
  return entry.chapter ? ('Ch. ' + entry.chapter) : '';
}

// formatProgressText() plus the MangaUpdates chapter count, only when one
// was saved (entry.totalChapters): "Ch. 12 / 74" for Manhwa ("74 ch." if
// no chapter is typed), "Vol. 3, Pg. 45 · 74 ch." for Other Comics.
// Videos never get one. The count is separate from reading progress.
function formatProgressWithTotal(entry) {
  const progress = formatProgressText(entry);
  const total = Number.isInteger(entry.totalChapters) && entry.totalChapters > 0 &&
    entry.type !== 'Videos' && entry.type !== 'Note' ? entry.totalChapters : 0;
  if (!total) {
    return progress;
  }
  if (entry.type === 'Manhwa' && entry.chapter) {
    return progress + ' / ' + total;
  }
  return progress ? progress + ' \u00b7 ' + total + ' ch.' : total + ' ch.';
}

// Which entry (if any) is currently shown as editable inputs instead
// of plain text. null means no card is being edited right now.
// We store the actual entry object (not a copy, not an index) so we
// can compare it against each entry in the loop below with "===".
let entryBeingEdited = null;

// Stamps an entry with "right now" as its last-modified time, in
// entry.updatedAt. Call this any time an entry is created OR edited -
// status change, rating change, notes/scenes/characters added, etc -
// right before saveToStorage(). renderList() further down this file
// sorts the shelf using this timestamp (newest first), so this one
// function is what keeps that sort order accurate everywhere.
//
// Date.now() returns the current time as a plain number (milliseconds
// since Jan 1 1970) - a bigger number always means a later time, which
// is exactly what a "sort by newest" comparison needs.
function touchEntry(entry) {
  entry.updatedAt = Date.now();
}

// The name/key we save our data under in localStorage. Using one
// constant instead of retyping the string means saveToStorage() and
// loadFromStorage() can never accidentally use different keys.
const STORAGE_KEY = 'manhwaEntries';

// Intentionally a no-op now. Supabase is the source of truth for
// entries, and localStorage is shared per-browser rather than
// per-account - writing entries here could leak one user's data into
// the next account that logs in on this browser (via
// migrateLocalDataToSupabase()). The function and its call sites are
// kept so nothing else has to change.
function saveToStorage() {
}

// --- Sync banner ---
// Shows the #syncErrorBanner (see index.html) with one of three messages:
//
//   'queued'  - a sync failed, but the entry was saved to the offline
//               pending-writes queue, so it will sync on its own later.
//               Shown by queueFailedSync() once the queue write succeeds.
//   'error'   - the change isn't safe anywhere: the sync failed AND the
//               queue write failed, or a delete failed (deletes aren't
//               queued). Red error styling.
//   'synced'  - retryPendingWrites() just synced queued entries.
//               Shorter auto-hide.
//
// It auto-hides after a few seconds. If another one comes in while it's
// already showing (e.g. Bulk Add syncing lots of entries at once), it
// just swaps the message and restarts the timer instead of stacking up.
const SYNC_BANNER_MESSAGES = {
  queued: "Saved on this device. It will sync automatically when you're back online.",
  error: "Couldn't save this change. Please try again.",
  synced: 'Back online. Your changes have synced.',
  // Shown by uploadCoverInBackground() when a cover's cloud upload
  // fails. The cover itself is still saved locally and showing.
  coverNotUploaded: "Cover saved on this device. It hasn't been uploaded yet.",
  // Shown at most once per page session by the image retry runner when
  // an image task is dropped (permanent error, or out of attempts).
  imageNotSynced: "An image couldn't be synced. It's saved on this device."
};
const SYNC_ERROR_BANNER_MS = 6000;
const SYNC_SUCCESS_BANNER_MS = 3500;
let syncErrorBannerTimer = null;

function showSyncBanner(kind) {
  const banner = document.getElementById('syncErrorBanner');
  const message = document.getElementById('syncErrorBannerMessage');
  if (!banner || !message) {
    return;
  }
  message.textContent = SYNC_BANNER_MESSAGES[kind];
  // coverNotUploaded uses the same calm "queued" styling - nothing is
  // lost, it's just not in the cloud yet.
  banner.classList.toggle('sync-banner-queued',
    kind === 'queued' || kind === 'coverNotUploaded' || kind === 'imageNotSynced');
  banner.classList.toggle('sync-banner-synced', kind === 'synced');
  // Only real errors interrupt a screen reader; the others are polite.
  banner.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  banner.hidden = false;
  clearTimeout(syncErrorBannerTimer);
  syncErrorBannerTimer = setTimeout(
    hideSyncErrorBanner,
    kind === 'synced' ? SYNC_SUCCESS_BANNER_MS : SYNC_ERROR_BANNER_MS
  );
}

function hideSyncErrorBanner() {
  clearTimeout(syncErrorBannerTimer);
  const banner = document.getElementById('syncErrorBanner');
  if (banner) {
    banner.hidden = true;
  }
}

document.getElementById('syncErrorBannerClose').addEventListener('click', hideSyncErrorBanner);

// --- Offline pending-writes queue ---
// When syncEntryToSupabase() below fails, the entry is saved here so the
// edit isn't lost. This is its own IndexedDB database, separate from the
// image database further down, so changing one never needs a version
// bump (and upgrade) of the other.
//
// The "pendingWrites" store uses entry_id as its keyPath, so if the same
// entry fails to sync twice, the second record just overwrites the first
// - there's only ever one pending record per entry, holding its latest
// version. Each record looks like:
//   { entry_id, user_id, entry, queuedAt }
// where queuedAt is a Date.now() number (milliseconds), and user_id is
// whoever was logged in when it was queued (so retryPendingWrites() never
// pushes one account's edit into a different account on a shared browser).
//
// retryPendingWrites() further down re-sends these when the browser comes
// back online, and after login.
const PENDING_WRITES_DB_NAME = 'manhwa-offline-queue';
const PENDING_WRITES_DB_VERSION = 1;
const PENDING_WRITES_STORE_NAME = 'pendingWrites';

// Same open-once-and-cache pattern as openImageDatabase() below.
let pendingWritesDatabasePromise = null;
function openPendingWritesDatabase() {
  if (pendingWritesDatabasePromise) {
    return pendingWritesDatabasePromise;
  }

  pendingWritesDatabasePromise = new Promise(function (resolve, reject) {
    const openRequest = indexedDB.open(PENDING_WRITES_DB_NAME, PENDING_WRITES_DB_VERSION);

    openRequest.onupgradeneeded = function () {
      const db = openRequest.result;
      if (!db.objectStoreNames.contains(PENDING_WRITES_STORE_NAME)) {
        db.createObjectStore(PENDING_WRITES_STORE_NAME, { keyPath: 'entry_id' });
      }
    };

    openRequest.onsuccess = function () {
      resolve(openRequest.result);
    };

    openRequest.onerror = function () {
      // Clear the cache so a later call can try opening it again.
      pendingWritesDatabasePromise = null;
      reject(openRequest.error);
    };
  });

  return pendingWritesDatabasePromise;
}

// Saves (or overwrites) this entry's pending record. .put() replaces
// any existing record with the same entry_id - UNLESS the record already
// there holds a newer version of the entry (bigger updatedAt). That can
// happen when a retry of an old version fails after the user has already
// made a newer edit that also failed; without this check the old version
// would overwrite the newer one in the queue.
//
// The user id comes from getSession(), which reads the saved login
// locally, with no network request, so it still works while offline.
async function queuePendingWrite(entry) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const userId = session ? session.user.id : null;
  const db = await openPendingWritesDatabase();

  return new Promise(function (resolve, reject) {
    const transaction = db.transaction(PENDING_WRITES_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(PENDING_WRITES_STORE_NAME);
    const getRequest = store.get(entry.id);
    getRequest.onsuccess = function () {
      const existing = getRequest.result;
      if (existing && (existing.entry.updatedAt || 0) > (entry.updatedAt || 0)) {
        return;
      }
      store.put({
        entry_id: entry.id,
        user_id: userId,
        entry: entry,
        queuedAt: Date.now()
      });
    };
    transaction.oncomplete = function () { resolve(); };
    transaction.onerror = function () { reject(transaction.error); };
  });
}

// Removes this entry's pending record once a sync of it has succeeded -
// but only if the synced version is at least as new as the queued one
// (syncedUpdatedAt >= the record's updatedAt). If the user made another
// edit (which failed and got queued) while this sync was in flight, that
// newer record has to stay for the next retry.
//
// syncedUpdatedAt must be the updatedAt of the body that was actually
// SENT, captured when the request was built - not read off the entry
// afterwards, since a newer edit may have bumped it during the await.
function removePendingWriteIfSynced(entryId, syncedUpdatedAt) {
  return openPendingWritesDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(PENDING_WRITES_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(PENDING_WRITES_STORE_NAME);
      const getRequest = store.get(entryId);
      getRequest.onsuccess = function () {
        const existing = getRequest.result;
        if (existing && (syncedUpdatedAt || 0) >= (existing.entry.updatedAt || 0)) {
          store.delete(entryId);
        }
      };
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// Every record in the store, including image tasks (internal).
function getAllQueueRecords() {
  return openPendingWritesDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const request = db
        .transaction(PENDING_WRITES_STORE_NAME, 'readonly')
        .objectStore(PENDING_WRITES_STORE_NAME)
        .getAll();
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  });
}

// Returns an array of every entry and list record currently in the
// queue (empty array if there are none). Image task records ("img:..."
// keys, see the "Image retry queue" section) share this store but are
// left out here, so retryPendingWrites(), loadFromSupabase(),
// getPendingWriteKinds() and the badge never mistake them for entries.
function getPendingWrites() {
  return getAllQueueRecords().then(function (records) {
    return records.filter(function (record) {
      return !isImageQueueKey(record.entry_id);
    });
  });
}

// --- Image retry queue (records in the same store) ---
// One record per image, keyed "img:cover:<entryId>" or
// "img:char:<characterId>" (stored in the entry_id keyPath field, like
// lists). Never collides with "comic-..." or "list:..." keys. A record:
//   { entry_id: <key>, kind: 'cover'|'character', id, entryId, userId,
//     requestedAt, attempts, nextAttemptAt, lastError }
// It holds NO image data: reconcileImage() reads the live local state
// when it runs. Repeated enqueues for the same image overwrite.
const IMAGE_QUEUE_PREFIX = 'img:';

function isImageQueueKey(key) {
  return typeof key === 'string' && key.indexOf(IMAGE_QUEUE_PREFIX) === 0;
}

function getImageQueueKey(kind, id) {
  return IMAGE_QUEUE_PREFIX + (kind === 'cover' ? 'cover:' : 'char:') + id;
}

function getPendingImageTasks() {
  return getAllQueueRecords().then(function (records) {
    return records.filter(function (record) {
      return isImageQueueKey(record.entry_id) &&
        (record.kind === 'cover' || record.kind === 'character');
    });
  });
}

function getImageTaskRecord(key) {
  return openPendingWritesDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const request = db
        .transaction(PENDING_WRITES_STORE_NAME, 'readonly')
        .objectStore(PENDING_WRITES_STORE_NAME)
        .get(key);
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  });
}

// Runs change(existing) inside one readwrite transaction on this key.
// change returns the record to put, null to delete, or undefined to
// leave it alone.
function updateImageTaskRecord(key, change) {
  return openPendingWritesDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(PENDING_WRITES_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(PENDING_WRITES_STORE_NAME);
      const getRequest = store.get(key);
      getRequest.onsuccess = function () {
        const next = change(getRequest.result);
        if (next === null) {
          store.delete(key);
        } else if (next) {
          store.put(next);
        }
      };
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// Called from every failure branch of syncEntryToSupabase(). Catches its
// own errors so a broken queue (e.g. IndexedDB unavailable in a private
// window) only logs, and never throws out of the sync's error handling.
// Shows the sync banner once the queue write finishes: 'queued' if the
// entry is safely saved on this device, 'error' if it isn't saved
// anywhere.
function queueFailedSync(entry) {
  if (accountDeletionInProgress) {
    return;
  }
  queuePendingWrite(entry).then(function () {
    showSyncBanner('queued');
    updatePendingIndicator();
  }).catch(function (err) {
    console.error('Could not queue pending write for entry ' + entry.id + ':', err);
    showSyncBanner('error');
  });
}

// --- List records in the same queue ---
// Lists share the "pendingWrites" store with entries. Their key is
// "list:" + listId (stored in the entry_id keyPath field), which can
// never collide with a comic's "comic-..." id. A list record looks like:
//   { entry_id: 'list:<listId>', kind: 'list', user_id, list_id,
//     list, deleted, updatedAt, queuedAt }
// "list" is a snapshot of the list to upsert, or null when deleted is
// true (the deletion marker for a list deleted while offline). Entry
// records have no "kind" field, which is how retryPendingWrites() tells
// the two apart. updatedAt is stored on the record itself so the
// newer-wins checks below work for deletion markers too.
function getListQueueKey(listId) {
  return 'list:' + listId;
}

// Same newer-wins rule as queuePendingWrite(): an older version never
// overwrites a newer record already in the queue. A deletion marker is
// stamped with the delete time, so it beats any earlier queued upsert.
async function queueListPendingWrite(listId, listSnapshot, deleted, updatedAt) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const userId = session ? session.user.id : null;
  const db = await openPendingWritesDatabase();
  const key = getListQueueKey(listId);

  return new Promise(function (resolve, reject) {
    const transaction = db.transaction(PENDING_WRITES_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(PENDING_WRITES_STORE_NAME);
    const getRequest = store.get(key);
    getRequest.onsuccess = function () {
      const existing = getRequest.result;
      if (existing && (existing.updatedAt || 0) > (updatedAt || 0)) {
        return;
      }
      store.put({
        entry_id: key,
        kind: 'list',
        user_id: userId,
        list_id: listId,
        list: deleted ? null : listSnapshot,
        deleted: deleted,
        updatedAt: updatedAt,
        queuedAt: Date.now()
      });
    };
    transaction.oncomplete = function () { resolve(); };
    transaction.onerror = function () { reject(transaction.error); };
  });
}

// List version of removePendingWriteIfSynced(): drops the queued record
// for this list unless it's newer than what was just synced/deleted.
function removeListPendingWriteIfSynced(listId, updatedAt) {
  const key = getListQueueKey(listId);
  return openPendingWritesDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(PENDING_WRITES_STORE_NAME, 'readwrite');
      const store = transaction.objectStore(PENDING_WRITES_STORE_NAME);
      const getRequest = store.get(key);
      getRequest.onsuccess = function () {
        const existing = getRequest.result;
        if (existing && (existing.updatedAt || 0) <= (updatedAt || 0)) {
          store.delete(key);
        }
      };
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// List version of queueFailedSync(). Unlike entry deletes, list deletes
// ARE queued (as a deletion marker), so both cases show 'queued'.
function queueFailedListSync(listId, listSnapshot, deleted, updatedAt) {
  if (accountDeletionInProgress) {
    return;
  }
  queueListPendingWrite(listId, listSnapshot, deleted, updatedAt).then(function () {
    showSyncBanner('queued');
    updatePendingIndicator();
  }).catch(function (err) {
    console.error('Could not queue pending write for list ' + listId + ':', err);
    showSyncBanner('error');
  });
}

// Re-sends one queued list record. Returns true/false like
// syncEntryToSupabase() so retryPendingWrites() can count it.
function retryPendingListWrite(record) {
  if (record.deleted) {
    return deleteListFromSupabase(record.list_id, record.updatedAt);
  }
  return syncListToSupabase(record.list);
}

// Re-sends one queued entry record without ever sending an older
// snapshot over a newer local state. Returns true/false like
// syncEntryToSupabase(). The record is only ever removed by a successful
// sync (removePendingWriteIfSynced() inside sendEntrySync()).
//
//   - Entries loaded for this user, live entry exists:
//       live newer or same  -> send the live entry (normal sync path);
//       snapshot newer      -> copy the snapshot onto the live object
//                              first (e.g. the page was reloaded and
//                              the load brought back an older copy),
//                              then send it.
//   - Entries loaded for this user, no live entry: the snapshot is put
//     back into manhwaEntries and synced. (An entry created offline that
//     a reload dropped; also an entry deleted locally after its edit was
//     queued - entry deletes don't clear queue records, which is
//     unchanged, so that entry comes back, as it already did before.)
//   - Entries NOT loaded for this user yet (login runs this before
//     loadFromSupabase()): there is no local state to be newer than the
//     snapshot, so the snapshot itself is sent, through the same
//     per-entry lock.
async function retryPendingEntryWrite(record, userId) {
  const snapshot = record.entry;
  if (!snapshot || snapshot.id !== record.entry_id) {
    return false;
  }

  if (manhwaEntriesOwnerId !== userId) {
    return requestEntrySync(snapshot.id, function () {
      return snapshot;
    });
  }

  const live = findEntryById(snapshot.id);
  if (!live) {
    manhwaEntries.push(snapshot);
    renderList();
    return syncEntryToSupabase(snapshot);
  }

  if ((snapshot.updatedAt || 0) > (live.updatedAt || 0)) {
    Object.keys(live).forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(snapshot, key)) {
        delete live[key];
      }
    });
    Object.assign(live, snapshot);
    // Same guard applyLoadedRowsToEntries() uses for the open entry.
    if (live === currentDetailEntry) {
      if (!live.scenes) {
        live.scenes = [];
      }
      if (!live.characters) {
        live.characters = [];
      }
    }
    renderList();
  }
  return syncEntryToSupabase(live);
}

// Tries to re-send every queued entry that belongs to the logged-in user.
// List records (kind: 'list', see above) are re-sent here too.
// Records are removed by syncEntryToSupabase() itself when a sync
// succeeds (see removePendingWriteIfSynced() above); a record whose retry
// fails just gets re-queued by that same function, so it's still there
// for the next attempt.
//
// Entries are sent one at a time rather than all at once, so a big queue
// doesn't fire dozens of requests the moment the connection comes back.
//
// Both the 'online' listener and login call this, and they can overlap
// (e.g. reconnecting also restores the session). If a retry is already
// running, callers get that same run's promise instead of starting a
// second one that would send every entry twice.
let retryPendingWritesPromise = null;
function retryPendingWrites() {
  if (accountDeletionInProgress) {
    return retryPendingWritesPromise || Promise.resolve();
  }
  if (retryPendingWritesPromise) {
    return retryPendingWritesPromise;
  }

  retryPendingWritesPromise = (async function () {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) {
        return;
      }

      const records = await getPendingWrites();
      let syncedCount = 0;
      let failedCount = 0;
      for (const record of records) {
        if (accountDeletionInProgress) {
          break;
        }
        if (record.user_id !== session.user.id) {
          continue;
        }
        const synced = record.kind === 'list'
          ? await retryPendingListWrite(record)
          : await retryPendingEntryWrite(record, session.user.id);
        if (synced) {
          syncedCount++;
        } else {
          failedCount++;
        }
      }

      // Only confirm when queued entries actually went up. If some are
      // still failing, leave the "Saved on this device" banner showing
      // instead, since not everything has synced yet.
      if (syncedCount > 0 && failedCount === 0) {
        showSyncBanner('synced');
      }
    } catch (err) {
      console.error('Could not retry pending writes:', err);
    } finally {
      retryPendingWritesPromise = null;
      updatePendingIndicator();
    }
  })();

  return retryPendingWritesPromise;
}

window.addEventListener('online', function () {
  updatePendingIndicator();
  retryPendingWrites().then(retryPendingImageTasks);
});

window.addEventListener('offline', function () {
  updatePendingIndicator();
});

// --- Pending-sync badge ---
// Shows #pendingSyncBadge (see index.html) with how many queued records
// belong to the logged-in user, or hides it if there are none (or no one
// is logged in). Filters by user_id the same way retryPendingWrites()
// does, so another account's leftover queue on a shared browser isn't
// counted. Entry records and list records (including list deletion
// markers) live in the same store, so both are counted here.
// Read-only: never changes the queue.
//
// Several calls can overlap (e.g. a retry finishing while an entry is
// being queued). Each call takes a number, and only the latest one is
// allowed to touch the badge, so an older, slower read can't overwrite
// a newer count.
let pendingIndicatorRequestId = 0;
async function updatePendingIndicator() {
  if (accountDeletionInProgress) {
    return;
  }
  const requestId = ++pendingIndicatorRequestId;
  const badge = document.getElementById('pendingSyncBadge');
  if (!badge) {
    return;
  }

  let count = 0;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
      const records = await getPendingWrites();
      count = records.filter(function (record) {
        return record.user_id === session.user.id;
      }).length;
      // Image tasks too, only this user's (they use userId, not user_id).
      const imageTasks = await getPendingImageTasks();
      count += imageTasks.filter(function (record) {
        return record.userId === session.user.id;
      }).length;
    }
  } catch (err) {
    console.error('Could not read pending writes for the sync badge:', err);
  }

  if (requestId !== pendingIndicatorRequestId) {
    return;
  }
  badge.textContent = count + (count === 1 ? ' change' : ' changes') + ' waiting to sync';
  badge.hidden = count === 0;
}

// Pushes ONE entry up to this user's "Entries" table in Supabase.
// Supabase is where entries are stored - saveToStorage() no longer
// writes entry data to localStorage, so this sync is what saves the
// edit.
//
// upsert() means "update if it exists, insert if it doesn't". The
// onConflict option tells Supabase which columns decide "exists": the
// (user_id, entry_id) unique constraint on the table. So editing a
// comic updates its existing row, and a brand-new comic gets a new one.
//
// The entry passed in is only used for its id. The body is built from
// the LIVE entry in manhwaEntries (looked up by id after getUser(), right
// before the request), so an older captured copy can never overwrite a
// newer one. If the entry no longer exists locally, nothing is sent.
//
// Only one upsert per entry is in flight at a time. A sync requested
// while one is in flight marks the entry dirty; when the current one
// finishes, ONE more sync is sent with the then-latest state, however
// many requests came in meanwhile (they all get that follow-up's
// result). An attempt that hasn't finished after ENTRY_SYNC_TIMEOUT_MS
// is treated as failed (queued + banner) and releases the lock; its late
// response, if any, is ignored and never touches the queue.
//
// Callers don't await this - it's fire-and-forget. Any failure is
// logged to the console, so the app keeps running, and the live entry
// is saved to the offline pending-writes queue (see queueFailedSync()
// above, which also shows the sync banner) so the edit survives a
// reload. On success, any queued copy no newer than what was sent is
// removed. retryPendingWrites() awaits this so the next entry isn't
// sent until this one finishes, and uses the returned true (synced) /
// false (failed or skipped) to decide whether to show the "synced"
// banner.
const ENTRY_SYNC_TIMEOUT_MS = 20000;
// entryId -> { inFlight, followUp } where followUp is null, or
// { promise, resolve } for the one collapsed sync waiting its turn.
const entrySyncStates = new Map();

function syncEntryToSupabase(entry) {
  if (!entry || !entry.id) {
    return Promise.resolve(false);
  }
  const entryId = entry.id;
  return requestEntrySync(entryId, function () {
    return findEntryById(entryId);
  });
}

// readEntry() returns the object to send (and to queue on failure), read
// at the moment the body is built; null/undefined means "skip". Follow-ups
// always read the live entry.
function requestEntrySync(entryId, readEntry) {
  if (accountDeletionInProgress) {
    return Promise.resolve(false);
  }
  let state = entrySyncStates.get(entryId);
  if (!state) {
    state = { inFlight: false, followUp: null };
    entrySyncStates.set(entryId, state);
  }
  if (state.inFlight) {
    if (!state.followUp) {
      let resolveFollowUp;
      const promise = new Promise(function (resolve) {
        resolveFollowUp = resolve;
      });
      state.followUp = { promise: promise, resolve: resolveFollowUp };
    }
    return state.followUp.promise;
  }
  return runEntrySync(entryId, state, readEntry);
}

function runEntrySync(entryId, state, readEntry) {
  state.inFlight = true;
  // Per-attempt flag: set once this attempt has timed out, so its late
  // response knows to leave the queue alone.
  const attempt = { timedOut: false };

  return new Promise(function (resolve) {
    let settled = false;
    function settle(result) {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(result);
      finishEntrySync(entryId, state);
    }

    const timer = setTimeout(function () {
      if (settled) {
        return;
      }
      attempt.timedOut = true;
      console.error('Sync of entry ' + entryId + ' timed out after ' + ENTRY_SYNC_TIMEOUT_MS + 'ms.');
      const toQueue = readEntry();
      if (toQueue) {
        queueFailedSync(toQueue);
      }
      settle(false);
    }, ENTRY_SYNC_TIMEOUT_MS);

    sendEntrySync(readEntry, attempt).then(settle, function () {
      settle(false);
    });
  });
}

// Releases the lock, then sends the one collapsed follow-up (if any)
// with the live entry as it is now.
function finishEntrySync(entryId, state) {
  state.inFlight = false;
  const followUp = state.followUp;
  state.followUp = null;
  if (followUp) {
    runEntrySync(entryId, state, function () {
      return findEntryById(entryId);
    }).then(followUp.resolve);
  } else if (entrySyncStates.get(entryId) === state) {
    entrySyncStates.delete(entryId);
  }
}

// One upsert attempt. Never throws.
async function sendEntrySync(readEntry, attempt) {
  // Failure path: queue the latest local state (if the entry still
  // exists) and show the banner - unless this attempt already timed
  // out, in which case the timeout already did that.
  function fail() {
    if (attempt.timedOut) {
      return false;
    }
    const toQueue = readEntry();
    if (toQueue) {
      queueFailedSync(toQueue);
    }
    return false;
  }

  // Account deletion: send nothing and queue nothing (a follow-up from
  // finishEntrySync() comes straight here, not through requestEntrySync()).
  if (accountDeletionInProgress) {
    return false;
  }

  try {
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      console.error('Could not get current user for syncEntryToSupabase:', userError && userError.message);
      return fail();
    }
    if (attempt.timedOut || accountDeletionInProgress) {
      return false;
    }

    // Read the entry NOW, after the await. Copied, so what's sent (and
    // its updatedAt, used for the queue check below) can't change while
    // the request is going out.
    const live = readEntry();
    if (!live) {
      return false;
    }
    const body = JSON.parse(JSON.stringify(live));

    const { error: upsertError } = await supabaseClient
      .from('Entries')
      .upsert(
        {
          user_id: user.id,
          entry_id: body.id,
          // entry.updatedAt is a Date.now() number (milliseconds), but
          // the updated_at column is a timestamptz, so convert it to an
          // ISO date string - same as migrateLocalDataToSupabase() does.
          updated_at: new Date(body.updatedAt || Date.now()).toISOString(),
          data: body
        },
        { onConflict: 'user_id,entry_id' }
      );

    if (upsertError) {
      console.error('Could not sync entry to Supabase:', upsertError.message);
      return fail();
    }

    // A late answer to an attempt that already timed out: the timeout
    // queued the entry and a newer attempt may be running, so leave the
    // queue exactly as it is.
    if (attempt.timedOut) {
      return false;
    }

    // Synced - drop the queued copy if it's no newer than what was sent.
    // Otherwise an older queued version could get retried later and
    // overwrite this one in Supabase.
    await removePendingWriteIfSynced(body.id, body.updatedAt).catch(function (err) {
      console.error('Could not remove pending write for entry ' + body.id + ':', err);
    });
    return true;
  } catch (err) {
    console.error('Could not sync entry to Supabase:', err);
    return fail();
  }
}

// The delete counterpart to syncEntryToSupabase() above: removes ONE
// entry's row from this user's "Entries" table, matched on the same
// (user_id, entry_id) pair the upsert uses. Only for deleting a whole
// entry (a comic or a quick note) - scenes and characters live inside
// an entry's data blob, not their own rows, so deleting one of those
// is just a normal syncEntryToSupabase() of the parent entry instead.
//
// Same fire-and-forget rules as syncEntryToSupabase(): runs after
// saveToStorage(), callers don't await it, and failures are logged and
// show the 'error' sync banner (deletes aren't queued offline, so the
// delete really didn't happen).
async function deleteEntryFromSupabase(entryId) {
  if (accountDeletionInProgress) {
    return;
  }
  try {
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      console.error('Could not get current user for deleteEntryFromSupabase:', userError && userError.message);
      showSyncBanner('error');
      return;
    }

    const { error: deleteError } = await supabaseClient
      .from('Entries')
      .delete()
      .eq('user_id', user.id)
      .eq('entry_id', entryId);

    if (deleteError) {
      console.error('Could not delete entry from Supabase:', deleteError.message);
      showSyncBanner('error');
    }
  } catch (err) {
    console.error('Could not delete entry from Supabase:', err);
    showSyncBanner('error');
  }
}

// --- Lists ---
// Named lists of comics, stored one row per list in the "lists" table
// (unique on user_id + list_id). Each list's items column is a jsonb
// array of { entry_id, added_at }, where entry_id is a comic's id (see
// generateComicId()) and added_at is a Date.now() number. A comic can
// be in any number of lists. Items are kept newest-added first.
//
// Same pattern as entries: userLists (declared next to manhwaEntries)
// is the in-memory copy, loadListsFromSupabase() fills it after login,
// every change upserts the whole list, and failed syncs go to the
// offline pending-writes queue under the key "list:" + listId.
// The Lists tab UI is in the "--- Lists tab ---" section.

// Copies a list so a sync (or the queue) holds a fixed version, even if
// the live list in userLists is edited again while the request is in
// flight.
function snapshotList(list) {
  return {
    listId: list.listId,
    name: list.name,
    description: list.description,
    visibility: list.visibility,
    items: list.items.map(function (item) {
      return { entry_id: item.entry_id, added_at: item.added_at };
    }),
    updatedAt: list.updatedAt
  };
}

function findList(listId) {
  return userLists.find(function (list) {
    return list.listId === listId;
  }) || null;
}

// Pushes ONE list up to the "lists" table. Same rules as
// syncEntryToSupabase(): fire-and-forget for callers, failures are
// logged and queued offline, success drops any older queued copy, and
// it returns true (synced) / false (failed) for retryPendingWrites().
async function syncListToSupabase(list) {
  if (accountDeletionInProgress) {
    return false;
  }
  const snapshot = snapshotList(list);
  try {
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      console.error('Could not get current user for syncListToSupabase:', userError && userError.message);
      queueFailedListSync(snapshot.listId, snapshot, false, snapshot.updatedAt);
      return false;
    }

    const { error: upsertError } = await supabaseClient
      .from('lists')
      .upsert(
        {
          user_id: user.id,
          list_id: snapshot.listId,
          name: snapshot.name,
          description: snapshot.description,
          visibility: snapshot.visibility,
          items: snapshot.items,
          // updatedAt is a Date.now() number; the column is timestamptz.
          updated_at: new Date(snapshot.updatedAt || Date.now()).toISOString()
        },
        { onConflict: 'user_id,list_id' }
      );

    if (upsertError) {
      console.error('Could not sync list to Supabase:', upsertError.message);
      queueFailedListSync(snapshot.listId, snapshot, false, snapshot.updatedAt);
      return false;
    }

    await removeListPendingWriteIfSynced(snapshot.listId, snapshot.updatedAt).catch(function (err) {
      console.error('Could not remove pending write for list ' + snapshot.listId + ':', err);
    });
    return true;
  } catch (err) {
    console.error('Could not sync list to Supabase:', err);
    queueFailedListSync(snapshot.listId, snapshot, false, snapshot.updatedAt);
    return false;
  }
}

// Deletes ONE list's row, matched on user_id + list_id. Unlike
// deleteEntryFromSupabase(), a failure is queued as a deletion marker
// so the delete still happens once the connection is back. deletedAt
// (a Date.now() number) is the marker's updatedAt, so it outranks any
// older upsert of this list still sitting in the queue - and a
// successful delete removes that older upsert so it can't bring the
// list back on the next retry.
async function deleteListFromSupabase(listId, deletedAt) {
  if (accountDeletionInProgress) {
    return false;
  }
  try {
    const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !user) {
      console.error('Could not get current user for deleteListFromSupabase:', userError && userError.message);
      queueFailedListSync(listId, null, true, deletedAt);
      return false;
    }

    const { error: deleteError } = await supabaseClient
      .from('lists')
      .delete()
      .eq('user_id', user.id)
      .eq('list_id', listId);

    if (deleteError) {
      console.error('Could not delete list from Supabase:', deleteError.message);
      queueFailedListSync(listId, null, true, deletedAt);
      return false;
    }

    await removeListPendingWriteIfSynced(listId, deletedAt).catch(function (err) {
      console.error('Could not remove pending write for list ' + listId + ':', err);
    });
    return true;
  } catch (err) {
    console.error('Could not delete list from Supabase:', err);
    queueFailedListSync(listId, null, true, deletedAt);
    return false;
  }
}

// Reads this user's rows from "lists" into userLists. Called right
// after loadFromSupabase() in showAuthOrApp(). Clears userLists first so
// repeated calls don't duplicate. If the fetch fails, the current
// userLists is left as-is (same as loadFromSupabase()).
//
// options.canApply (optional): same as in loadFromSupabase() - checked
// right before userLists is replaced; false abandons the load.
// Returns true if userLists was replaced, false otherwise.
async function loadListsFromSupabase(options) {
  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    console.error('Could not get current user for loadListsFromSupabase:', userError && userError.message);
    return false;
  }

  const { data: rows, error: fetchError } = await supabaseClient
    .from('lists')
    .select('list_id, name, description, visibility, items, updated_at')
    .eq('user_id', user.id);

  if (fetchError) {
    console.error('Could not load lists from Supabase:', fetchError.message);
    return false;
  }

  // If someone else logged in while this was loading, these rows are
  // stale - don't put them in front of the new user.
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session || session.user.id !== user.id) {
    return false;
  }

  if (options && options.canApply && !(await options.canApply(user.id))) {
    return false;
  }

  userLists.length = 0;
  userListsOwnerId = user.id;

  rows.forEach(function (row) {
    const items = Array.isArray(row.items)
      ? row.items.filter(function (item) {
          return item && typeof item.entry_id === 'string';
        })
      : [];
    items.sort(function (a, b) {
      return (b.added_at || 0) - (a.added_at || 0);
    });

    userLists.push({
      listId: row.list_id,
      name: row.name || '',
      description: row.description || '',
      visibility: row.visibility || 'private',
      items: items,
      updatedAt: row.updated_at ? Date.parse(row.updated_at) : 0
    });
  });
  return true;
}

// Empties userLists. Called by showAuthOrApp() on logout and when a
// different user logs in, so one account's lists never show for another.
function clearUserLists() {
  userLists.length = 0;
  userListsOwnerId = null;
}

// Creates a new, empty, private list. Returns the new list, or null if
// the name is empty after trimming.
function createList(name) {
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    return null;
  }

  const list = {
    listId: generateListId(),
    name: trimmedName,
    description: '',
    visibility: 'private',
    items: [],
    updatedAt: Date.now()
  };
  userLists.push(list);
  syncListToSupabase(list);
  return list;
}

// Returns true if renamed, false if the list doesn't exist or the name
// is empty after trimming.
function renameList(listId, name) {
  const list = findList(listId);
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!list || !trimmedName) {
    return false;
  }

  list.name = trimmedName;
  list.updatedAt = Date.now();
  syncListToSupabase(list);
  return true;
}

// Removes the list locally and deletes its row. Returns false if no such
// list exists.
function deleteList(listId) {
  const list = findList(listId);
  if (!list) {
    return false;
  }

  userLists.splice(userLists.indexOf(list), 1);
  deleteListFromSupabase(listId, Date.now());
  return true;
}

// Adds a comic to the front of a list (newest-added first). Does
// nothing and returns false if the list doesn't exist or the comic is
// already in it.
function addEntryToList(listId, entryId) {
  const list = findList(listId);
  if (!list || !entryId) {
    return false;
  }
  const alreadyInList = list.items.some(function (item) {
    return item.entry_id === entryId;
  });
  if (alreadyInList) {
    return false;
  }

  list.items.unshift({ entry_id: entryId, added_at: Date.now() });
  list.updatedAt = Date.now();
  syncListToSupabase(list);
  return true;
}

// Returns false if the list doesn't exist or the comic wasn't in it.
function removeEntryFromList(listId, entryId) {
  const list = findList(listId);
  if (!list) {
    return false;
  }
  const remainingItems = list.items.filter(function (item) {
    return item.entry_id !== entryId;
  });
  if (remainingItems.length === list.items.length) {
    return false;
  }

  list.items = remainingItems;
  list.updatedAt = Date.now();
  syncListToSupabase(list);
  return true;
}

// Called when a comic (or quick note) is deleted: takes its id out of
// every list that has it, and syncs only the lists that changed.
function removeEntryFromAllLists(entryId) {
  userLists.forEach(function (list) {
    removeEntryFromList(list.listId, entryId);
  });
}

// Comics saved before the cover-image feature existed have no
// "id" or "hasImage" field yet (those didn't exist when they were
// first written out). Gives one entry every field the rest of this
// file assumes is always there (id, hasImage, type, volume, page,
// episode), filling in defaults for whichever ones are missing.
// Returns true if anything was actually backfilled, so callers can
// decide whether they need to persist the change.
//
// Shared by loadFromStorage() (below) and loadFromSupabase() (further
// down), since entries can now arrive from either place and both need
// the exact same defaults applied.
function backfillEntryDefaults(entry) {
  let backfilledSomething = false;

  if (!entry.id) {
    entry.id = generateComicId();
    backfilledSomething = true;
  }
  if (entry.hasImage === undefined) {
    entry.hasImage = false;
    backfilledSomething = true;
  }

  // Comics saved before the Type feature existed have no "type"
  // field yet either - give every one of THOSE type: 'Manhwa'.
  // This is the key piece of the migration: it's exactly what the
  // task means by "existing comics should automatically be treated
  // as type Manhwa" - an old entry already has its chapter number
  // sitting in entry.chapter untouched, so once it's labeled
  // 'Manhwa' here, formatProgressText() above reads that same
  // entry.chapter field and displays "Ch. <whatever it already
  // was>" exactly as before. Nothing about the comic's existing
  // data is moved, renamed, or rewritten - it just gains one new
  // label.
  if (entry.type === undefined) {
    entry.type = 'Manhwa';
    backfilledSomething = true;
  }

  // Likewise, an entry from before Other Comics/Videos existed has
  // no volume/page/episode fields at all yet. Give it empty ones so
  // every entry - old or new - has the same four progress fields,
  // which is what the rest of this file assumes (see the "Type"
  // section further up).
  if (entry.volume === undefined) {
    entry.volume = '';
    backfilledSomething = true;
  }
  if (entry.page === undefined) {
    entry.page = '';
    backfilledSomething = true;
  }
  if (entry.episode === undefined) {
    entry.episode = '';
    backfilledSomething = true;
  }

  // NOTE: entry.updatedAt (see touchEntry() near the top of this
  // file) is deliberately NOT backfilled here, unlike every field
  // above. Every other field gets a default value because the rest
  // of the code assumes it's always there. updatedAt is different:
  // renderList()'s sort further down this file treats "no
  // updatedAt at all" as its own special case meaning "put this at
  // the bottom, below anything with a real timestamp" - which is
  // exactly what we want for comics that existed before this
  // feature shipped. Giving them a fake timestamp here would
  // defeat that entirely, so we just leave the field missing and
  // let the sort handle it.

  return backfilledSomething;
}

// The reverse of saveToStorage(): reads that saved text string back
// out of localStorage and uses JSON.parse() to turn it back into a
// real JavaScript array of objects again, so it can be used like any
// other array (looped over, filtered, etc). If nothing has been
// saved yet, localStorage.getItem() returns null and we just leave
// manhwaEntries empty.
function loadFromStorage() {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (saved) {
    const savedEntries = JSON.parse(saved);

    // manhwaEntries is a const, so we can't replace it with a new
    // array - but we can push the saved entries into the existing
    // one. The ...savedEntries "spread" pushes each entry in one at
    // a time, same as if we'd typed them out individually.
    manhwaEntries.push(...savedEntries);

    // Backfill missing fields in memory only. Nothing is written back
    // to localStorage - Supabase is the source of truth now, and
    // loadFromSupabase() replaces this list once the user logs in.
    manhwaEntries.forEach(function (entry) {
      backfillEntryDefaults(entry);
    });
  }
}

// The Supabase equivalent of loadFromStorage(): reads this user's rows
// out of the "Entries" table instead of localStorage. Each row's
// "data" column holds the full entry object (the same shape that used
// to be saved to localStorage), so once we have the rows this works
// just like loadFromStorage() from that point on - same backfill,
// same renderList() call at the end.
//
// options (optional, used by the foreground refresh at the bottom of
// this file):
//   background: true - don't change libraryLoadState until the new rows
//     are actually applied, don't render, and fail silently (the
//     current entries are left exactly as they are).
//   canApply: async function returning true/false, checked right
//     before manhwaEntries is updated. Returning false abandons the
//     load, e.g. because the user started editing while it was fetching.
//
// Rows are merged INTO the existing entry objects (matched by id), so
// anything already holding an entry - the detail page, an edit form,
// the list picker, a pending callback - keeps pointing at the live one.
// See applyLoadedRowsToEntries() below.
//
// Returns false if nothing was applied, otherwise
// { changedIds: Set, removedIds: Set } (both may be empty).
async function loadFromSupabase(options) {
  const background = !!(options && options.background);
  const loadStateBefore = libraryLoadState;
  if (!background) {
    libraryLoadState = 'loading';
  }
  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    console.error('Could not get current user for loadFromSupabase:', userError && userError.message);
    if (!background) {
      libraryLoadState = 'error';
      renderList();
    }
    return false;
  }

  const { data: rows, error: fetchError } = await supabaseClient
    .from('Entries')
    .select('id, updated_at, data')
    .eq('user_id', user.id);

  if (fetchError) {
    console.error('Could not load entries from Supabase:', fetchError.message);
    if (!background) {
      libraryLoadState = 'error';
      renderList();
    }
    return false;
  }

  if (options && options.canApply && !(await options.canApply(user.id))) {
    return false;
  }

  // Reloading a library that's already loaded for this same user: use
  // the foreground refresh's guards, whoever called this.
  const isReload = manhwaEntriesOwnerId === user.id && loadStateBefore === 'loaded';
  if (isReload && !(await isEntryReloadAllowed(user.id))) {
    if (!background) {
      libraryLoadState = loadStateBefore;
    }
    return false;
  }

  // Entries with a queued (not yet synced) write for this user. Those
  // are never overwritten or removed by a load.
  const pendingEntryIds = new Set();
  try {
    (await getPendingWrites()).forEach(function (record) {
      if (record.user_id === user.id && record.kind !== 'list') {
        pendingEntryIds.add(record.entry_id);
      }
    });
  } catch (err) {
    console.error('Could not read pending writes before loading entries:', err);
  }

  // A different account's entries (or the old localStorage copy) are
  // thrown away; nothing about them should be merged or kept.
  if (manhwaEntriesOwnerId !== user.id) {
    manhwaEntries.length = 0;
  }

  const result = applyLoadedRowsToEntries(rows, pendingEntryIds);
  manhwaEntriesOwnerId = user.id;
  repointHeldEntries();

  libraryLoadState = 'loaded';
  lastDataRefreshAt = Date.now();
  if (!background) {
    renderList();
  }
  return result;
}

// true if a reload of the current user's entries may replace local data
// right now. Same guards as the foreground refresh: nothing open that a
// reload could clobber (unsaved notes, edit forms, the list picker...,
// see isForegroundRefreshBlocked()), no retry run in flight, and no
// queued entry writes for this user.
async function isEntryReloadAllowed(userId) {
  if (isForegroundRefreshBlocked() || retryPendingWritesPromise) {
    return false;
  }
  const pending = await getPendingWriteKinds(userId);
  return !pending.entry;
}

// true if the detail page's notes box has text that hasn't been saved
// with "Save Notes" yet.
function detailNotesHaveUnsavedChanges() {
  return detailView.style.display === 'block' && !!currentDetailEntry &&
    detailNotesTextarea.value !== (currentDetailEntry.notes || '');
}

// Merges loaded rows into manhwaEntries IN PLACE:
//   - an existing entry (same id) gets the row's fields copied onto the
//     SAME object, and keys the row no longer has are deleted from it;
//   - a new id is added; an id missing from the rows is removed.
// An existing entry is left exactly as it is when its local updatedAt
// is newer than the row's, when the offline queue holds a write for it,
// or when it's the detail page's entry and the notes box has unsaved
// text. A local entry missing from the rows is kept (not removed) in
// those same cases, e.g. one created offline that hasn't synced yet.
// Returns { changedIds, removedIds }.
function applyLoadedRowsToEntries(rows, pendingEntryIds) {
  const changedIds = new Set();
  const removedIds = new Set();
  const unsavedNotesEntry = detailNotesHaveUnsavedChanges() ? currentDetailEntry : null;

  const existingById = new Map();
  manhwaEntries.forEach(function (entry) {
    existingById.set(entry.id, entry);
  });

  function mustKeepLocal(entry, rowData) {
    if (pendingEntryIds.has(entry.id) || entry === unsavedNotesEntry) {
      return true;
    }
    return !!rowData && (entry.updatedAt || 0) > (rowData.updatedAt || 0);
  }

  const rowIds = new Set();
  rows.forEach(function (row) {
    const fresh = row.data;
    if (!fresh || typeof fresh !== 'object') {
      return;
    }
    // Same backfill loadFromStorage() does for old entries missing
    // fields like hasImage/type/volume/page/episode - applied here too
    // since entries loaded from Supabase can be just as old.
    backfillEntryDefaults(fresh);
    rowIds.add(fresh.id);

    const existing = existingById.get(fresh.id);
    if (!existing) {
      manhwaEntries.push(fresh);
      changedIds.add(fresh.id);
      return;
    }
    // Same version as what's here (same updatedAt + coverVersion +
    // thumbnailUrl): leave the object untouched, as the foreground
    // refresh always did.
    if (mustKeepLocal(existing, fresh) ||
        getEntryRefreshKey(existing) === getEntryRefreshKey(fresh)) {
      return;
    }
    Object.keys(existing).forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(fresh, key)) {
        delete existing[key];
      }
    });
    Object.assign(existing, fresh);
    // The detail page's Save Scene / Save Character handlers assume these
    // arrays exist (showDetailView() creates them), so don't take them
    // away from the entry it's showing.
    if (existing === currentDetailEntry) {
      if (!existing.scenes) {
        existing.scenes = [];
      }
      if (!existing.characters) {
        existing.characters = [];
      }
    }
    changedIds.add(existing.id);
  });

  // Remove entries the rows no longer have (deleted on another device),
  // unless they hold local work that hasn't reached Supabase yet.
  for (let i = manhwaEntries.length - 1; i >= 0; i--) {
    const entry = manhwaEntries[i];
    if (rowIds.has(entry.id) || mustKeepLocal(entry, null)) {
      continue;
    }
    if ((entry.updatedAt || 0) > lastDataRefreshAt && lastDataRefreshAt > 0) {
      // Created/edited here after the last load; its upsert may simply
      // not have landed before this fetch ran.
      continue;
    }
    manhwaEntries.splice(i, 1);
    removedIds.add(entry.id);
  }

  return { changedIds: changedIds, removedIds: removedIds };
}

// Safety net after every load: anything holding an entry object (the
// detail page, the card edit form, the Add to list picker, the Quick
// Note popup) is pointed at the object now in manhwaEntries with the
// same id. With the in-place merge above this only matters when the
// entries were reset for a different user. If the entry is gone, the
// card edit / picker / popup references are dropped; the detail page's
// is left for the caller, which goes back to the shelf.
function repointHeldEntries() {
  function fresh(entry) {
    if (!entry || manhwaEntries.indexOf(entry) !== -1) {
      return entry;
    }
    return findEntryById(entry.id);
  }
  if (currentDetailEntry) {
    currentDetailEntry = fresh(currentDetailEntry) || currentDetailEntry;
  }
  entryBeingEdited = fresh(entryBeingEdited);
  listPickerEntry = fresh(listPickerEntry);
  editingQuickNoteEntry = fresh(editingQuickNoteEntry);
}

// --- Cover images (IndexedDB) ---
//
// What is IndexedDB, in plain terms?
// -----------------------------------
// localStorage (used above for the comic list itself) is great for
// small bits of text, but it has a strict size limit (usually around
// 5MB total, for EVERYTHING it stores combined) and can only hold
// strings. A single decent-quality photo from a phone can easily be
// several MB all on its own - trying to stuff cover images into
// localStorage alongside manhwaEntries would blow through that limit
// almost immediately and could break the whole app.
//
// IndexedDB is a second, separate storage system built into the
// browser specifically for bigger and more complex data like this. Two
// differences from localStorage matter for us here:
//   1. Much higher storage limits (typically hundreds of MB or more,
//      depending on the browser/device) - plenty of room for photos.
//   2. It can store real binary data (a Blob - "Binary Large OBject",
//      basically "a file's raw bytes") directly, instead of forcing
//      everything into text first.
// The tradeoff is that IndexedDB's API is lower-level and more
// old-fashioned than localStorage's simple setItem()/getItem() - every
// read or write is done through a "transaction" and reports back via
// events (onsuccess/onerror) rather than just returning a value
// immediately. The three helper functions below (saveImageForComic,
// loadImageForComic, deleteImageForComic) wrap that up so the rest of
// this file can just call them and use the friendlier .then()/.catch()
// style instead, the same way fetch() or setTimeout-based code often
// does.
//
// How we connect an image back to the right comic:
// --------------------------------------------------
// IndexedDB stores each image under a "key", similar to how a plain
// JavaScript object looks things up by property name. We use each
// comic's own unique "id" field as that key (see generateComicId()
// below) - so "which comic does this image belong to" is answered by
// "whatever id it was saved under". The comic's own hasImage field
// (stored normally, in localStorage, right alongside its title/
// chapter/etc.) is just a fast yes/no flag - it tells the rendering
// code "bother checking IndexedDB for this one" without having to ask
// IndexedDB about EVERY comic on the shelf, most of which will never
// have a custom image at all.

// Makes a unique id for a newly-added comic, e.g.
// "comic-1798000000000-f3ap9k2". Date.now() (milliseconds since a
// fixed point in time) makes it extremely unlikely two comics get the
// same number even if added seconds apart, and the random suffix
// (Math.random() converted to a base-36 string, then trimmed to a few
// characters) protects against the rare case of two comics being
// added in the exact same millisecond.
function generateComicId() {
  return 'comic-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

// Same idea as generateComicId() above, just with a different prefix -
// used to give each Favorite Character their own unique id (see the
// "Favorite Characters" section further down this file). Character ids
// are their own separate id space from comic ids (a "character-..." id
// will never collide with a "comic-..." one), which matters because
// each character's picture is stored in IndexedDB keyed by this id -
// see saveImageForCharacter() etc. below.
function generateCharacterId() {
  return 'character-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

// Same idea again, for Lists (see the "--- Lists ---" section). Becomes
// the list_id column in the "lists" table.
function generateListId() {
  return 'list-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

// How wide (in pixels) a stored cover image is allowed to be. Photos
// straight off a phone are often 3000-4000px wide - far more detail
// than a ~280px-wide cover box on screen could ever show. resizeImageFile()
// below shrinks anything wider than this BEFORE it's saved, so storage
// stays small and the app stays fast no matter how large the original
// photo was.
const MAX_COVER_IMAGE_WIDTH = 500;

// Same idea as MAX_COVER_IMAGE_WIDTH above, just smaller - a character
// picture only ever needs to fill the small ~48px-wide avatar box it's
// shown in (see .character-avatar in style.css), nowhere near as big as
// a full cover image, so there's no reason to store it any bigger than
// this.
const MAX_CHARACTER_IMAGE_WIDTH = 200;

// Takes the raw File object straight out of a <input type="file">
// (see the coverImageInput "change" listener further down) and
// resolves to a smaller, compressed Blob ready to be stored. Simple
// explanation of how the resizing actually works:
//   1. Load the picked file into a normal <img> element in memory
//      (never shown on the page - it's just a temporary holder so the
//      browser can decode the photo and tell us its real width/height).
//   2. Work out a smaller target width/height that preserves the same
//      proportions (so the photo doesn't look stretched or squashed) -
//      if the photo's already narrower than MAX_COVER_IMAGE_WIDTH, it's
//      left at its original size instead of being scaled UP.
//   3. Draw that image onto an in-memory <canvas> at the smaller
//      size. A canvas is a drawing surface - drawing a big image onto
//      a small canvas is exactly how the resizing happens; the canvas
//      only ever holds the smaller version.
//   4. Export the canvas back out as a compressed JPEG Blob
//      (canvas.toBlob), which is the small file we actually store.
// Every step here is asynchronous (loading a file, decoding an image,
// and encoding a new one all take a moment), so this returns a Promise
// that resolves once the final Blob is ready.
function resizeImageFile(file, maxWidth) {
  return new Promise(function (resolve, reject) {
    // FileReader reads the raw file the user picked off their device
    // and hands it back to us as a "data URL" (the file's bytes,
    // encoded as text) - the format an <img> element's "src" can load
    // directly, without ever uploading the file anywhere.
    const reader = new FileReader();

    reader.onload = function () {
      const image = new Image();

      image.onload = function () {
        // Start from the photo's real size, then shrink both
        // dimensions by the same ratio if it's wider than allowed -
        // that's what keeps it looking correctly proportioned instead
        // of squashed.
        let targetWidth = image.width;
        let targetHeight = image.height;

        if (targetWidth > maxWidth) {
          const scaleRatio = maxWidth / targetWidth;
          targetWidth = maxWidth;
          targetHeight = Math.round(image.height * scaleRatio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        // getContext('2d') gives us a drawing tool for this canvas.
        // drawImage() below does the actual resizing: it draws the
        // full original photo, scaled to fit the smaller
        // targetWidth/targetHeight we just calculated.
        const canvasContext = canvas.getContext('2d');
        canvasContext.drawImage(image, 0, 0, targetWidth, targetHeight);

        // Turn the canvas's pixels into a compressed JPEG file
        // (a Blob) - the same kind of compression a camera app uses,
        // trading a small amount of image quality for a much smaller
        // file size. 0.8 (80%) is a good middle ground: noticeably
        // smaller than 100% quality, with no visible quality loss for
        // a small cover thumbnail like this.
        canvas.toBlob(
          function (blob) {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Could not process that image.'));
            }
          },
          'image/jpeg',
          0.8
        );
      };

      image.onerror = function () {
        reject(new Error('That file could not be read as an image.'));
      };

      image.src = reader.result;
    };

    reader.onerror = function () {
      reject(new Error('That file could not be read.'));
    };

    reader.readAsDataURL(file);
  });
}

// The name and version of our IndexedDB database, and the single
// "object store" (IndexedDB's word for something like a table) inside
// it where cover image Blobs are kept. A browser can have several
// separate IndexedDB databases; ours only needs the one.
const IMAGE_DB_NAME = 'manhwaNotesImagesDB';
// Bumped from 1 to 2 so that opening the database again (on anyone's
// existing saved data) triggers onupgradeneeded one more time - that's
// the one moment IndexedDB allows creating a new object store, which is
// how CHARACTER_STORE_NAME below gets added for everyone, without
// touching anything already saved in IMAGE_STORE_NAME.
// Bumped again from 2 to 3 to add COVER_VERSION_STORE_NAME (below).
// Bumped from 3 to 4 to add CHARACTER_IMAGE_VERSION_STORE_NAME (below).
const IMAGE_DB_VERSION = 4;
const IMAGE_STORE_NAME = 'coverImages';

// Which cloud coverVersion each local cover matches, keyed by entry id
// (value is the number from entry.coverVersion). Kept in its own small
// store because coverImages holds bare Blobs, and changing that shape
// would affect every reader. See "Cover cloud download" below.
const COVER_VERSION_STORE_NAME = 'coverVersions';

// A second, separate "table" inside this exact same database, used to
// store Favorite Character pictures - see the big "How we connect an
// image back to the right comic" comment above, and the "Favorite
// Characters" section further down this file. This is what "characters
// use the same system as comic covers" actually means in practice: the
// same database, the same Blob-in-IndexedDB approach, and (below) the
// same three save/load/delete helper functions generalized to work on
// either store - just its own store, keyed by each character's own id
// instead of a comic's id, so a character's picture can never
// accidentally overwrite (or get confused with) a comic's cover image.
const CHARACTER_IMAGE_STORE_NAME = 'characterImages';

// Which cloud imageVersion each local character image matches
// ("localImageVersion"), keyed by character id. The character
// equivalent of COVER_VERSION_STORE_NAME above.
const CHARACTER_IMAGE_VERSION_STORE_NAME = 'characterImageVersions';

// Opening an IndexedDB database is itself an asynchronous, event-based
// operation (same reasoning as FileReader above). This function wraps
// that in a Promise, and caches the result in imageDatabasePromise so
// we only ever actually open the database once - every later call just
// reuses that same already-open connection.
let imageDatabasePromise = null;
function openImageDatabase() {
  if (imageDatabasePromise) {
    return imageDatabasePromise;
  }

  imageDatabasePromise = new Promise(function (resolve, reject) {
    // indexedDB.open can throw (or indexedDB can be missing) when the
    // browser blocks storage - e.g. some private windows.
    let openRequest;
    try {
      openRequest = indexedDB.open(IMAGE_DB_NAME, IMAGE_DB_VERSION);
    } catch (error) {
      reject(imageStorageBlockedError(error));
      return;
    }

    // Fires the very first time this database is opened on this
    // device (or when IMAGE_DB_VERSION is bumped up later) - this is
    // the one place IndexedDB allows creating/changing object stores.
    openRequest.onupgradeneeded = function () {
      const db = openRequest.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) {
        db.createObjectStore(IMAGE_STORE_NAME);
      }
      // Added when IMAGE_DB_VERSION moved from 1 to 2 - guarded the same
      // way as IMAGE_STORE_NAME just above, so this also runs correctly
      // for a brand new database that's never existed before (which
      // jumps straight to version 2 and needs both stores created here
      // in one go, not just this one).
      if (!db.objectStoreNames.contains(CHARACTER_IMAGE_STORE_NAME)) {
        db.createObjectStore(CHARACTER_IMAGE_STORE_NAME);
      }
      // Added in version 3, guarded the same way.
      if (!db.objectStoreNames.contains(COVER_VERSION_STORE_NAME)) {
        db.createObjectStore(COVER_VERSION_STORE_NAME);
      }
      // Added in version 4, guarded the same way.
      if (!db.objectStoreNames.contains(CHARACTER_IMAGE_VERSION_STORE_NAME)) {
        db.createObjectStore(CHARACTER_IMAGE_VERSION_STORE_NAME);
      }
    };

    openRequest.onsuccess = function () {
      const db = openRequest.result;
      // If a newer copy of the app (in another tab) needs to upgrade
      // the database, close ours so we don't block it. The next image
      // read/write here simply reopens it.
      db.onversionchange = function () {
        db.close();
        imageDatabasePromise = null;
      };
      resolve(db);
    };

    openRequest.onerror = function () {
      reject(imageStorageBlockedError(openRequest.error));
    };
  });

  return imageDatabasePromise;
}

// Marks a failure to open or write the on-device image database (as
// opposed to a bad photo), so the cover picker can say storage is
// blocked - this is what Safari private windows do.
function imageStorageBlockedError(cause) {
  const error = new Error('Could not use on-device image storage');
  error.imageStorageBlocked = true;
  error.cause = cause;
  return error;
}

// Saves (or overwrites) an image Blob under one key, inside whichever
// object store is named. Using .put() (rather than .add()) means
// calling this a second time for a key that already has an image just
// replaces the old one - which is exactly what we want when a new photo
// is picked for a comic (or character) that already had one.
//
// This is written generically (storeName is a parameter, not always
// IMAGE_STORE_NAME) so that both the comic-cover helpers AND the
// character-picture helpers just below can share this one function
// instead of two near-identical copies of it - only *which store* they
// read/write differs between the two.
function saveImageToStore(storeName, key, imageBlob) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      // A failed write is treated like a failed open: Safari private
      // windows open the database fine but then fail every write, often
      // with a null error. Only the first reject counts.
      let transaction;
      let putRequest;
      try {
        transaction = db.transaction(storeName, 'readwrite');
        putRequest = transaction.objectStore(storeName).put(imageBlob, key);
      } catch (error) {
        reject(imageStorageBlockedError(error));
        return;
      }
      putRequest.onerror = function () { reject(imageStorageBlockedError(putRequest.error)); };
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(imageStorageBlockedError(transaction.error)); };
      transaction.onabort = function () { reject(imageStorageBlockedError(transaction.error)); };
    });
  });
}

// Reads back the image Blob saved under one key in the named store, or
// resolves to undefined if that key has never had one saved.
function loadImageFromStore(storeName, key) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(storeName, 'readonly');
      const getRequest = transaction.objectStore(storeName).get(key);
      getRequest.onsuccess = function () { resolve(getRequest.result); };
      getRequest.onerror = function () { reject(getRequest.error); };
    });
  });
}

// Deletes whatever image is saved under one key in the named store.
// Deleting a key that was never saved is harmless - IndexedDB just
// does nothing, no error.
function deleteImageFromStore(storeName, key) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).delete(key);
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// The three comic-cover-image functions the rest of this file already
// calls (coverImageInput's "change" handler, removeCoverImageButton,
// the delete-comic button, etc). Kept under their original names so
// none of that existing code has to change - each one just forwards to
// the generic *ToStore() function above, pointed at IMAGE_STORE_NAME.
function saveImageForComic(comicId, imageBlob) {
  return saveImageToStore(IMAGE_STORE_NAME, comicId, imageBlob);
}
function loadImageForComic(comicId) {
  return loadImageFromStore(IMAGE_STORE_NAME, comicId);
}
function deleteImageForComic(comicId) {
  return deleteImageFromStore(IMAGE_STORE_NAME, comicId);
}

// Records which cloud coverVersion this device's local cover matches.
function setLocalCoverVersion(comicId, coverVersion) {
  return saveImageToStore(COVER_VERSION_STORE_NAME, comicId, coverVersion);
}

// Resolves to { hasLocal, version } for one comic in a single read:
// whether a local cover Blob exists (count(), so the Blob itself isn't
// loaded) and the recorded localCoverVersion (undefined if none).
function getLocalCoverStatus(comicId) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction([IMAGE_STORE_NAME, COVER_VERSION_STORE_NAME], 'readonly');
      const countRequest = transaction.objectStore(IMAGE_STORE_NAME).count(comicId);
      const versionRequest = transaction.objectStore(COVER_VERSION_STORE_NAME).get(comicId);
      transaction.oncomplete = function () {
        resolve({ hasLocal: countRequest.result > 0, version: versionRequest.result });
      };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// Saves a cover DOWNLOADED from the cloud, together with the version it
// came from, in one transaction (both are written or neither). This is
// a local-only write: it never uploads and never touches
// entry.coverVersion. Only the download path uses it; picking a cover
// still goes through saveImageForComic() + uploadCoverInBackground().
function saveDownloadedCoverLocally(comicId, imageBlob, coverVersion) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction([IMAGE_STORE_NAME, COVER_VERSION_STORE_NAME], 'readwrite');
      transaction.objectStore(IMAGE_STORE_NAME).put(imageBlob, comicId);
      transaction.objectStore(COVER_VERSION_STORE_NAME).put(coverVersion, comicId);
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// The character-picture equivalents of the three functions just above -
// same generic *ToStore() functions, just pointed at
// CHARACTER_IMAGE_STORE_NAME instead, and keyed by a character's own id
// rather than a comic's id. See the "Favorite Characters" section
// further down this file for where these get called.
function saveImageForCharacter(characterId, imageBlob) {
  return saveImageToStore(CHARACTER_IMAGE_STORE_NAME, characterId, imageBlob);
}
function loadImageForCharacter(characterId) {
  return loadImageFromStore(CHARACTER_IMAGE_STORE_NAME, characterId);
}
// Removes the local image AND its recorded localImageVersion together,
// so a later download check never sees a version without an image.
function deleteImageForCharacter(characterId) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction([CHARACTER_IMAGE_STORE_NAME, CHARACTER_IMAGE_VERSION_STORE_NAME], 'readwrite');
      transaction.objectStore(CHARACTER_IMAGE_STORE_NAME).delete(characterId);
      transaction.objectStore(CHARACTER_IMAGE_VERSION_STORE_NAME).delete(characterId);
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// Records which cloud imageVersion this device's local character image
// matches. Character equivalent of setLocalCoverVersion().
function setLocalCharacterImageVersion(characterId, imageVersion) {
  return saveImageToStore(CHARACTER_IMAGE_VERSION_STORE_NAME, characterId, imageVersion);
}

// Resolves to { hasLocal, version } for one character in one read.
// Character equivalent of getLocalCoverStatus().
function getLocalCharacterImageStatus(characterId) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction([CHARACTER_IMAGE_STORE_NAME, CHARACTER_IMAGE_VERSION_STORE_NAME], 'readonly');
      const countRequest = transaction.objectStore(CHARACTER_IMAGE_STORE_NAME).count(characterId);
      const versionRequest = transaction.objectStore(CHARACTER_IMAGE_VERSION_STORE_NAME).get(characterId);
      transaction.oncomplete = function () {
        resolve({ hasLocal: countRequest.result > 0, version: versionRequest.result });
      };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// Saves a character image DOWNLOADED from the cloud together with its
// version, in one transaction. Local-only: never uploads and never
// touches character.imageVersion. Character equivalent of
// saveDownloadedCoverLocally().
function saveDownloadedCharacterImageLocally(characterId, imageBlob, imageVersion) {
  return openImageDatabase().then(function (db) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction([CHARACTER_IMAGE_STORE_NAME, CHARACTER_IMAGE_VERSION_STORE_NAME], 'readwrite');
      transaction.objectStore(CHARACTER_IMAGE_STORE_NAME).put(imageBlob, characterId);
      transaction.objectStore(CHARACTER_IMAGE_VERSION_STORE_NAME).put(imageVersion, characterId);
      transaction.oncomplete = function () { resolve(); };
      transaction.onerror = function () { reject(transaction.error); };
    });
  });
}

// --- Cloud image helpers (Supabase Storage) ---
//
// Building blocks for syncing cover and character images to the
// private "images" bucket. Comic COVERS are connected (upload on
// Choose Image, delete on Remove Image / comic delete - see the
// "Cover cloud sync" section below), and so are character images (see
// "Character image cloud sync"). The IndexedDB copy is still what the
// app displays. They are plain top-level functions, so they're global
// and can be tried from the browser Console.
//
// Character images live at "<userId>/characters/<characterId>/<imageVersion>"
// (legacy single file: "<userId>/characters/<characterId>"). Covers live at
// "<userId>/covers/<entryId>/<coverVersion>", e.g.
// "1234-abcd/covers/1699999999999/1700000000123" - one file per uploaded
// version. Older covers may still sit at the legacy single-file path
// "<userId>/covers/<entryId>"; downloads fall back to it and cleanup
// removes it.

// Shrinks an image File/Blob for upload and returns a Promise for a
// JPEG Blob. Wider than IMAGE_MAX_WIDTH -> scaled down proportionally;
// smaller images are never scaled up. imageOrientation: 'from-image'
// applies the photo's EXIF rotation so phone pictures aren't sideways.
async function resizeImageForUpload(fileOrBlob) {
  if (!(fileOrBlob instanceof Blob)) {
    throw new Error('resizeImageForUpload: expected a File or Blob.');
  }
  // An empty type is allowed (some pickers leave it blank) - decoding
  // below is the real test. A non-empty, non-image type is rejected.
  if (fileOrBlob.type && !fileOrBlob.type.startsWith('image/')) {
    throw new Error('resizeImageForUpload: file is not an image (type "' + fileOrBlob.type + '").');
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(fileOrBlob, { imageOrientation: 'from-image' });
  } catch (error) {
    throw new Error('resizeImageForUpload: could not decode this image. It may be corrupted or an unsupported format.');
  }

  try {
    let width = bitmap.width;
    let height = bitmap.height;
    if (!width || !height) {
      throw new Error('resizeImageForUpload: image has no size.');
    }
    if (width > IMAGE_MAX_WIDTH) {
      height = Math.round(height * (IMAGE_MAX_WIDTH / width));
      width = IMAGE_MAX_WIDTH;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    // JPEG has no transparency - without a white fill first, see-through
    // parts of a PNG would come out black.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);

    return await new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('resizeImageForUpload: the browser could not export the image as JPEG.'));
        }
      }, 'image/jpeg', IMAGE_QUALITY);
    });
  } finally {
    bitmap.close();
  }
}

// Builds the cloud path for one image, or returns null (after logging
// why) if anything is wrong. kind must be exactly 'covers' or
// 'characters', and id must be a non-empty string with no slashes, so a
// bad value can never point at some other path.
//   characters: "<userId>/characters/<characterId>/<version>" - version
//               must be a positive integer (the character's imageVersion).
//   covers:     "<userId>/covers/<entryId>/<version>" - version must be
//               a positive integer (the entry's coverVersion). Every
//               uploaded cover gets its own path, so a browser/CDN can
//               never serve a stale cached copy of an older cover.
// The user id comes from getSession(), which reads the saved login
// locally with no network request, so this works while offline.
async function buildCloudImagePath(kind, id, version) {
  if (kind !== 'covers' && kind !== 'characters') {
    console.error('Cloud image: kind must be "covers" or "characters", got:', kind);
    return null;
  }
  if (!isValidCloudImageId(id)) {
    console.error('Cloud image: id must be a non-empty string with no slashes, got:', id);
    return null;
  }
  if (kind === 'covers' && !isValidCoverVersion(version)) {
    console.error('Cloud image: cover version must be a positive integer, got:', version);
    return null;
  }
  if (kind === 'characters' && !isValidCoverVersion(version)) {
    console.error('Cloud image: character image version must be a positive integer, got:', version);
    return null;
  }
  const userId = await getCloudImageUserId();
  if (!userId) return null;
  if (kind === 'covers') {
    return userId + '/covers/' + id + '/' + version;
  }
  return userId + '/characters/' + id + '/' + version;
}

function isValidCloudImageId(id) {
  return typeof id === 'string' && id.trim() !== '' && !id.includes('/') && !id.includes('\\');
}

function isValidCoverVersion(version) {
  return Number.isSafeInteger(version) && version > 0;
}

async function getCloudImageUserId() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    console.error('Cloud image: not signed in.');
    return null;
  }
  return session.user.id;
}

// For one comic's covers: "folder" is "<userId>/covers/<entryId>" (the
// versioned files live inside it) and "legacy" is the old single-file
// path from before versioning - the same string, but as a file rather
// than a folder. Null (after logging) if the id is bad or logged out.
async function buildCoverCloudPaths(entryId) {
  if (!isValidCloudImageId(entryId)) {
    console.error('Cloud cover: id must be a non-empty string with no slashes, got:', entryId);
    return null;
  }
  const userId = await getCloudImageUserId();
  if (!userId) return null;
  const base = userId + '/covers/' + entryId;
  return { folder: base, legacy: base };
}

// Character equivalent of buildCoverCloudPaths(): "folder" is
// "<userId>/characters/<characterId>" (versioned files inside it) and
// "legacy" is the old single-file path at that same string.
async function buildCharacterCloudPaths(characterId) {
  if (!isValidCloudImageId(characterId)) {
    console.error('Cloud character image: id must be a non-empty string with no slashes, got:', characterId);
    return null;
  }
  const userId = await getCloudImageUserId();
  if (!userId) return null;
  const base = userId + '/characters/' + characterId;
  return { folder: base, legacy: base };
}

// True if a Supabase Storage error means "that file doesn't exist".
function isStorageNotFoundError(error) {
  if (!error) return false;
  const status = String(error.statusCode || error.status || '');
  const message = String(error.message || '').toLowerCase();
  const original = error.originalError;
  return status === '404' || message.includes('not found') ||
    !!(original && original.status === 404);
}

// Uploads (or replaces) one image. version is required for both
// 'covers' and 'characters' (see buildCloudImagePath()). Returns
// true on success, false on any failure. Never throws.
async function uploadImageToCloud(kind, id, blob, version) {
  return (await uploadImageToCloudResult(kind, id, blob, version, null)).ok;
}

// Same upload, but resolves { ok, error, permanent } so the image retry
// queue can tell a permanent failure (bad request, auth/RLS, too large)
// from a retryable one. If expectedUserId is given, it refuses to upload
// unless that is still the signed-in user, so a task queued for one
// account can never write into another account's folder. Never throws.
async function uploadImageToCloudResult(kind, id, blob, version, expectedUserId) {
  if (accountDeletionInProgress) {
    return { ok: false, error: 'account deletion in progress', permanent: false };
  }
  try {
    if (!(blob instanceof Blob)) {
      console.error('uploadImageToCloud: expected a Blob, got:', blob);
      return { ok: false, error: 'not a Blob', permanent: true };
    }
    const signedInUserId = await getCloudImageUserId();
    if (!signedInUserId) {
      return { ok: false, error: 'not signed in', permanent: false };
    }
    if (expectedUserId && signedInUserId !== expectedUserId) {
      return { ok: false, error: 'different user signed in', permanent: false };
    }
    const path = await buildCloudImagePath(kind, id, version);
    if (!path) return { ok: false, error: 'invalid cloud path', permanent: true };

    const { error } = await supabaseClient.storage
      .from('images')
      .upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
    if (error) {
      console.error('uploadImageToCloud failed for', path, error);
      return { ok: false, error: describeStorageError(error), permanent: isPermanentStorageError(error) };
    }
    return { ok: true };
  } catch (error) {
    console.error('uploadImageToCloud failed:', error);
    return { ok: false, error: describeStorageError(error), permanent: false };
  }
}

// The HTTP status of a Supabase Storage error, or 0 if there isn't one
// (network failure, thrown TypeError, ...). Storage sometimes reports
// the real status in statusCode (e.g. "403" for an RLS denial) with a
// generic 400 in status, so a numeric statusCode wins.
function getStorageErrorStatus(error) {
  if (!error) return 0;
  const code = Number(error.statusCode);
  if (Number.isInteger(code) && code >= 100) return code;
  const status = Number(error.status);
  if (Number.isInteger(status) && status >= 100) return status;
  const original = error.originalError;
  if (original && Number.isInteger(original.status)) return original.status;
  return 0;
}

const PERMANENT_STORAGE_STATUSES = [400, 401, 403, 404, 413, 415, 422];

// Permanent: 400/401/403/404/413/415/422. Everything else - network
// errors (no status), 408, 429, 5xx, unknown - is retryable.
function isPermanentStorageError(error) {
  return PERMANENT_STORAGE_STATUSES.indexOf(getStorageErrorStatus(error)) !== -1;
}

function describeStorageError(error) {
  if (!error) return 'unknown error';
  const status = getStorageErrorStatus(error);
  const message = String(error.message || error);
  return (status ? status + ' ' : '') + message.slice(0, 200);
}

// Downloads one image using the signed-in user's credentials (the
// bucket is private - no public URL). version is required for both
// kinds. Returns a Blob, or null if it doesn't exist or anything fails.
// Never throws. (A missing file is not logged as an error; the cover
// and character download syncs handle that case.)
async function downloadImageFromCloud(kind, id, version) {
  try {
    const path = await buildCloudImagePath(kind, id, version);
    if (!path) return null;

    const { data, error } = await supabaseClient.storage
      .from('images')
      .download(path);
    if (error) {
      if (!isStorageNotFoundError(error)) {
        console.error('downloadImageFromCloud failed for', path, error);
      }
      return null;
    }
    return data || null;
  } catch (error) {
    console.error('downloadImageFromCloud failed:', error);
    return null;
  }
}

// Deletes one image. version is required for both kinds. Returns true on success - including when it was already
// gone (Supabase's remove() doesn't error on a missing file, and a "not
// found" error is treated as success too). False on any other failure.
// Never throws.
async function deleteImageFromCloud(kind, id, version) {
  try {
    const path = await buildCloudImagePath(kind, id, version);
    if (!path) return false;

    const { error } = await supabaseClient.storage
      .from('images')
      .remove([path]);
    if (error) {
      if (isStorageNotFoundError(error)) {
        return true;
      }
      console.error('deleteImageFromCloud failed for', path, error);
      return false;
    }
    return true;
  } catch (error) {
    console.error('deleteImageFromCloud failed:', error);
    return false;
  }
}

// Downloads one comic's cover for the given coverVersion. If that
// versioned file doesn't exist, tries the legacy single-file path once.
// Resolves { blob } on success, { blob: null, missing: true } when
// neither file exists, or { blob: null, missing: false } on any other
// failure (logged). Never throws, never uploads.
async function downloadCoverFromCloud(entryId, version) {
  try {
    const versionedPath = await buildCloudImagePath('covers', entryId, version);
    const paths = await buildCoverCloudPaths(entryId);
    if (!versionedPath || !paths) {
      return { blob: null, missing: false };
    }

    const candidates = [versionedPath, paths.legacy];
    for (let i = 0; i < candidates.length; i++) {
      const { data, error } = await supabaseClient.storage
        .from('images')
        .download(candidates[i]);
      if (!error && data instanceof Blob) {
        return { blob: data, missing: false };
      }
      if (error && !isStorageNotFoundError(error)) {
        console.error('Cover download failed for', candidates[i], error);
        return { blob: null, missing: false };
      }
      // Not found - fall through to the legacy path (once).
    }
    return { blob: null, missing: true };
  } catch (error) {
    console.error('Cover download failed for entry ' + entryId + ':', error);
    return { blob: null, missing: false };
  }
}

// Removes one comic's cloud cover files: every file under
// "<userId>/covers/<entryId>/" except keepVersion (pass null to remove
// them all), plus the legacy "<userId>/covers/<entryId>" file if it
// exists. Returns true on success, false on any failure (logged).
// Never throws. Callers run it in the background via the entry's queue.
async function removeCloudCoverFiles(entryId, keepVersion) {
  return (await removeCloudCoverFilesResult(entryId, keepVersion, null)).ok;
}

// removeCloudCoverFiles() returning { ok, error, permanent }. See
// removeCloudImageFolderResult().
async function removeCloudCoverFilesResult(entryId, keepVersion, expectedUserId) {
  if (!isValidCloudImageId(entryId)) {
    console.error('Cloud cover: id must be a non-empty string with no slashes, got:', entryId);
    return { ok: false, error: 'invalid id', permanent: true };
  }
  return removeCloudImageFolderResult(
    function () { return buildCoverCloudPaths(entryId); },
    keepVersion, 'covers for entry ' + entryId, expectedUserId);
}

// Shared by the cover and character cleanup: removes every file in
// paths.folder except keepVersion (null removes them all) plus the
// legacy single-file path. Resolves { ok, error, permanent }. Never
// throws. With expectedUserId, refuses to run for any other user.
async function removeCloudImageFolderResult(buildPaths, keepVersion, label, expectedUserId) {
  try {
    const signedInUserId = await getCloudImageUserId();
    if (!signedInUserId) {
      return { ok: false, error: 'not signed in', permanent: false };
    }
    if (expectedUserId && signedInUserId !== expectedUserId) {
      return { ok: false, error: 'different user signed in', permanent: false };
    }
    const paths = await buildPaths();
    if (!paths) return { ok: false, error: 'invalid cloud path', permanent: true };

    const keepName = keepVersion == null ? null : String(keepVersion);
    const toRemove = [];
    const pageSize = 100;
    let offset = 0;
    while (true) {
      const { data, error } = await supabaseClient.storage
        .from('images')
        .list(paths.folder, { limit: pageSize, offset: offset });
      if (error) {
        console.error('Could not list cloud ' + label + ':', error);
        return { ok: false, error: describeStorageError(error), permanent: isPermanentStorageError(error) };
      }
      const page = data || [];
      page.forEach(function (item) {
        // item.id is null for sub-folders; only real files are removed.
        if (item && item.name && item.id !== null && item.name !== keepName) {
          toRemove.push(paths.folder + '/' + item.name);
        }
      });
      if (page.length < pageSize) break;
      offset += pageSize;
    }
    // Legacy single file; remove() is a no-op if it's not there.
    toRemove.push(paths.legacy);

    const { error } = await supabaseClient.storage
      .from('images')
      .remove(toRemove);
    if (error && !isStorageNotFoundError(error)) {
      console.error('Could not remove cloud ' + label + ':', error);
      return { ok: false, error: describeStorageError(error), permanent: isPermanentStorageError(error) };
    }
    return { ok: true };
  } catch (error) {
    console.error('Could not remove cloud ' + label + ':', error);
    return { ok: false, error: describeStorageError(error), permanent: false };
  }
}

// --- Cover cloud sync ---
// Background upload/delete of comic covers. The local IndexedDB copy
// is always saved first and is what the app shows; everything here is
// fire-and-forget and never blocks or undoes that local save.
//
// Each entry gets one queue ("chain") so only one cloud task runs per
// entry at a time, in the order they were requested. "latest" is a
// counter bumped by every new pick, Remove Image, or comic delete; a
// task remembers the number it was given and does nothing (or doesn't
// apply its result) if a newer one has come along since. That's what
// makes sure the LAST chosen image is the one that gets coverVersion,
// and an older upload finishing late can't overwrite a newer one or
// bring back a cover that was removed.
const coverCloudStates = new Map(); // entryId -> { latest, chain }

function getCoverCloudState(entryId) {
  let state = coverCloudStates.get(entryId);
  if (!state) {
    state = { latest: 0, chain: Promise.resolve() };
    coverCloudStates.set(entryId, state);
  }
  return state;
}

// Adds task to the end of this entry's queue. Errors are logged, and
// never break the queue for the tasks after it. Returns a promise for
// the task's own result (undefined if it threw). Never await this from
// INSIDE a task on the same chain - it would wait for itself.
function queueCoverCloudTask(entryId, task) {
  const state = getCoverCloudState(entryId);
  const result = state.chain.then(function () { return task(); }).catch(function (error) {
    console.error('Cover cloud task failed for entry ' + entryId + ':', error);
    return undefined;
  });
  state.chain = result;
  return result;
}

// Makes any queued or in-flight upload for this entry stale, so it
// won't set coverVersion when it finishes.
function cancelPendingCoverUploads(entryId) {
  getCoverCloudState(entryId).latest += 1;
}

// Called (not awaited) after a picked cover has been saved locally.
// Resizes the original picked file for upload, uploads it, and on
// success stamps entry.coverVersion and syncs the entry. On any
// failure (including not being logged in) it logs, leaves coverVersion
// as it was, and shows the small non-blocking banner.
// If the upload can't be attempted (offline / not signed in) or fails,
// an image task is queued (see "Image retry queue") so
// retryPendingImageTasks() finishes it later from the local copy.
function uploadCoverInBackground(entry, pickedFile) {
  const state = getCoverCloudState(entry.id);
  state.latest += 1;
  const myTurn = state.latest;
  const entryId = entry.id;
  const requestedAt = Date.now();
  // The account these entries belong to - the only one this cover may
  // ever be uploaded for.
  const ownerUserId = manhwaEntriesOwnerId;
  function isCurrent() {
    return myTurn === state.latest;
  }

  queueCoverCloudTask(entryId, async function () {
    // A newer pick (or a remove) is queued behind this one - skip.
    if (!isCurrent() || accountDeletionInProgress) {
      return;
    }

    const userId = await getImageSessionUserId();
    if (!userId || !navigator.onLine || (ownerUserId && userId !== ownerUserId)) {
      console.warn('Cover upload for entry ' + entryId + ' postponed (offline or not signed in); queued.');
      showSyncBanner('coverNotUploaded');
      enqueueImageTask('cover', entryId, entryId, ownerUserId || userId, requestedAt, null);
      return;
    }

    const result = await runCoverUpload(entryId, pickedFile, isCurrent, userId);
    if (result.status === 'failed' && isCurrent()) {
      showSyncBanner('coverNotUploaded');
    }
    handleImmediateUploadResult('cover', entryId, entryId, userId, requestedAt, result);
  });
}

// The cover upload flow itself, shared by uploadCoverInBackground() (the
// picked file) and reconcileImage() (the local copy, read at retry
// time). Must run as a task on this entry's cover chain. isCurrent()
// says whether a newer pick/remove/delete has superseded this run.
// Resolves one of:
//   { status: 'uploaded', version, cleanup }  cleanup: Promise<{ok,...}>
//   { status: 'stale' }    superseded; the newer task decides
//   { status: 'gone' }     the entry was deleted meanwhile
//   { status: 'failed', error, permanent, stage }
async function runCoverUpload(entryId, sourceBlob, isCurrent, expectedUserId) {
  let resized;
  try {
    resized = await resizeImageForUpload(sourceBlob);
  } catch (error) {
    console.error('Could not prepare cover for upload (entry ' + entryId + '):', error);
    return { status: 'failed', error: describeStorageError(error), permanent: true, stage: 'resize' };
  }
  if (!isCurrent()) {
    return { status: 'stale' };
  }

  // Decide the new version BEFORE uploading, and upload to its own
  // path. entry.coverVersion is NOT touched until the upload has
  // succeeded, so on failure the entry still points at a file that
  // exists. (Bumped past the current version on the off chance the
  // clock is behind it.)
  const before = findEntryById(entryId);
  if (!before) {
    return { status: 'gone' };
  }
  let newVersion = Date.now();
  if (isValidCoverVersion(before.coverVersion) && newVersion <= before.coverVersion) {
    newVersion = before.coverVersion + 1;
  }

  const uploaded = await uploadImageToCloudResult('covers', entryId, resized, newVersion, expectedUserId);
  if (!uploaded.ok) {
    console.error('Cover upload failed for entry ' + entryId + '; coverVersion left unchanged.');
    return { status: 'failed', error: uploaded.error, permanent: uploaded.permanent, stage: 'upload' };
  }

  // Uploaded, but something newer was requested while we were
  // uploading. The newer task runs next and decides coverVersion (and
  // its cleanup removes the file we just uploaded).
  if (!isCurrent()) {
    return { status: 'stale' };
  }

  // Stamp only coverVersion, on the live entry with that id. If it's
  // gone (deleted), do nothing; its delete cleans the cloud.
  const live = findEntryById(entryId);
  if (!live) {
    return { status: 'gone' };
  }
  live.coverVersion = newVersion;
  // The local cover IS this version, so the download sync must never
  // fetch it back. Written right away, before anything else can run.
  setLocalCoverVersion(entryId, newVersion).catch(function (error) {
    console.error('Could not record local cover version for entry ' + entryId + ':', error);
  });
  touchEntry(live);
  saveToStorage();

  // Not awaited here, so the chain isn't held up by the entry sync.
  return {
    status: 'uploaded',
    version: newVersion,
    cleanup: syncEntryThenRemoveOlderCovers(entryId, newVersion, isCurrent, expectedUserId)
  };
}

// Only once the entry (pointing at keepVersion) has synced are the
// older cloud files removed - until then other devices may still need
// them. Resolves { ok, error, permanent }; ok:false + retryable if the
// entry didn't sync. The removal runs as its own task on the entry's
// chain, so it never runs alongside another upload/delete for it.
function syncEntryThenRemoveOlderCovers(entryId, keepVersion, isCurrent, expectedUserId) {
  const live = findEntryById(entryId);
  if (!live) {
    return Promise.resolve({ ok: true });
  }
  return syncEntryToSupabase(live).then(function (synced) {
    if (!synced) {
      console.warn('Entry ' + entryId + ' not synced yet; older cloud covers kept for now.');
      return { ok: false, error: 'entry not synced yet', permanent: false };
    }
    return queueCoverCloudTask(entryId, async function () {
      // A newer pick/remove/delete came along: its own task handles
      // cleanup, and our keep-version may no longer be the right one.
      if (!isCurrent()) {
        return { ok: true };
      }
      const cleaned = await removeCloudCoverFilesResult(entryId, keepVersion, expectedUserId);
      if (!cleaned.ok) {
        console.error('Could not clean up older cloud covers for entry ' + entryId + '.');
      }
      return cleaned;
    }).then(function (cleaned) {
      return cleaned || { ok: false, error: 'cleanup task threw', permanent: false };
    });
  });
}

// Called (not awaited) when a cover is removed or its comic is
// deleted. Cancels any pending upload, then - once any upload already
// in flight has finished, so it can't put a file back afterwards -
// removes every cloud file under "<userId>/covers/<entryId>/" plus the
// legacy "<userId>/covers/<entryId>" file. If that can't be attempted
// (offline / not signed in) or fails, an image task is queued.
function deleteCoverFromCloudInBackground(entryId) {
  cancelPendingCoverUploads(entryId);
  const requestedAt = Date.now();
  const ownerUserId = manhwaEntriesOwnerId;
  queueCoverCloudTask(entryId, async function () {
    if (accountDeletionInProgress) {
      return;
    }
    const userId = await getImageSessionUserId();
    if (!userId || !navigator.onLine || (ownerUserId && userId !== ownerUserId)) {
      console.warn('Cloud cover delete for entry ' + entryId + ' postponed (offline or not signed in); queued.');
      enqueueImageTask('cover', entryId, entryId, ownerUserId || userId, requestedAt, null);
      return;
    }
    const deleted = await removeCloudCoverFilesResult(entryId, null, userId);
    if (!deleted.ok) {
      console.error('Could not delete cover from cloud for entry ' + entryId + '.');
    }
    handleImmediateDeleteResult('cover', entryId, entryId, userId, requestedAt, deleted);
  });
}

// A Blob on its own can't be used as an <img>/background-image source
// directly - it first needs to become a "object URL", a special
// temporary browser-only URL (looks like "blob:http://...") that
// points at that Blob's data in memory. Creating one of these is a
// little bit of work, so imageObjectUrlCache remembers the URL we
// already made for each comic id, keyed by that id - meaning every
// place that redraws the shelf (switching tabs, searching, zooming,
// editing) can reuse the SAME url instantly instead of re-reading the
// image out of IndexedDB and making a new one every single time.
const imageObjectUrlCache = new Map();

// Puts a cover image onto one cover box (a card's placeholder on the
// shelf, or the big box on the detail page) as a CSS background-image,
// and adds the "has-image" class that tells style.css to hide the "No
// Cover" text and fill the box with that image (see .cover-placeholder
// .has-image in style.css).
//
// Cover dimming: shelf and open-list card boxes carry the
// "dimmable-cover" class. On those, the photo goes into the
// --cover-image custom property instead, and style.css draws it on the
// box's ::before layer - so the Cover dimming filter can apply to the
// picture alone, not the status ribbon, text or border that share the
// box. Every other box (detail page, characters) keeps the plain
// inline background-image and is never dimmed.
function setCoverElementImage(coverElement, objectUrl) {
  const imageValue = 'url("' + objectUrl + '")';
  if (coverElement.classList.contains('dimmable-cover')) {
    coverElement.style.backgroundImage = '';
    coverElement.style.setProperty('--cover-image', imageValue);
  } else {
    coverElement.style.backgroundImage = imageValue;
  }
  coverElement.classList.add('has-image');
}

// The reverse of setCoverElementImage(): removes the background image
// and the "has-image" class, so the box falls back to showing its
// plain "No Cover" placeholder text again.
function clearCoverElementImage(coverElement) {
  coverElement.style.backgroundImage = '';
  coverElement.style.removeProperty('--cover-image');
  coverElement.classList.remove('has-image');
  delete coverElement.dataset.coverEntryId;
}

// Shows a comic's saved cover image on one cover box. Only ever called
// for a comic whose entry.hasImage is true (see renderList() and
// showDetailView() below) - this function's job is just "go get the
// image and display it", not deciding whether one exists.
//
// Reading out of IndexedDB is asynchronous (it can't return the image
// immediately), but redrawing the shelf (renderList()) is not - it
// builds and shows every card in one go. So the very first time a
// comic's image is needed, this box briefly shows as a plain "No
// Cover" placeholder until the IndexedDB read finishes a moment later,
// then the photo pops in. Every render after that first one is
// instant, because imageObjectUrlCache already has the url saved.
function applyCoverImageToElement(coverElement, comicId) {
  // Tags the box with its comic, so a cover that finishes downloading
  // from the cloud later can find and fill it in place (see
  // refreshShownCovers()).
  coverElement.dataset.coverEntryId = comicId;
  const cachedUrl = imageObjectUrlCache.get(comicId);
  if (cachedUrl) {
    setCoverElementImage(coverElement, cachedUrl);
    return;
  }

  loadImageForComic(comicId).then(function (imageBlob) {
    if (!imageBlob) {
      return;
    }

    const objectUrl = URL.createObjectURL(imageBlob);
    imageObjectUrlCache.set(comicId, objectUrl);

    // By the time this IndexedDB read finishes, the shelf might have
    // already been redrawn again for some other reason (e.g. the user
    // switched tabs while this was still loading) - in which case
    // coverElement is a leftover element that's no longer actually on
    // the page. document.body.contains() checks for exactly that, so
    // we don't bother updating an element nobody can see anymore.
    if (document.body.contains(coverElement)) {
      setCoverElementImage(coverElement, objectUrl);
    }
  }).catch(function (error) {
    console.error('Could not load cover image:', error);
  });
}

// Forgets the cached object URL for one comic and frees the memory it
// was using (URL.revokeObjectURL). Called whenever that comic's stored
// image is about to change or be removed, so we're never holding onto
// a url that points at an old, no-longer-correct image.
function forgetCachedImageUrl(comicId) {
  const cachedUrl = imageObjectUrlCache.get(comicId);
  if (cachedUrl) {
    URL.revokeObjectURL(cachedUrl);
    imageObjectUrlCache.delete(comicId);
  }
}

// --- Link covers (thumbnails) ---
// Manhwa, Other Comics and Videos. An entry with a link gets an automatic
// cover (entry.thumbnailUrl) when it's added or its link is edited - never
// by a background sweep, except old Videos (see backfillVideoThumbnails()).
// It's shown only when the user hasn't picked their own cover (hasImage).
// YouTube links are worked out locally with no network call; anything
// else asks the "link-preview-v2" Edge Function, always through the
// polite queue (spacing, limits, backoff). YouTube links
// never go to that function: Bulk Add's title lookup for them asks
// YouTube's oEmbed endpoint instead, through the same queue. All three
// fields below are optional, so older entries stay valid:
//   thumbnailUrl      - the thumbnail image (https)
//   thumbnailForLink  - the link that thumbnailUrl belongs to
//   thumbnailTriedFor - a link the function said has no thumbnail, so it
//                       isn't asked again until the link changes
//   totalChapters     - chapter count from MangaUpdates (a number), saved
//                       only when MangaUpdates answered for the link
//   detailsSource     - "mangaupdates" when those details came from there
// None of this calls touchEntry(), so the shelf order never changes.

const THUMBNAIL_FUNCTION_TIMEOUT_MS = 8000;
const BLOCKED_THUMBNAIL_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.lan'];

// true only for an https URL that's safe to put in an <img src>.
function isSafeThumbnailUrl(u) {
  if (typeof u !== 'string' || u.length === 0 || u.length > 2048) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(u);
  } catch (err) {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host === 'localhost') {
    return false;
  }
  // IPv6 literals come back wrapped in [...]; IPv4 literals are all digits/dots.
  if (host.startsWith('[') || /^[0-9.]+$/.test(host)) {
    return false;
  }
  return !BLOCKED_THUMBNAIL_HOST_SUFFIXES.some(function (suffix) {
    return host.endsWith(suffix);
  });
}

// safeUrl() plus "it actually parses as a URL". Returns '' if not.
function getValidVideoLink(link) {
  const cleaned = safeUrl(link);
  if (!cleaned) {
    return '';
  }
  try {
    new URL(cleaned);
    return cleaned;
  } catch (err) {
    return '';
  }
}

// Pure: no network. Returns the YouTube thumbnail for a YouTube link, or null.
function getYouTubeThumbnail(link) {
  const cleaned = safeUrl(link);
  if (!cleaned) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch (err) {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(function (part) { return part !== ''; });
  let id = null;

  if (host === 'youtu.be') {
    id = segments[0] || null;
  } else if (host === 'youtube.com' || host === 'www.youtube.com' ||
             host === 'm.youtube.com' || host === 'music.youtube.com') {
    if (segments.length === 1 && segments[0] === 'watch') {
      id = parsed.searchParams.get('v');
    } else if (segments.length >= 2 &&
               ['shorts', 'embed', 'live'].indexOf(segments[0]) !== -1) {
      id = segments[1];
    }
  }

  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
    return null;
  }
  return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg';
}

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'];
const YOUTUBE_OEMBED_TIMEOUT_MS = 6000;

// Pure: true for any link on a YouTube host (video or not). These never
// go to the link-preview Edge Function; see fetchYouTubeTitleViaOembed().
function isYouTubeLink(link) {
  try {
    return YOUTUBE_HOSTS.indexOf(new URL(link).hostname.toLowerCase().replace(/\.$/, '')) !== -1;
  } catch (err) {
    return false;
  }
}

// Titles that say nothing about the video: consent/bot/error pages and
// bare site names. Compared lowercase with surrounding punctuation removed.
const GENERIC_PAGE_TITLES = [
  'youtube', 'before you continue to youtube', 'just a moment', 'attention required',
  'access denied', '403 forbidden', '404', '404 not found', 'not found', 'error',
  'robot check', 'verify you are human'
];

// true if title is worth replacing a temporary "Video from ..." title with.
function isUsablePageTitle(title, link) {
  if (typeof title !== 'string') {
    return false;
  }
  const core = title.toLowerCase()
    .replace(/^[\s\p{P}\p{S}]+|[\s\p{P}\p{S}]+$/gu, '')
    .replace(/\s+/g, ' ');
  if (!core || GENERIC_PAGE_TITLES.indexOf(core) !== -1) {
    return false;
  }
  try {
    const host = new URL(link).hostname.toLowerCase().replace(/\.$/, '');
    if (core === host || core === host.replace(/^www\./, '')) {
      return false;
    }
  } catch (err) {
    // No usable host to compare against: the checks above are enough.
  }
  return true;
}

// YouTube's oEmbed endpoint, asked straight from the browser. Same rules
// and return shape as fetchThumbnailViaFunction(), and likewise only ever
// called by the polite queue. Never throws. A found title comes back with
// the locally worked-out thumbnail (so the queue treats it as a success);
// anything else - CORS block, network error, timeout, non-OK, non-JSON,
// missing or generic title - is a 'transient' failure with normal backoff.
async function fetchYouTubeTitleViaOembed(link) {
  if (!navigator.onLine || !(await isLoggedInForThumbnails())) {
    return { thumbnailUrl: null, failure: 'skip', reason: null };
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(function () { controller.abort(); }, YOUTUBE_OEMBED_TIMEOUT_MS) : null;
  try {
    const response = await fetch(
      'https://www.youtube.com/oembed?url=' + encodeURIComponent(link) + '&format=json',
      { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller ? controller.signal : undefined }
    );
    if (response.status === 429) {
      return { thumbnailUrl: null, failure: 'rate_limited', reason: 'rate_limited' };
    }
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || contentType.indexOf('json') === -1) {
      return { thumbnailUrl: null, failure: 'transient', reason: 'oembed_error' };
    }
    const data = await response.json();
    const title = data && typeof data.title === 'string' ? data.title.trim() : '';
    if (!isUsablePageTitle(title, link)) {
      return { thumbnailUrl: null, failure: 'transient', reason: 'no_title' };
    }
    const thumbnailUrl = getYouTubeThumbnail(link);
    if (thumbnailUrl) {
      return { thumbnailUrl: thumbnailUrl, failure: null, reason: null, title: title };
    }
    // A YouTube page with a title but no single video (e.g. a playlist).
    return { thumbnailUrl: null, failure: 'permanent', reason: 'no_image', title: title };
  } catch (err) {
    const timedOut = err && err.name === 'AbortError';
    return { thumbnailUrl: null, failure: 'transient', reason: timedOut ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

async function isLoggedInForThumbnails() {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    return !!session;
  } catch (err) {
    return false;
  }
}

// The extra details link-preview-v2 can send: a chapter count (MangaUpdates
// links only) and where they came from. Anything unexpected becomes null.
function readLinkDetails(data) {
  const source = data && data.source === 'mangaupdates' ? 'mangaupdates' : null;
  const count = data && data.chapterCount;
  const chapterCount = source && Number.isInteger(count) && count > 0 && count <= 100000 ? count : null;
  return { chapterCount: chapterCount, source: source };
}

// Asks the link-preview-v2 Edge Function. Never throws. Only ever called by
// the polite queue below (runThumbnailQueueItem), never directly. Returns
//   { thumbnailUrl: string|null, failure: string|null, reason: string|null,
//     title: string|null, chapterCount: number|null, source: string|null }
// thumbnailUrl is only set if isSafeThumbnailUrl() passes. title is the
// page title the function found (any answer that reached it), used by
// Bulk Add's temporary video titles. failure is:
//   null          - success (thumbnailUrl set)
//   'permanent'   - this page won't have one (blocked_url, not_html, no_image)
//   'transient'   - timeout, fetch_failed, network or function error
//   'rate_limited'- the function said "slow down" (429)
//   'daily_limit' - this user's daily link-preview limit on the server is
//                   used up (reason "daily_limit"): stop until the next UTC day
//   'unavailable' - the function couldn't check the daily limit (reason
//                   "unavailable"): not this link's fault, pause and retry later
//   'skip'        - offline / not logged in: not this link's fault
//   'host_paused' - the function won't look up this website right now
//                   (reason "paused": its switch is off, or
//                   "host_unavailable": the site refused us or changed its
//                   format). Not this link's fault: pause that host only.
async function fetchThumbnailViaFunction(link) {
  if (!navigator.onLine || !(await isLoggedInForThumbnails())) {
    return { thumbnailUrl: null, failure: 'skip', reason: null };
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = null;
  const timeout = new Promise(function (resolve) {
    timer = setTimeout(function () {
      if (controller) {
        controller.abort();
      }
      resolve({ timedOut: true });
    }, THUMBNAIL_FUNCTION_TIMEOUT_MS);
  });

  try {
    const invokeOptions = { body: { url: link } };
    if (controller) {
      invokeOptions.signal = controller.signal;
    }
    const outcome = await Promise.race([
      supabaseClient.functions.invoke('link-preview-v2', invokeOptions),
      timeout
    ]);

    if (outcome.timedOut) {
      return { thumbnailUrl: null, failure: 'transient', reason: 'timeout' };
    }

    const { data, error } = outcome;
    if (error) {
      const status = error.context && error.context.status;
      // 400 = the function refused this link (blocked_url). That won't
      // change until the link does.
      if (status === 400) {
        return { thumbnailUrl: null, failure: 'permanent', reason: 'blocked_url' };
      }
      if (status === 429) {
        return { thumbnailUrl: null, failure: 'rate_limited', reason: 'rate_limited' };
      }
      if (status === 401) {
        // Session expired mid-way: not the link's fault.
        return { thumbnailUrl: null, failure: 'skip', reason: null };
      }
      return { thumbnailUrl: null, failure: 'transient', reason: status ? 'function_error' : 'network' };
    }

    const title = data && typeof data.title === 'string' ? data.title : null;
    const details = readLinkDetails(data);
    if (data && isSafeThumbnailUrl(data.thumbnailUrl)) {
      return { thumbnailUrl: data.thumbnailUrl, failure: null, reason: null, title: title,
        chapterCount: details.chapterCount, source: details.source };
    }
    const reason = data && data.reason;
    if (reason === 'daily_limit' || reason === 'unavailable') {
      return { thumbnailUrl: null, failure: reason, reason: reason };
    }
    if (reason === 'paused' || reason === 'host_unavailable') {
      return { thumbnailUrl: null, failure: 'host_paused', reason: reason };
    }
    if (reason === 'no_image' || reason === 'not_html' || reason === 'blocked_url') {
      return { thumbnailUrl: null, failure: 'permanent', reason: reason, title: title,
        chapterCount: details.chapterCount, source: details.source };
    }
    if (data && !reason) {
      // Answered fine, but the thumbnail wasn't a usable https image.
      return { thumbnailUrl: null, failure: 'permanent', reason: 'no_image', title: title,
        chapterCount: details.chapterCount, source: details.source };
    }
    return { thumbnailUrl: null, failure: 'transient', reason: reason || 'function_error' };
  } catch (err) {
    const timedOut = err && err.name === 'AbortError';
    return { thumbnailUrl: null, failure: 'transient', reason: timedOut ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

// --- Polite thumbnail lookups (queue, spacing, limits, backoff) ---
// Every link-preview call goes through one queue so the app never
// hammers other websites or our Edge Function:
//   - 1 request at a time, at least 1.5s apart
//   - the same website host at most once every 5s (other hosts can go
//     in between while one waits)
//   - one lookup per normalized URL: entries sharing a link share it,
//     and a URL already queued isn't queued twice
//   - at most 30 per minute (this session) and 200 per day (this device)
//   - nothing while offline or while the tab is hidden; resumes after
//   - a 429, an "unavailable" answer or several errors in a row pauses the
//     whole queue 5 minutes
//   - a "daily_limit" answer (the server's per-user daily limit) stops
//     link-preview lookups until the next UTC day: no retries, no pause
//     loop, no message. YouTube links (oEmbed) don't use the function and
//     carry on. Remembered per user in localStorage (stopUntil).
// Failures are remembered per URL (attempt count + when to try again)
// in one localStorage key per signed-in user; see the STORAGE section.
// A lookup that's waiting just leaves the normal placeholder showing.
const THUMBNAIL_QUEUE_GAP_MS = 1500;
const THUMBNAIL_HOST_GAP_MS = 5000;
const THUMBNAIL_PER_MINUTE_LIMIT = 30;
const THUMBNAIL_PER_DAY_LIMIT = 200;
const THUMBNAIL_QUEUE_PAUSE_MS = 5 * 60 * 1000;
const THUMBNAIL_ERRORS_BEFORE_PAUSE = 3;
const THUMBNAIL_HOUR_MS = 60 * 60 * 1000;
const THUMBNAIL_DAY_MS = 24 * THUMBNAIL_HOUR_MS;
// blocked_url / not_html / no_image: won't fix themselves.
const THUMBNAIL_PERMANENT_RETRY_MS = 7 * THUMBNAIL_DAY_MS;
// Wait after the 1st, 2nd and 3rd temporary failure; the 4th stops.
const THUMBNAIL_TRANSIENT_BACKOFF_MS = [THUMBNAIL_HOUR_MS, THUMBNAIL_DAY_MS, 7 * THUMBNAIL_DAY_MS];
const THUMBNAIL_MAX_ATTEMPTS = 4;
const THUMBNAIL_MAX_RECORDS = 500;
const THUMBNAIL_LOOKUPS_STORAGE_PREFIX = 'thumbnailLookups:';
const THUMBNAIL_RETRY_LATER = Object.freeze({ thumbnailUrl: null, definitive: false });
// A link pasted or typed into the paste box may skip a hold from a
// temporary failure, but at most once per link in this window (stored
// as "f" on that link's record, so it survives a reload).
const THUMBNAIL_FORCED_RETRY_GAP_MS = 5 * 60 * 1000;
// How long one website is left alone after the function says it won't
// look it up right now (see setThumbnailHostPause()).
const THUMBNAIL_HOST_PAUSE_MS = Object.freeze({
  paused: THUMBNAIL_HOUR_MS,
  host_unavailable: 6 * THUMBNAIL_HOUR_MS
});
const REDGIFS_HOST = 'redgifs.com';

// Same page, different spelling -> same key: no #fragment, lowercase
// host, no trailing slash. '' if it isn't a usable http(s) URL.
function normalizeThumbnailLookupUrl(link) {
  try {
    const parsed = new URL(link);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }
    return parsed.toString();
  } catch (err) {
    return '';
  }
}

// "www.example.com" and "example.com" count as one site for spacing.
function getThumbnailLookupHost(urlKey) {
  try {
    return new URL(urlKey).hostname.replace(/^www\./, '');
  } catch (err) {
    return '';
  }
}

// --- STORAGE: failure/attempt records ---
// One localStorage key per signed-in user ("thumbnailLookups:<user id>"):
//   { urls: { <normalized url>: { a: attempts, t: last attempt time,
//             n: next allowed time, r: reason, s: true if stopped,
//             f: time of the last paste-box retry past this hold } },
//     day: 'Sun Dec 06 2026', dayCount: requests made that day,
//     stopUntil: time (ms) the server's daily limit lifts, or absent,
//     hostPause: { <host without www.>: time (ms) the host pause ends },
//     redgifsRetryDone: true once old RedGifs entries got their one retry }
// Successes aren't kept here (the entry itself saves the thumbnail).
// Every read/write is wrapped in try/catch: no storage = no memory,
// never an error. Removed on logout, account switch and account
// deletion (removeThumbnailLookupStorage()).
function getThumbnailLookupStorageKey() {
  return appSessionUserId ? THUMBNAIL_LOOKUPS_STORAGE_PREFIX + appSessionUserId : '';
}

function loadThumbnailLookupState() {
  const state = { urls: {}, day: '', dayCount: 0, hostPause: {} };
  const key = getThumbnailLookupStorageKey();
  if (!key) {
    return state;
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    if (parsed && typeof parsed === 'object') {
      if (parsed.urls && typeof parsed.urls === 'object' && !Array.isArray(parsed.urls)) {
        state.urls = parsed.urls;
      }
      if (typeof parsed.day === 'string') {
        state.day = parsed.day;
      }
      state.dayCount = Number(parsed.dayCount) || 0;
      if (Number(parsed.stopUntil) > 0) {
        state.stopUntil = Number(parsed.stopUntil);
      }
      if (parsed.hostPause && typeof parsed.hostPause === 'object' && !Array.isArray(parsed.hostPause)) {
        Object.keys(parsed.hostPause).forEach(function (host) {
          const until = Number(parsed.hostPause[host]);
          if (until > 0) {
            state.hostPause[host] = until;
          }
        });
      }
      if (parsed.redgifsRetryDone === true) {
        state.redgifsRetryDone = true;
      }
    }
  } catch (err) {
    // Unreadable/corrupt: start fresh.
  }
  return state;
}

function saveThumbnailLookupState(state) {
  const key = getThumbnailLookupStorageKey();
  if (!key) {
    return;
  }
  // Keep it small: only the most recent records.
  const urlKeys = Object.keys(state.urls);
  if (urlKeys.length > THUMBNAIL_MAX_RECORDS) {
    urlKeys.sort(function (x, y) {
      return (state.urls[x].t || 0) - (state.urls[y].t || 0);
    });
    urlKeys.slice(0, urlKeys.length - THUMBNAIL_MAX_RECORDS).forEach(function (k) {
      delete state.urls[k];
    });
  }
  // Host pauses that have ended aren't kept.
  const toSave = Object.assign({}, state);
  const now = Date.now();
  const hostPause = {};
  Object.keys(state.hostPause || {}).forEach(function (host) {
    if (Number(state.hostPause[host]) > now) {
      hostPause[host] = Number(state.hostPause[host]);
    }
  });
  if (Object.keys(hostPause).length > 0) {
    toSave.hostPause = hostPause;
  } else {
    delete toSave.hostPause;
  }
  try {
    localStorage.setItem(key, JSON.stringify(toSave));
  } catch (err) {
    // Storage full/unavailable: just not remembered.
  }
}

// Removes every user's thumbnail lookup records from this storage.
function removeThumbnailLookupStorage(storage) {
  try {
    const target = storage || window.localStorage;
    const keys = [];
    for (let i = 0; i < target.length; i++) {
      const key = target.key(i);
      if (key && key.indexOf(THUMBNAIL_LOOKUPS_STORAGE_PREFIX) === 0) {
        keys.push(key);
      }
    }
    keys.forEach(function (key) {
      target.removeItem(key);
    });
  } catch (err) {
    // Storage unavailable: nothing to remove.
  }
}

// The record for a URL if it's still "on hold" (waiting out its backoff,
// or stopped for good), otherwise null.
function getThumbnailLookupHold(urlKey) {
  const record = loadThumbnailLookupState().urls[urlKey];
  if (!record || typeof record !== 'object') {
    return null;
  }
  if (record.s || Date.now() < (Number(record.n) || 0)) {
    return record;
  }
  return null;
}

function isPermanentThumbnailReason(reason) {
  return reason === 'blocked_url' || reason === 'not_html' || reason === 'no_image';
}

function recordThumbnailLookupFailure(urlKey, reason, permanent) {
  const state = loadThumbnailLookupState();
  const previous = state.urls[urlKey];
  const attempts = ((previous && Number(previous.a)) || 0) + 1;
  const now = Date.now();
  const record = { a: attempts, t: now, r: reason };
  if (previous && Number(previous.f) > 0) {
    record.f = Number(previous.f);
  }
  if (permanent) {
    record.n = now + THUMBNAIL_PERMANENT_RETRY_MS;
  } else if (attempts >= THUMBNAIL_MAX_ATTEMPTS) {
    record.n = now;
    record.s = true;
  } else {
    record.n = now + THUMBNAIL_TRANSIENT_BACKOFF_MS[attempts - 1];
  }
  state.urls[urlKey] = record;
  saveThumbnailLookupState(state);
}

// Notes that the paste box just skipped this link's hold (see
// THUMBNAIL_FORCED_RETRY_GAP_MS).
function markForcedThumbnailRetry(urlKey) {
  const state = loadThumbnailLookupState();
  if (state.urls[urlKey] && typeof state.urls[urlKey] === 'object') {
    state.urls[urlKey].f = Date.now();
    saveThumbnailLookupState(state);
  }
}

function forgetThumbnailLookupFailure(urlKey) {
  const state = loadThumbnailLookupState();
  if (state.urls[urlKey]) {
    delete state.urls[urlKey];
    saveThumbnailLookupState(state);
  }
}

function getThumbnailDayStamp() {
  return new Date().toDateString();
}

function isThumbnailDailyLimitReached() {
  const state = loadThumbnailLookupState();
  return state.day === getThumbnailDayStamp() && state.dayCount >= THUMBNAIL_PER_DAY_LIMIT;
}

function countThumbnailRequestToday() {
  const state = loadThumbnailLookupState();
  const today = getThumbnailDayStamp();
  if (state.day !== today) {
    state.day = today;
    state.dayCount = 0;
  }
  state.dayCount++;
  saveThumbnailLookupState(state);
}

// Takes back one request counted by countThumbnailRequestToday() on
// dayStamp (a host pause answer doesn't count toward the device limit).
function uncountThumbnailRequestToday(dayStamp) {
  const state = loadThumbnailLookupState();
  if (state.day === dayStamp && state.dayCount > 0) {
    state.dayCount--;
    saveThumbnailLookupState(state);
  }
}

// --- Host pause (link-preview reasons "paused" / "host_unavailable") ---
// The function won't look up one website right now (today only RedGifs).
// That's never the link's fault: no failure record, no error count, no
// "no thumbnail" mark, no device-limit count. Instead the whole host is
// left alone for a while - 1 hour for "paused", 6 hours for
// "host_unavailable"; a longer pause is never shortened. Kept per user in
// the thumbnailLookups:<user id> record (hostPause), so the cleanup on
// logout, account switch and account deletion removes it too, plus an
// in-memory copy for when storage isn't available. While a pause is on,
// the sweep and the queue skip that host silently; only a paste-box
// lookup may still make its one request.
let thumbnailHostPauseMemory = { key: null, pauses: {} };
const thumbnailHostResumeTimers = new Map(); // host -> { timer, until }

// "WWW.RedGifs.com" -> "redgifs.com".
function normalizeThumbnailPauseHost(host) {
  return typeof host === 'string' ? host.toLowerCase().replace(/\.$/, '').replace(/^www\./, '') : '';
}

// The in-memory copy, for the signed-in user only.
function getThumbnailHostPauseMemory() {
  const key = getThumbnailLookupStorageKey();
  if (thumbnailHostPauseMemory.key !== key) {
    thumbnailHostPauseMemory = { key: key, pauses: {} };
  }
  return thumbnailHostPauseMemory.pauses;
}

// { <host>: until } for every pause still running (stored or in memory).
function getActiveThumbnailHostPauses() {
  const now = Date.now();
  const active = {};
  [loadThumbnailLookupState().hostPause, getThumbnailHostPauseMemory()].forEach(function (source) {
    Object.keys(source).forEach(function (host) {
      const until = Number(source[host]) || 0;
      if (until > now && until > (active[host] || 0)) {
        active[host] = until;
      }
    });
  });
  return active;
}

function isThumbnailHostPaused(host) {
  const key = normalizeThumbnailPauseHost(host);
  return !!key && !!getActiveThumbnailHostPauses()[key];
}

// reason: "paused" (1 hour) or "host_unavailable" (6 hours).
function setThumbnailHostPause(host, reason) {
  const key = normalizeThumbnailPauseHost(host);
  const length = THUMBNAIL_HOST_PAUSE_MS[reason] || 0;
  if (!key || !length) {
    return;
  }
  const memory = getThumbnailHostPauseMemory();
  const state = loadThumbnailLookupState();
  const stored = Number(state.hostPause[key]) || 0;
  const until = Math.max(Date.now() + length, Number(memory[key]) || 0, stored);
  memory[key] = until;
  if (until !== stored) {
    state.hostPause[key] = until;
    saveThumbnailLookupState(state);
  }
  scheduleThumbnailHostResume(key, until);
}

// One timer per paused host (never a loop): shortly after the pause ends,
// sweep that host's Videos again so the entries skipped meanwhile get
// their lookup. A random spread of up to 5 minutes keeps open tabs apart.
function scheduleThumbnailHostResume(host, until) {
  const existing = thumbnailHostResumeTimers.get(host);
  if (existing && existing.until >= until) {
    return;
  }
  if (existing) {
    clearTimeout(existing.timer);
  }
  const delay = Math.max(0, until - Date.now()) + 60000 + Math.floor(Math.random() * 5 * 60000);
  const timer = setTimeout(function () {
    thumbnailHostResumeTimers.delete(host);
    if (accountDeletionInProgress || !getThumbnailLookupStorageKey()) {
      return;
    }
    const stillUntil = getActiveThumbnailHostPauses()[host];
    if (stillUntil) {
      // Made longer meanwhile (another tab): wait for that instead.
      scheduleThumbnailHostResume(host, stillUntil);
      return;
    }
    // Only once the first sweep has run; before that it covers this host.
    if (thumbnailBackfillStarted) {
      sweepVideoThumbnails(host);
    }
  }, delay);
  thumbnailHostResumeTimers.set(host, { timer: timer, until: until });
}

function clearThumbnailHostResumeTimers() {
  thumbnailHostResumeTimers.forEach(function (entry) {
    clearTimeout(entry.timer);
  });
  thumbnailHostResumeTimers.clear();
}

// --- One-time retry for old RedGifs entries ---
// Before RedGifs had its own lookup, its pages got a permanent "no_image"
// answer, so those entries carry thumbnailTriedFor and the sweep skipped
// them for good. Each is retried until one RedGifs retry gets a final
// answer (a thumbnail or a permanent "no thumbnail"); then
// redgifsRetryDone is saved in the per-user record. Paused /
// host_unavailable answers don't count, so it tries again later.
const redgifsRetryUrlKeys = new Set(); // url keys picked for the retry this session

function noteRedgifsRetryFinalAnswer(urlKey) {
  if (!redgifsRetryUrlKeys.has(urlKey)) {
    return;
  }
  const state = loadThumbnailLookupState();
  if (!state.redgifsRetryDone) {
    state.redgifsRetryDone = true;
    saveThumbnailLookupState(state);
  }
}

// --- Server daily limit (link-preview reason "daily_limit") ---
// The limit is per user per UTC day, so it lifts at the next 00:00 UTC.
let linkPreviewResumeTimer = null;

function getNextUtcMidnight(now) {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

function getLinkPreviewStopUntil() {
  return Number(loadThumbnailLookupState().stopUntil) || 0;
}

function isLinkPreviewStoppedForToday() {
  return Date.now() < getLinkPreviewStopUntil();
}

// One timer (never a loop): shortly after the limit lifts, run the backfill
// again so entries still waiting get their lookups. A random spread of up to
// 10 minutes keeps every open tab from calling at exactly 00:00 UTC.
function scheduleLinkPreviewResume() {
  if (linkPreviewResumeTimer) {
    return;
  }
  const until = getLinkPreviewStopUntil();
  if (!until) {
    return;
  }
  const delay = Math.max(0, until - Date.now()) + 60000 + Math.floor(Math.random() * 10 * 60000);
  linkPreviewResumeTimer = setTimeout(function () {
    linkPreviewResumeTimer = null;
    if (accountDeletionInProgress || isLinkPreviewStoppedForToday()) {
      return;
    }
    thumbnailBackfillStarted = false;
    backfillVideoThumbnails();
  }, delay);
}

// Called once when the function answers "daily_limit": remember it, give
// up on every waiting link-preview lookup (YouTube ones stay queued), and
// set the one resume timer.
function stopLinkPreviewForToday() {
  const state = loadThumbnailLookupState();
  state.stopUntil = getNextUtcMidnight(Date.now());
  saveThumbnailLookupState(state);
  for (let i = thumbnailQueue.length - 1; i >= 0; i--) {
    const waiting = thumbnailQueue[i];
    if (!isYouTubeLink(waiting.link)) {
      thumbnailQueue.splice(i, 1);
      thumbnailQueueByKey.delete(waiting.urlKey);
      waiting.resolve(THUMBNAIL_RETRY_LATER);
    }
  }
  scheduleLinkPreviewResume();
}

// --- The queue itself (in memory, this page session) ---
const thumbnailQueue = [];                  // waiting items, oldest first
const thumbnailQueueByKey = new Map();      // url key -> item (waiting or running)
const thumbnailResultsByUrl = new Map();    // url key -> { thumbnailUrl, title, chapterCount, source } found this session
const thumbnailHostLastRequestAt = new Map();
const thumbnailRecentRequestTimes = [];     // for the per-minute limit
let thumbnailLastRequestAt = 0;
let thumbnailQueueBusy = false;
let thumbnailQueueTimer = null;
let thumbnailQueuePausedUntil = 0;
let thumbnailConsecutiveErrors = 0;
let thumbnailQueueGeneration = 0;

// Returns a promise for { thumbnailUrl, definitive, title?, chapterCount?, source? } - the same promise
// for every caller asking about the same URL. Resolves with "retry
// later" straight away if the URL is on hold or today's limit is used up.
// options.userInitiated (the paste box only): a hold from a temporary
// failure doesn't block, once per link per THUMBNAIL_FORCED_RETRY_GAP_MS,
// and neither does a host pause (it's one request the user asked for).
// Every other limit below still applies.
function queueThumbnailLookup(link, options) {
  const userInitiated = !!(options && options.userInitiated);
  const urlKey = normalizeThumbnailLookupUrl(link);
  // YouTube links are all asked at www.youtube.com (oEmbed), so they
  // share one host for spacing, youtu.be included.
  const host = isYouTubeLink(link) ? 'youtube.com' : getThumbnailLookupHost(urlKey);
  if (!urlKey || !host) {
    return Promise.resolve(THUMBNAIL_RETRY_LATER);
  }
  if (thumbnailResultsByUrl.has(urlKey)) {
    return Promise.resolve(Object.assign({ definitive: true }, thumbnailResultsByUrl.get(urlKey)));
  }
  const existing = thumbnailQueueByKey.get(urlKey);
  if (existing) {
    if (userInitiated) {
      // The paste box shares this request: a host pause mustn't drop it.
      existing.userInitiated = true;
    }
    return existing.promise;
  }
  if (!userInitiated && !isYouTubeLink(link)) {
    const pausedUntil = getActiveThumbnailHostPauses()[normalizeThumbnailPauseHost(host)];
    if (pausedUntil) {
      // Host pause: skipped silently (no request, no record, no message).
      scheduleThumbnailHostResume(normalizeThumbnailPauseHost(host), pausedUntil);
      return Promise.resolve(Object.assign({}, THUMBNAIL_RETRY_LATER, { hostPaused: true }));
    }
  }
  const hold = getThumbnailLookupHold(urlKey);
  if (hold) {
    const permanent = isPermanentThumbnailReason(hold.r);
    const mayForce = userInitiated && !permanent &&
      Date.now() - (Number(hold.f) || 0) >= THUMBNAIL_FORCED_RETRY_GAP_MS;
    if (!mayForce) {
      // Another entry already learned this page has no thumbnail: same answer.
      return Promise.resolve(permanent
        ? { thumbnailUrl: null, definitive: true }
        : Object.assign({}, THUMBNAIL_RETRY_LATER, { reason: hold.r }));
    }
  }
  if (isThumbnailDailyLimitReached()) {
    return Promise.resolve(THUMBNAIL_RETRY_LATER);
  }
  if (!isYouTubeLink(link) && isLinkPreviewStoppedForToday()) {
    // Server's daily limit used up: placeholder stays, tried again tomorrow.
    scheduleLinkPreviewResume();
    return Promise.resolve(THUMBNAIL_RETRY_LATER);
  }

  if (hold) {
    // Past every limit above: this paste-box retry uses up the window.
    markForcedThumbnailRetry(urlKey);
  }

  let resolveItem;
  const promise = new Promise(function (resolve) {
    resolveItem = resolve;
  });
  const item = { urlKey: urlKey, link: link, host: host, resolve: resolveItem, promise: promise,
    userInitiated: userInitiated };
  thumbnailQueue.push(item);
  thumbnailQueueByKey.set(urlKey, item);
  pumpThumbnailQueue();
  return promise;
}

// Gives up on everything still waiting (placeholders stay; a later
// session or the next day's backfill picks them up again).
function dropWaitingThumbnailLookups() {
  const waiting = thumbnailQueue.splice(0, thumbnailQueue.length);
  waiting.forEach(function (item) {
    thumbnailQueueByKey.delete(item.urlKey);
    item.resolve(THUMBNAIL_RETRY_LATER);
  });
}

// Gives up on waiting lookups for a paused host (paste-box ones stay).
// Silent: "retry later", no record; the host's resume timer picks the
// entries up again once the pause ends.
function dropThumbnailLookupsOnPausedHosts() {
  const pauses = getActiveThumbnailHostPauses();
  if (Object.keys(pauses).length === 0) {
    return;
  }
  for (let i = thumbnailQueue.length - 1; i >= 0; i--) {
    const waiting = thumbnailQueue[i];
    const host = normalizeThumbnailPauseHost(waiting.host);
    if (!waiting.userInitiated && !isYouTubeLink(waiting.link) && pauses[host]) {
      thumbnailQueue.splice(i, 1);
      thumbnailQueueByKey.delete(waiting.urlKey);
      scheduleThumbnailHostResume(host, pauses[host]);
      waiting.resolve(Object.assign({}, THUMBNAIL_RETRY_LATER, { hostPaused: true }));
    }
  }
}

// Starts the next request if one is allowed now; otherwise sets a timer
// for when it will be. Safe to call any time, as often as you like.
function pumpThumbnailQueue() {
  if (thumbnailQueueBusy || thumbnailQueue.length === 0) {
    return;
  }
  clearTimeout(thumbnailQueueTimer);
  thumbnailQueueTimer = null;
  // Offline / hidden: the 'online' and 'visibilitychange' listeners resume.
  if (!navigator.onLine || document.hidden || accountDeletionInProgress) {
    return;
  }
  if (isThumbnailDailyLimitReached()) {
    dropWaitingThumbnailLookups();
    return;
  }
  dropThumbnailLookupsOnPausedHosts();
  if (thumbnailQueue.length === 0) {
    return;
  }

  const now = Date.now();
  while (thumbnailRecentRequestTimes.length > 0 && thumbnailRecentRequestTimes[0] <= now - 60000) {
    thumbnailRecentRequestTimes.shift();
  }
  let readyAt = Math.max(thumbnailLastRequestAt + THUMBNAIL_QUEUE_GAP_MS, thumbnailQueuePausedUntil);
  if (thumbnailRecentRequestTimes.length >= THUMBNAIL_PER_MINUTE_LIMIT) {
    readyAt = Math.max(readyAt, thumbnailRecentRequestTimes[0] + 60000);
  }

  let pickIndex = -1;
  if (readyAt <= now) {
    let earliestHostReady = Infinity;
    for (let i = 0; i < thumbnailQueue.length; i++) {
      const hostReady = (thumbnailHostLastRequestAt.get(thumbnailQueue[i].host) || 0) + THUMBNAIL_HOST_GAP_MS;
      if (hostReady <= now) {
        pickIndex = i;
        break;
      }
      earliestHostReady = Math.min(earliestHostReady, hostReady);
    }
    if (pickIndex === -1) {
      readyAt = earliestHostReady;
    }
  }
  if (pickIndex === -1) {
    thumbnailQueueTimer = setTimeout(pumpThumbnailQueue, Math.max(50, readyAt - now + 20));
    return;
  }

  const item = thumbnailQueue.splice(pickIndex, 1)[0];
  runThumbnailQueueItem(item);
}

async function runThumbnailQueueItem(item) {
  const generation = thumbnailQueueGeneration;
  const startedAt = Date.now();
  thumbnailQueueBusy = true;
  thumbnailLastRequestAt = startedAt;
  thumbnailHostLastRequestAt.set(item.host, startedAt);
  thumbnailRecentRequestTimes.push(startedAt);
  const countedDay = getThumbnailDayStamp();
  countThumbnailRequestToday();

  let requeued = false;
  try {
    const outcome = isYouTubeLink(item.link)
      ? await fetchYouTubeTitleViaOembed(item.link)
      : await fetchThumbnailViaFunction(item.link);
    // Logged out / switched account meanwhile: resetThumbnailQueue()
    // already answered this item; don't write into the new user's records.
    if (generation !== thumbnailQueueGeneration) {
      return;
    }
    const found = {
      thumbnailUrl: outcome.thumbnailUrl || null,
      title: outcome.title || null,
      chapterCount: outcome.chapterCount || null,
      source: outcome.source || null
    };
    if (outcome.thumbnailUrl) {
      thumbnailConsecutiveErrors = 0;
      forgetThumbnailLookupFailure(item.urlKey);
      thumbnailResultsByUrl.set(item.urlKey, found);
      noteRedgifsRetryFinalAnswer(item.urlKey);
      item.resolve(Object.assign({ definitive: true }, found));
    } else if (outcome.failure === 'host_paused') {
      // The function won't look up this website right now: pause the
      // host and drop this item. Gently: no failure record, no error
      // count, no device-limit count, no "no thumbnail" mark (the answer
      // isn't definitive), not put back in line. The host's resume timer
      // brings it back once the pause ends.
      setThumbnailHostPause(item.host, outcome.reason);
      uncountThumbnailRequestToday(countedDay);
      item.resolve(Object.assign({}, THUMBNAIL_RETRY_LATER, { reason: outcome.reason, hostPaused: true }));
    } else if (outcome.failure === 'permanent') {
      thumbnailConsecutiveErrors = 0;
      recordThumbnailLookupFailure(item.urlKey, outcome.reason, true);
      noteRedgifsRetryFinalAnswer(item.urlKey);
      item.resolve(Object.assign({ definitive: true }, found));
    } else if (outcome.failure === 'daily_limit') {
      // The server's per-user daily limit: not this link's fault, so no
      // per-URL record and no error count. Stop link-preview lookups until
      // the next UTC day - no retry, no pause loop, no message.
      thumbnailConsecutiveErrors = 0;
      stopLinkPreviewForToday();
      item.resolve(THUMBNAIL_RETRY_LATER);
    } else if (outcome.failure === 'rate_limited' || outcome.failure === 'unavailable') {
      // Not this link's fault: put it back first in line and pause everything.
      thumbnailConsecutiveErrors = 0;
      thumbnailQueuePausedUntil = Date.now() + THUMBNAIL_QUEUE_PAUSE_MS;
      thumbnailQueue.unshift(item);
      requeued = true;
      console.warn(outcome.failure === 'unavailable'
        ? 'link-preview: unavailable, pausing thumbnail lookups for 5 minutes'
        : 'link-preview: rate limited, pausing thumbnail lookups for 5 minutes');
    } else if (outcome.failure === 'transient') {
      recordThumbnailLookupFailure(item.urlKey, outcome.reason, false);
      thumbnailConsecutiveErrors++;
      if (thumbnailConsecutiveErrors >= THUMBNAIL_ERRORS_BEFORE_PAUSE) {
        thumbnailConsecutiveErrors = 0;
        thumbnailQueuePausedUntil = Date.now() + THUMBNAIL_QUEUE_PAUSE_MS;
        console.warn('link-preview: several errors in a row, pausing thumbnail lookups for 5 minutes');
      }
      item.resolve(Object.assign({}, THUMBNAIL_RETRY_LATER, { reason: outcome.reason }));
    } else {
      // 'skip' (offline / logged out): try again another time, no record.
      item.resolve(THUMBNAIL_RETRY_LATER);
    }
  } catch (err) {
    if (generation === thumbnailQueueGeneration) {
      item.resolve(THUMBNAIL_RETRY_LATER);
    }
  } finally {
    if (generation === thumbnailQueueGeneration) {
      if (!requeued) {
        thumbnailQueueByKey.delete(item.urlKey);
      }
      thumbnailQueueBusy = false;
      pumpThumbnailQueue();
    }
  }
}

// Logout / account switch / account deletion: forget the queue and this
// session's results. Site spacing, the per-minute count and any pause
// are kept - those protect the websites and the function, not a user.
function resetThumbnailQueue() {
  thumbnailQueueGeneration++;
  clearTimeout(thumbnailQueueTimer);
  thumbnailQueueTimer = null;
  dropWaitingThumbnailLookups();
  thumbnailQueueByKey.forEach(function (item) {
    item.resolve(THUMBNAIL_RETRY_LATER);
  });
  thumbnailQueueByKey.clear();
  thumbnailResultsByUrl.clear();
  thumbnailQueueBusy = false;
  thumbnailConsecutiveErrors = 0;
  clearTimeout(linkPreviewResumeTimer);
  linkPreviewResumeTimer = null;
  // Host pauses belong to the user (their stored copy goes with
  // removeThumbnailLookupStorage()); forget the in-memory one too.
  thumbnailHostPauseMemory = { key: null, pauses: {} };
  clearThumbnailHostResumeTimers();
  redgifsRetryUrlKeys.clear();
}

window.addEventListener('online', pumpThumbnailQueue);
document.addEventListener('visibilitychange', function () {
  if (!document.hidden) {
    pumpThumbnailQueue();
  }
});

// The entry types that can have a link cover (everything but Quick Notes).
const LINK_COVER_TYPES = ['Manhwa', 'Other Comics', 'Videos'];

function canHaveLinkCover(entry) {
  return !!entry && LINK_COVER_TYPES.indexOf(entry.type) !== -1;
}

// No network: a thumbnail this entry's link already has somewhere -
// a YouTube link, or another entry with the same (normalized) link that
// already saved a thumbnail or a "no thumbnail" answer (its MangaUpdates
// chapter count comes along too). null if none. ignoreTriedFor: another
// entry's "no thumbnail" answer doesn't count (the RedGifs retry).
function findThumbnailWithoutLookup(link, entryId, ignoreTriedFor) {
  const youTubeThumbnail = getYouTubeThumbnail(link);
  if (youTubeThumbnail) {
    return { thumbnailUrl: youTubeThumbnail, definitive: true };
  }
  const urlKey = normalizeThumbnailLookupUrl(link);
  if (!urlKey) {
    return null;
  }
  for (let i = 0; i < manhwaEntries.length; i++) {
    const other = manhwaEntries[i];
    if (!other || other.id === entryId || !canHaveLinkCover(other)) {
      continue;
    }
    const otherDetails = {
      chapterCount: other.detailsSource === 'mangaupdates' ? (other.totalChapters || null) : null,
      source: other.detailsSource === 'mangaupdates' ? 'mangaupdates' : null
    };
    if (other.thumbnailForLink && isSafeThumbnailUrl(other.thumbnailUrl) &&
        normalizeThumbnailLookupUrl(other.thumbnailForLink) === urlKey) {
      return Object.assign({ thumbnailUrl: other.thumbnailUrl, definitive: true }, otherDetails);
    }
    if (!ignoreTriedFor && other.thumbnailTriedFor &&
        normalizeThumbnailLookupUrl(other.thumbnailTriedFor) === urlKey) {
      return Object.assign({ thumbnailUrl: null, definitive: true }, otherDetails);
    }
  }
  return null;
}

// Removes every thumbnail field (and the MangaUpdates details that
// belong to the same link). Returns true if anything was removed.
function clearThumbnailFields(entry) {
  const hadAny = entry.thumbnailUrl !== undefined ||
    entry.thumbnailForLink !== undefined ||
    entry.thumbnailTriedFor !== undefined ||
    entry.totalChapters !== undefined ||
    entry.detailsSource !== undefined;
  delete entry.thumbnailUrl;
  delete entry.thumbnailForLink;
  delete entry.thumbnailTriedFor;
  delete entry.totalChapters;
  delete entry.detailsSource;
  return hadAny;
}

// Saves (or removes) the MangaUpdates details from one lookup result.
// Only ever called for a link that was just looked up, so entries made
// before this feature are never touched unless their link is edited.
function applyLinkDetailsFields(entry, result) {
  if (result && result.source === 'mangaupdates') {
    entry.detailsSource = 'mangaupdates';
    if (result.chapterCount) {
      entry.totalChapters = result.chapterCount;
    } else {
      delete entry.totalChapters;
    }
  } else {
    delete entry.detailsSource;
    delete entry.totalChapters;
  }
}

// One lookup per entry+link at a time, so an edit and the backfill
// can't both call the function for the same link.
const thumbnailLookupsInFlight = new Map();

// Works out (or clears) the thumbnail for one entry, then syncs it.
// Safe to call any time; it does nothing if the entry is already
// resolved or already marked "no thumbnail" for its current link -
// unless options.ignoreTriedFor (the one-time RedGifs retry) asks again
// past that mark.
async function resolveThumbnailForEntry(entry, options) {
  const ignoreTriedFor = !!(options && options.ignoreTriedFor);
  if (!entry || !entry.id || accountDeletionInProgress) {
    return;
  }
  const entryId = entry.id;
  // Callers may hold an object captured earlier (setTimeout, backfill) -
  // work on the live entry with this id. Gone: do nothing.
  entry = findEntryById(entryId);
  if (!entry) {
    return;
  }
  const link = canHaveLinkCover(entry) ? getValidVideoLink(entry.link) : '';

  if (!link) {
    if (clearThumbnailFields(entry)) {
      syncEntryToSupabase(entry);
      refreshShownThumbnails(entryId);
    }
    return;
  }
  if (entry.thumbnailForLink === link || (entry.thumbnailTriedFor === link && !ignoreTriedFor)) {
    return;
  }

  const lookupKey = entryId + '|' + link;
  if (thumbnailLookupsInFlight.has(lookupKey)) {
    return thumbnailLookupsInFlight.get(lookupKey);
  }

  const lookup = (async function () {
    // YouTube / another entry's saved answer first (no network), then
    // the polite queue (may wait a while, or answer "retry later").
    const result = findThumbnailWithoutLookup(link, entryId, ignoreTriedFor) ||
      await queueThumbnailLookup(link);

    // Race guard: the entry may have been deleted, reloaded, or had its
    // link changed while we were waiting.
    const current = findEntryById(entryId);
    if (!current || !canHaveLinkCover(current) || getValidVideoLink(current.link) !== link) {
      return;
    }
    if (!result.definitive || accountDeletionInProgress) {
      return;
    }

    if (result.thumbnailUrl) {
      current.thumbnailUrl = result.thumbnailUrl;
      current.thumbnailForLink = link;
      delete current.thumbnailTriedFor;
    } else {
      delete current.thumbnailUrl;
      delete current.thumbnailForLink;
      current.thumbnailTriedFor = link;
    }
    applyLinkDetailsFields(current, result);
    // The progress label ("Ch. 12 / 74") may have changed too.
    if (current.detailsSource && entryBeingEdited === null) {
      renderList();
    }
    if (currentDetailEntry && currentDetailEntry.id === entryId) {
      updateDetailLinkDetails(current);
    }
    syncEntryToSupabase(current);
    refreshShownThumbnails(entryId);
  })().catch(function (err) {
    console.warn('Could not resolve thumbnail:', err);
  }).finally(function () {
    thumbnailLookupsInFlight.delete(lookupKey);
  });

  thumbnailLookupsInFlight.set(lookupKey, lookup);
  return lookup;
}

// After an entry was added or its link was edited: look up its cover
// (and any MangaUpdates details) in the background.
function scheduleThumbnailResolve(entry) {
  setTimeout(function () {
    resolveThumbnailForEntry(entry);
  }, 0);
}

// Bulk Add / Add Entry: a link saved with no title gets a temporary one
// ("Video from example.com", "Manhwa from example.com"). This asks the polite queue for the page
// (a non-YouTube link already queued for its thumbnail shares that same
// request) and swaps in the page's real title - but only if the title
// is still the temporary one and the link hasn't changed, so anything
// the user typed meanwhile wins. Never throws.
async function resolvePreviewTitleForEntry(entryId, link, temporaryTitle) {
  try {
    const result = await queueThumbnailLookup(link);
    const title = typeof (result && result.title) === 'string'
      ? result.title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)
      : '';
    const current = findEntryById(entryId);
    if (!isUsablePageTitle(title, link) || !current || accountDeletionInProgress ||
        current.title !== temporaryTitle || getValidVideoLink(current.link) !== link) {
      return;
    }
    // Open in an edit form right now: leave it, so saving that form
    // can't quietly undo (or be undone by) this swap.
    if ((entryBeingEdited && entryBeingEdited.id === entryId) ||
        (currentDetailEntry && currentDetailEntry.id === entryId && detailEditForm.style.display !== 'none')) {
      return;
    }
    // Like thumbnails, no touchEntry(): the shelf order stays put.
    current.title = title;
    saveToStorage();
    syncEntryToSupabase(current);
    if (currentDetailEntry && currentDetailEntry.id === entryId) {
      detailTitle.textContent = title;
    }
    // Don't redraw under someone's open inline edit; the next redraw shows it.
    if (entryBeingEdited === null) {
      renderList();
    }
  } catch (err) {
    console.warn('Could not fetch preview title:', err);
  }
}

// --- Thumbnail backfill (existing entries) ---
// Videos only, as before: Manhwa / Other Comics entries are looked up
// only when they're added or their link is edited, never swept here.
// Once per page session, after entries load: every Video whose link has
// no saved thumbnail (or "no thumbnail" answer) is handed to
// resolveThumbnailForEntry(). YouTube links need no network; the rest
// go through the polite queue, which does the spacing, the limits and
// skips links still waiting out a failure backoff. Skipped entirely if
// offline, logged out, or there are queued writes that haven't synced yet.
// Links on a paused host are skipped silently. Old RedGifs entries get
// their one-time retry here (see redgifsRetryUrlKeys).
let thumbnailBackfillStarted = false;

// Hands every Video still missing a cover to resolveThumbnailForEntry().
// onlyHost: just the links on that host (when its pause has ended).
function sweepVideoThumbnails(onlyHost) {
  const lookupState = loadThumbnailLookupState();
  const pauses = getActiveThumbnailHostPauses();
  manhwaEntries.forEach(function (entry) {
    if (!entry || entry.type !== 'Videos') {
      return;
    }
    const link = getValidVideoLink(entry.link);
    if (!link || entry.thumbnailForLink === link) {
      return;
    }
    const urlKey = normalizeThumbnailLookupUrl(link);
    const host = normalizeThumbnailPauseHost(getThumbnailLookupHost(urlKey));
    if (onlyHost && host !== onlyHost) {
      return;
    }
    if (host && pauses[host] && !isYouTubeLink(link)) {
      // Host pause: skip silently; its resume timer sweeps it later.
      scheduleThumbnailHostResume(host, pauses[host]);
      return;
    }
    let retry = false;
    if (entry.thumbnailTriedFor === link) {
      const mayRetry = host === REDGIFS_HOST && !entry.thumbnailUrl &&
        (!lookupState.redgifsRetryDone || redgifsRetryUrlKeys.has(urlKey));
      if (!mayRetry) {
        return;
      }
      retry = true;
      // Only an old "no thumbnail" hold is lifted; a hold from a temporary
      // failure is still waited out.
      const record = lookupState.urls[urlKey];
      if (record && isPermanentThumbnailReason(record.r)) {
        forgetThumbnailLookupFailure(urlKey);
      }
      redgifsRetryUrlKeys.add(urlKey);
    }
    // Not awaited: the queue paces these in the background.
    resolveThumbnailForEntry(entry, retry ? { ignoreTriedFor: true } : undefined);
  });
}

async function backfillVideoThumbnails() {
  if (thumbnailBackfillStarted || !navigator.onLine || accountDeletionInProgress) {
    return;
  }
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
      return;
    }
    const pending = await getPendingWriteKinds(session.user.id);
    if (pending.entry || pending.list || thumbnailBackfillStarted) {
      return;
    }
    thumbnailBackfillStarted = true;

    sweepVideoThumbnails('');
  } catch (err) {
    console.warn('Thumbnail backfill failed:', err);
  }
}

// --- Thumbnail display ---
// Priority: own cover (hasImage) > thumbnailUrl > the normal placeholder.
// Hidden in Private mode. Shown as an <img> inside the cover box (see
// .video-thumbnail in style.css); a failed load just removes it.
const failedThumbnailUrls = new Set();

function getDisplayableThumbnail(entry) {
  if (!canHaveLinkCover(entry) || entry.hasImage || displayMode === 'private') {
    return null;
  }
  const url = entry.thumbnailUrl;
  if (!isSafeThumbnailUrl(url) || failedThumbnailUrls.has(url)) {
    return null;
  }
  return url;
}

function findThumbnailImg(coverElement) {
  for (let i = 0; i < coverElement.children.length; i++) {
    if (coverElement.children[i].classList.contains('video-thumbnail')) {
      return coverElement.children[i];
    }
  }
  return null;
}

// Adds, updates or removes the thumbnail <img> in one cover box.
// Returns true if a thumbnail is now shown.
function applyThumbnailToCoverElement(coverElement, entry) {
  coverElement.dataset.thumbEntryId = entry.id;
  const url = getDisplayableThumbnail(entry);
  let img = findThumbnailImg(coverElement);

  if (!url) {
    if (img) {
      img.remove();
    }
    return false;
  }
  if (img && img.getAttribute('src') === url) {
    return true;
  }
  if (!img) {
    img = document.createElement('img');
    img.className = 'video-thumbnail';
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.loading = 'lazy';
    img.decoding = 'async';
    // First child, so the status ribbon (added after) stays on top.
    coverElement.insertBefore(img, coverElement.firstChild);
  }
  img.onerror = function () {
    failedThumbnailUrls.add(url);
    if (img.getAttribute('src') === url) {
      img.remove();
      coverElement.classList.remove('showing-thumbnail', 'thumbnail-natural');
    }
  };
  img.src = url;
  return true;
}

// The detail page's cover box. Only a Video with no own cover gets the
// thumbnail; everything else is left exactly as showDetailView() drew it.
// While the thumbnail loads (or if it fails) the box keeps the 16:9
// placeholder (.showing-thumbnail). Once it has loaded, .thumbnail-natural
// lets the box take the picture's own shape, uncropped (see style.css).
// Detail page only: shelf cards never get .thumbnail-natural.
function applyDetailThumbnail(entry) {
  const shown = applyThumbnailToCoverElement(detailCoverBox, entry);
  detailCoverBox.classList.toggle('showing-thumbnail', shown);
  // Start from the placeholder every time, so a shape from a previous
  // entry (or a previous URL) never sticks around.
  detailCoverBox.classList.remove('thumbnail-natural');
  const img = shown ? findThumbnailImg(detailCoverBox) : null;
  if (!img) {
    return;
  }
  const src = img.getAttribute('src');
  function markLoaded() {
    // Only if this same img still shows this same URL in the detail box
    // (a late load from an earlier entry must not resize the box).
    if (findThumbnailImg(detailCoverBox) === img && img.getAttribute('src') === src &&
        detailCoverBox.classList.contains('showing-thumbnail') && img.naturalWidth > 0) {
      detailCoverBox.classList.add('thumbnail-natural');
    }
  }
  img.onload = markLoaded;
  if (img.complete) {
    markLoaded();
  }
}

// Redraws the thumbnail on every box currently showing this entry,
// without a full renderList() (which could wipe an edit in progress).
function refreshShownThumbnails(entryId) {
  const entry = findEntryById(entryId);
  Array.prototype.forEach.call(
    document.querySelectorAll('[data-thumb-entry-id]'),
    function (element) {
      if (element === detailCoverBox || element.dataset.thumbEntryId !== entryId) {
        return;
      }
      if (entry) {
        applyThumbnailToCoverElement(element, entry);
      }
    }
  );
  if (entry && currentDetailEntry && currentDetailEntry.id === entryId &&
      detailView.style.display === 'block') {
    applyDetailThumbnail(entry);
  }
}

// --- Cover cloud download ---
// Brings covers chosen on another device onto this one. For each comic
// with an entry.coverVersion, if this device has no local cover or its
// recorded localCoverVersion (COVER_VERSION_STORE_NAME) is different,
// it downloads the cloud copy with the authenticated helper and saves
// it locally WITHOUT uploading (saveDownloadedCoverLocally()). Covers
// only. Nothing here deletes a local cover or makes a public URL.

const MAX_COVER_DOWNLOADS = 3;
let activeCoverDownloads = 0;
const coverDownloadWaiters = [];

// Simple "at most 3 at once" gate shared by every download path.
function acquireCoverDownloadSlot() {
  if (activeCoverDownloads < MAX_COVER_DOWNLOADS) {
    activeCoverDownloads++;
    return Promise.resolve();
  }
  return new Promise(function (resolve) {
    coverDownloadWaiters.push(resolve);
  });
}
function releaseCoverDownloadSlot() {
  const next = coverDownloadWaiters.shift();
  if (next) {
    next(); // hand the slot straight to the next waiter
  } else {
    activeCoverDownloads--;
  }
}

// The logged-in user downloads run for (null when logged out), and a
// counter bumped whenever that changes, so a download started for one
// account is thrown away if it finishes after a logout/user switch.
let coverSyncUserId = null;
let coverSyncGeneration = 0;
// "entryId|coverVersion" keys that failed to download this page
// session; not retried until the next page load, 'online' event, or
// logout/user switch.
const coverDownloadFailures = new Set();
// entryId -> Promise<boolean>, so the sync and getCoverUrl() never
// download the same cover twice at once.
const coverDownloadsInFlight = new Map();

// Called by showAuthOrApp() with the session's user id, or null.
function setCoverSyncUser(userId) {
  if (userId === coverSyncUserId) {
    return;
  }
  coverSyncUserId = userId;
  coverSyncGeneration++;
  coverDownloadFailures.clear();
}

// Downloads and saves one comic's cloud cover if this device needs it.
// Resolves true only if a new cover was actually saved locally, false
// otherwise (nothing needed, skipped, failed). Never rejects, never
// uploads, never changes entry.coverVersion.
function downloadCoverIfNeeded(entryId) {
  const existing = coverDownloadsInFlight.get(entryId);
  if (existing) {
    return existing;
  }

  const attempt = (async function () {
    const entry = findEntryById(entryId);
    if (!entry || !entry.coverVersion || !coverSyncUserId || !navigator.onLine ||
        accountDeletionInProgress) {
      return false;
    }
    const version = entry.coverVersion;
    const failureKey = entryId + '|' + version;
    if (coverDownloadFailures.has(failureKey)) {
      return false;
    }

    // Captured BEFORE reading local state: a cover pick, Remove Image or
    // comic delete bumps this, and then whatever we download is stale.
    const cloudState = getCoverCloudState(entryId);
    const turnAtStart = cloudState.latest;
    const generation = coverSyncGeneration;

    const status = await getLocalCoverStatus(entryId);
    if (status.hasLocal && status.version === version) {
      return false; // already up to date
    }

    // Requests the file for entry.coverVersion, falling back once to
    // the legacy single-file path (see downloadCoverFromCloud()).
    let result = { blob: null, missing: false };
    await acquireCoverDownloadSlot();
    try {
      if (generation !== coverSyncGeneration) {
        return false;
      }
      result = await downloadCoverFromCloud(entryId, version);
    } finally {
      releaseCoverDownloadSlot();
    }

    if (generation !== coverSyncGeneration) {
      return false; // logged out / switched user meanwhile
    }
    const blob = result.blob;
    if (result.missing) {
      // Neither the versioned nor the legacy file exists: keep the
      // placeholder, no error. Remembered like a failure so it isn't
      // asked for again on every render this session.
      coverDownloadFailures.add(failureKey);
      return false;
    }
    if (!(blob instanceof Blob)) {
      console.warn('Cover download unavailable for entry ' + entryId + ' (version ' + version + '); will retry on next load or when back online.');
      coverDownloadFailures.add(failureKey);
      return false;
    }

    // Re-check: the comic may have been deleted, its cover changed or
    // removed, or a new cover picked here while we were downloading.
    const current = findEntryById(entryId);
    if (!current || current.coverVersion !== version || cloudState.latest !== turnAtStart ||
        accountDeletionInProgress) {
      return false;
    }

    await saveDownloadedCoverLocally(entryId, blob, version);
    return true;
  })().catch(function (error) {
    console.error('Cover download failed for entry ' + entryId + ':', error);
    const entry = findEntryById(entryId);
    if (entry && entry.coverVersion) {
      coverDownloadFailures.add(entryId + '|' + entry.coverVersion);
    }
    return false;
  }).finally(function () {
    coverDownloadsInFlight.delete(entryId);
  });

  coverDownloadsInFlight.set(entryId, attempt);
  return attempt;
}

// Updates, in place, every cover box currently showing these comics
// (shelf cards and the detail page) after their local cover changed.
// Done in place instead of renderList() so a background download never
// wipes out an inline edit in progress. One object URL per comic,
// stored in imageObjectUrlCache like every other cover URL; the old
// one is revoked by forgetCachedImageUrl().
function refreshShownCovers(entryIds) {
  const detailOpen = detailView.style.display === 'block';
  entryIds.forEach(function (entryId) {
    forgetCachedImageUrl(entryId);

    const elements = Array.prototype.filter.call(
      document.querySelectorAll('[data-cover-entry-id]'),
      function (element) {
        return element !== detailCoverBox && element.dataset.coverEntryId === entryId;
      }
    );
    const entry = findEntryById(entryId);
    if (detailOpen && currentDetailEntry && currentDetailEntry.id === entryId &&
        entry && entry.hasImage) {
      elements.push(detailCoverBox);
    }
    if (elements.length === 0) {
      return;
    }

    loadImageForComic(entryId).then(function (imageBlob) {
      if (!imageBlob) {
        return;
      }
      let url = imageObjectUrlCache.get(entryId);
      if (!url) {
        url = URL.createObjectURL(imageBlob);
        imageObjectUrlCache.set(entryId, url);
      }
      elements.forEach(function (element) {
        if (!document.body.contains(element)) {
          return;
        }
        if (element === detailCoverBox) {
          if (!currentDetailEntry || currentDetailEntry.id !== entryId) {
            return;
          }
          element.dataset.coverEntryId = entryId;
        } else if (element.dataset.coverEntryId !== entryId) {
          return;
        }
        setCoverElementImage(element, url);
      });
    }).catch(function (error) {
      console.error('Could not show downloaded cover:', error);
    });
  });
}

// Checks every comic with a coverVersion and downloads the covers this
// device is missing or has an older version of (at most 3 at a time).
// Runs in the background: nothing awaits it. If it's called while
// already running, it runs once more afterwards (entries may have
// changed). Re-renders only if at least one cover was actually saved.
let coverSyncRunning = false;
let coverSyncRerunRequested = false;
async function syncCoversFromCloud() {
  if (!coverSyncUserId || !navigator.onLine || accountDeletionInProgress) {
    return;
  }
  if (coverSyncRunning) {
    coverSyncRerunRequested = true;
    return;
  }
  coverSyncRunning = true;
  const generation = coverSyncGeneration;
  const changedIds = [];

  try {
    const entryIds = manhwaEntries
      .filter(function (entry) { return entry && entry.id && entry.coverVersion; })
      .map(function (entry) { return entry.id; });

    let nextIndex = 0;
    async function worker() {
      while (nextIndex < entryIds.length && generation === coverSyncGeneration) {
        const entryId = entryIds[nextIndex++];
        if (await downloadCoverIfNeeded(entryId)) {
          changedIds.push(entryId);
        }
      }
    }
    const workers = [];
    for (let i = 0; i < MAX_COVER_DOWNLOADS; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
  } catch (error) {
    console.error('Cover sync failed:', error);
  } finally {
    coverSyncRunning = false;
  }

  if (changedIds.length > 0 && generation === coverSyncGeneration) {
    refreshShownCovers(changedIds);
    refreshListCovers();
  }

  if (coverSyncRerunRequested) {
    coverSyncRerunRequested = false;
    syncCoversFromCloud();
  }
}
window.syncCoversFromCloud = syncCoversFromCloud;

// Back online: forget this session's failures and try again. Separate
// from the offline-queue 'online' listener, which is left unchanged.
window.addEventListener('online', function () {
  coverDownloadFailures.clear();
  syncCoversFromCloud();
  characterImageDownloadFailures.clear();
  syncCharacterImagesFromCloud();
});

// Same idea as imageObjectUrlCache above, just its own separate Map for
// character pictures rather than comic covers - kept separate (rather
// than sharing one Map for both) just so each cache only ever has to
// think about one kind of id.
const characterImageObjectUrlCache = new Map();

// The character-picture equivalent of applyCoverImageToElement() above -
// same reasoning throughout (check the cache first, otherwise read the
// Blob out of IndexedDB and turn it into an object URL), just pointed
// at loadImageForCharacter()/characterImageObjectUrlCache instead of the
// comic-cover versions.
function applyCharacterImageToElement(imageElement, characterId) {
  // Tags the box with its character (even if there's no local image
  // yet), so an image downloaded from the cloud later can fill it in
  // place - see refreshShownCharacterImages().
  imageElement.dataset.characterImageId = characterId;
  const cachedUrl = characterImageObjectUrlCache.get(characterId);
  if (cachedUrl) {
    setCoverElementImage(imageElement, cachedUrl);
    return;
  }

  loadImageForCharacter(characterId).then(function (imageBlob) {
    if (!imageBlob) {
      return;
    }

    const objectUrl = URL.createObjectURL(imageBlob);
    characterImageObjectUrlCache.set(characterId, objectUrl);

    if (document.body.contains(imageElement)) {
      setCoverElementImage(imageElement, objectUrl);
    }
  }).catch(function (error) {
    console.error('Could not load character image:', error);
  });
}

// The character-picture equivalent of forgetCachedImageUrl() above.
function forgetCachedCharacterImageUrl(characterId) {
  const cachedUrl = characterImageObjectUrlCache.get(characterId);
  if (cachedUrl) {
    URL.revokeObjectURL(cachedUrl);
    characterImageObjectUrlCache.delete(characterId);
  }
}

// --- Character image cloud sync ---
// The character-image equivalent of "Cover cloud sync" and "Cover cloud
// download" above, following the same design:
//   - character.imageVersion (inside entry.characters, synced with the
//     entry) means "a cloud copy exists at that version".
//   - The local IndexedDB copy is always saved first and is what the app
//     shows. Uploads/deletes run in the background, one queue per
//     character, and the last choice wins (the "latest" counter).
//   - localImageVersion (CHARACTER_IMAGE_VERSION_STORE_NAME) records
//     which cloud version this device's local image matches.
// Characters with a local image but no imageVersion (made before this
// existed) are left exactly as they are: nothing uploads automatically.

// Finds a character by id across every comic, with the comic it lives
// in. Used by background tasks, which must act on the LIVE objects (an
// entry may have been reloaded or deleted while they ran).
function findCharacterById(characterId) {
  for (let i = 0; i < manhwaEntries.length; i++) {
    const entry = manhwaEntries[i];
    const characters = (entry && entry.characters) || [];
    for (let j = 0; j < characters.length; j++) {
      if (characters[j] && characters[j].id === characterId) {
        return { entry: entry, character: characters[j] };
      }
    }
  }
  return null;
}

const characterImageCloudStates = new Map(); // characterId -> { latest, chain }

function getCharacterImageCloudState(characterId) {
  let state = characterImageCloudStates.get(characterId);
  if (!state) {
    state = { latest: 0, chain: Promise.resolve() };
    characterImageCloudStates.set(characterId, state);
  }
  return state;
}

// Same contract as queueCoverCloudTask(): returns a promise for the
// task's result (undefined if it threw).
function queueCharacterImageCloudTask(characterId, task) {
  const state = getCharacterImageCloudState(characterId);
  const result = state.chain.then(function () { return task(); }).catch(function (error) {
    console.error('Character image cloud task failed for ' + characterId + ':', error);
    return undefined;
  });
  state.chain = result;
  return result;
}

// Makes any queued or in-flight upload for this character stale, so it
// won't set imageVersion when it finishes.
function cancelPendingCharacterImageUploads(characterId) {
  getCharacterImageCloudState(characterId).latest += 1;
}

// Removes a character's cloud files: everything under
// "<userId>/characters/<characterId>/" except keepVersion (null removes
// them all), plus the legacy "<userId>/characters/<characterId>" file.
// Returns true on success, false on failure (logged). Never throws.
async function removeCloudCharacterFiles(characterId, keepVersion) {
  return (await removeCloudCharacterFilesResult(characterId, keepVersion, null)).ok;
}

async function removeCloudCharacterFilesResult(characterId, keepVersion, expectedUserId) {
  if (!isValidCloudImageId(characterId)) {
    console.error('Cloud character image: id must be a non-empty string with no slashes, got:', characterId);
    return { ok: false, error: 'invalid id', permanent: true };
  }
  return removeCloudImageFolderResult(
    function () { return buildCharacterCloudPaths(characterId); },
    keepVersion, 'images for character ' + characterId, expectedUserId);
}

// Called (not awaited) after a picked character image has been saved
// locally. Resizes the picked file, uploads it to a NEW versioned path,
// and only on success stamps character.imageVersion, touches + syncs the
// parent comic and records localImageVersion. On failure it only logs:
// imageVersion is left unchanged and the user is never blocked.
// If the upload can't be attempted (offline / not signed in) or fails,
// an image task is queued so retryPendingImageTasks() finishes it later.
function uploadCharacterImageInBackground(characterId, pickedFile) {
  const state = getCharacterImageCloudState(characterId);
  state.latest += 1;
  const myTurn = state.latest;
  const requestedAt = Date.now();
  const ownerUserId = manhwaEntriesOwnerId;
  const found = findCharacterById(characterId);
  const entryId = found ? found.entry.id : null;
  function isCurrent() {
    return myTurn === state.latest;
  }

  queueCharacterImageCloudTask(characterId, async function () {
    if (!isCurrent() || accountDeletionInProgress) {
      return; // a newer pick / remove / delete is queued behind this one
    }

    const userId = await getImageSessionUserId();
    if (!userId || !navigator.onLine || (ownerUserId && userId !== ownerUserId)) {
      console.warn('Character image upload for ' + characterId + ' postponed (offline or not signed in); queued.');
      enqueueImageTask('character', characterId, entryId, ownerUserId || userId, requestedAt, null);
      return;
    }

    const result = await runCharacterImageUpload(characterId, pickedFile, isCurrent, userId);
    handleImmediateUploadResult('character', characterId, entryId, userId, requestedAt, result);
  });
}

// The character image upload flow, shared by
// uploadCharacterImageInBackground() and reconcileImage(). Same contract
// as runCoverUpload(). Must run on this character's chain.
async function runCharacterImageUpload(characterId, sourceBlob, isCurrent, expectedUserId) {
  let resized;
  try {
    resized = await resizeImageForUpload(sourceBlob);
  } catch (error) {
    console.error('Could not prepare character image for upload (' + characterId + '):', error);
    return { status: 'failed', error: describeStorageError(error), permanent: true, stage: 'resize' };
  }
  if (!isCurrent()) {
    return { status: 'stale' };
  }

  // Version picked BEFORE uploading; imageVersion isn't touched until
  // the upload succeeds. Bumped past the current one in case the
  // clock is behind it.
  const before = findCharacterById(characterId);
  if (!before) {
    return { status: 'gone' };
  }
  const currentVersion = before.character.imageVersion;
  let newVersion = Date.now();
  if (isValidCoverVersion(currentVersion) && newVersion <= currentVersion) {
    newVersion = currentVersion + 1;
  }

  const uploaded = await uploadImageToCloudResult('characters', characterId, resized, newVersion, expectedUserId);
  if (!uploaded.ok) {
    console.error('Character image upload failed for ' + characterId + '; imageVersion left unchanged.');
    return { status: 'failed', error: uploaded.error, permanent: uploaded.permanent, stage: 'upload' };
  }

  // Something newer was requested meanwhile: its own task decides
  // imageVersion and cleans up the file we just uploaded.
  if (!isCurrent()) {
    return { status: 'stale' };
  }
  // The character (or its whole comic) is gone - don't resync a
  // deleted entry. Its delete task, queued after us, cleans the cloud.
  const live = findCharacterById(characterId);
  if (!live) {
    return { status: 'gone' };
  }
  const entry = live.entry;

  live.character.imageVersion = newVersion;
  // The local image IS this version, so the download sync must never
  // fetch it back.
  setLocalCharacterImageVersion(characterId, newVersion).catch(function (error) {
    console.error('Could not record local image version for character ' + characterId + ':', error);
  });
  touchEntry(entry);
  saveToStorage();

  return {
    status: 'uploaded',
    version: newVersion,
    cleanup: syncEntryThenRemoveOlderCharacterImages(characterId, newVersion, isCurrent, expectedUserId)
  };
}

// Character equivalent of syncEntryThenRemoveOlderCovers(): older cloud
// versions are removed only after the parent entry (pointing at the new
// version) has synced.
function syncEntryThenRemoveOlderCharacterImages(characterId, keepVersion, isCurrent, expectedUserId) {
  const live = findCharacterById(characterId);
  if (!live) {
    return Promise.resolve({ ok: true });
  }
  const entry = live.entry;
  return syncEntryToSupabase(entry).then(function (synced) {
    if (!synced) {
      console.warn('Entry ' + entry.id + ' not synced yet; older cloud images for character ' + characterId + ' kept for now.');
      return { ok: false, error: 'entry not synced yet', permanent: false };
    }
    return queueCharacterImageCloudTask(characterId, async function () {
      if (!isCurrent()) {
        return { ok: true };
      }
      const cleaned = await removeCloudCharacterFilesResult(characterId, keepVersion, expectedUserId);
      if (!cleaned.ok) {
        console.error('Could not clean up older cloud images for character ' + characterId + '.');
      }
      return cleaned;
    }).then(function (cleaned) {
      return cleaned || { ok: false, error: 'cleanup task threw', permanent: false };
    });
  });
}

// Called (not awaited) when a character's image is removed, the
// character is deleted, or its comic is deleted. Cancels any pending
// upload, then (after any in-flight one finishes) removes everything
// under the character's cloud folder plus the legacy path. If that
// can't be attempted or fails, an image task is queued. entryId (the
// character's comic) is only recorded on the task, for reference.
function deleteCharacterImageFromCloudInBackground(characterId, entryId) {
  cancelPendingCharacterImageUploads(characterId);
  const requestedAt = Date.now();
  const ownerUserId = manhwaEntriesOwnerId;
  queueCharacterImageCloudTask(characterId, async function () {
    if (accountDeletionInProgress) {
      return;
    }
    const userId = await getImageSessionUserId();
    if (!userId || !navigator.onLine || (ownerUserId && userId !== ownerUserId)) {
      console.warn('Cloud delete for character ' + characterId + ' postponed (offline or not signed in); queued.');
      enqueueImageTask('character', characterId, entryId || null, ownerUserId || userId, requestedAt, null);
      return;
    }
    const deleted = await removeCloudCharacterFilesResult(characterId, null, userId);
    if (!deleted.ok) {
      console.error('Could not delete cloud images for character ' + characterId + '.');
    }
    handleImmediateDeleteResult('character', characterId, entryId || null, userId, requestedAt, deleted);
  });
}

// Downloads one character's image for the given version, falling back
// once to the legacy single-file path. Resolves { blob } on success,
// { blob: null, missing: true } if neither exists, or
// { blob: null, missing: false } on any other failure (logged).
async function downloadCharacterImageFromCloud(characterId, version) {
  try {
    const versionedPath = await buildCloudImagePath('characters', characterId, version);
    const paths = await buildCharacterCloudPaths(characterId);
    if (!versionedPath || !paths) {
      return { blob: null, missing: false };
    }

    const candidates = [versionedPath, paths.legacy];
    for (let i = 0; i < candidates.length; i++) {
      const { data, error } = await supabaseClient.storage
        .from('images')
        .download(candidates[i]);
      if (!error && data instanceof Blob) {
        return { blob: data, missing: false };
      }
      if (error && !isStorageNotFoundError(error)) {
        console.error('Character image download failed for', candidates[i], error);
        return { blob: null, missing: false };
      }
    }
    return { blob: null, missing: true };
  } catch (error) {
    console.error('Character image download failed for ' + characterId + ':', error);
    return { blob: null, missing: false };
  }
}

const MAX_CHARACTER_IMAGE_DOWNLOADS = 3;
// "characterId|imageVersion" keys that were missing or failed this
// session - not retried until the next page load, 'online' event, or
// logout/user switch (tracked via coverSyncGeneration, which
// setCoverSyncUser() bumps).
const characterImageDownloadFailures = new Set();
let characterImageFailuresGeneration = 0;
const characterImageDownloadsInFlight = new Map(); // characterId -> Promise<boolean>

function resetCharacterImageFailuresIfUserChanged() {
  if (characterImageFailuresGeneration !== coverSyncGeneration) {
    characterImageFailuresGeneration = coverSyncGeneration;
    characterImageDownloadFailures.clear();
  }
}

// Downloads and saves one character's cloud image if this device needs
// it. Resolves true only if a new image was saved locally. Never
// rejects, never uploads, never changes character.imageVersion.
function downloadCharacterImageIfNeeded(characterId) {
  const existing = characterImageDownloadsInFlight.get(characterId);
  if (existing) {
    return existing;
  }

  const attempt = (async function () {
    const found = findCharacterById(characterId);
    if (!found || !isValidCoverVersion(found.character.imageVersion) ||
        !coverSyncUserId || !navigator.onLine || accountDeletionInProgress) {
      return false;
    }
    const version = found.character.imageVersion;
    const failureKey = characterId + '|' + version;
    if (characterImageDownloadFailures.has(failureKey)) {
      return false;
    }

    // Captured BEFORE reading local state: a new pick, remove or delete
    // bumps this, and whatever we download is then stale.
    const cloudState = getCharacterImageCloudState(characterId);
    const turnAtStart = cloudState.latest;
    const generation = coverSyncGeneration;

    const status = await getLocalCharacterImageStatus(characterId);
    if (status.hasLocal && status.version === version) {
      return false; // already up to date
    }

    const result = await downloadCharacterImageFromCloud(characterId, version);
    if (generation !== coverSyncGeneration) {
      return false; // logged out / switched user meanwhile
    }
    if (!(result.blob instanceof Blob)) {
      // Missing or failed: keep the placeholder, no error shown, and
      // don't ask again this session.
      characterImageDownloadFailures.add(failureKey);
      return false;
    }

    // Re-check: the character may have been deleted, its image changed
    // or removed, or a new one picked here while we were downloading.
    const current = findCharacterById(characterId);
    if (!current || current.character.imageVersion !== version ||
        cloudState.latest !== turnAtStart) {
      return false;
    }

    await saveDownloadedCharacterImageLocally(characterId, result.blob, version);
    return true;
  })().catch(function (error) {
    console.error('Character image download failed for ' + characterId + ':', error);
    const found = findCharacterById(characterId);
    if (found && found.character.imageVersion) {
      characterImageDownloadFailures.add(characterId + '|' + found.character.imageVersion);
    }
    return false;
  }).finally(function () {
    characterImageDownloadsInFlight.delete(characterId);
  });

  characterImageDownloadsInFlight.set(characterId, attempt);
  return attempt;
}

// Updates, in place, every character picture currently on the page for
// these characters (a comic's Favorite Characters section and the
// Characters tab) - no re-render, so nothing flashes and the scroll
// position is untouched. The Add/Edit form preview is only updated when
// it's still showing that character's saved image - never over a
// picture the user just picked or removed there.
// The new object URL is applied BEFORE the old one is revoked, so a
// box never briefly points at a dead URL.
function refreshShownCharacterImages(characterIds) {
  characterIds.forEach(function (characterId) {
    loadImageForCharacter(characterId).then(function (imageBlob) {
      if (!imageBlob) {
        return;
      }
      const oldUrl = characterImageObjectUrlCache.get(characterId);
      const newUrl = URL.createObjectURL(imageBlob);
      characterImageObjectUrlCache.set(characterId, newUrl);

      document.querySelectorAll('[data-character-image-id]').forEach(function (element) {
        if (element.dataset.characterImageId !== characterId) {
          return;
        }
        if (element === characterFormPreviewBox &&
            (editingCharacterId !== characterId || pickedCharacterImageBlob || characterImageWasRemoved)) {
          return;
        }
        setCoverElementImage(element, newUrl);
      });

      if (oldUrl && oldUrl !== newUrl) {
        URL.revokeObjectURL(oldUrl);
      }
    }).catch(function (error) {
      console.error('Could not show downloaded character image:', error);
    });
  });
}

// Checks every character with an imageVersion and downloads the images
// this device is missing or has a different version of, at most 3 at a
// time. Background only: nothing awaits it. If called while running, it
// runs once more afterwards. Refreshes the page only for images that
// were actually saved.
let characterImageSyncRunning = false;
let characterImageSyncRerunRequested = false;
async function syncCharacterImagesFromCloud() {
  if (!coverSyncUserId || !navigator.onLine || accountDeletionInProgress) {
    return;
  }
  if (characterImageSyncRunning) {
    characterImageSyncRerunRequested = true;
    return;
  }
  characterImageSyncRunning = true;
  resetCharacterImageFailuresIfUserChanged();
  const generation = coverSyncGeneration;
  const changedIds = [];

  try {
    const characterIds = [];
    manhwaEntries.forEach(function (entry) {
      ((entry && entry.characters) || []).forEach(function (character) {
        if (character && character.id && isValidCoverVersion(character.imageVersion)) {
          characterIds.push(character.id);
        }
      });
    });

    let nextIndex = 0;
    async function worker() {
      while (nextIndex < characterIds.length && generation === coverSyncGeneration) {
        const characterId = characterIds[nextIndex++];
        if (await downloadCharacterImageIfNeeded(characterId)) {
          changedIds.push(characterId);
        }
      }
    }
    const workers = [];
    for (let i = 0; i < MAX_CHARACTER_IMAGE_DOWNLOADS; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
  } catch (error) {
    console.error('Character image sync failed:', error);
  } finally {
    characterImageSyncRunning = false;
  }

  if (changedIds.length > 0 && generation === coverSyncGeneration) {
    refreshShownCharacterImages(changedIds);
  }

  if (characterImageSyncRerunRequested) {
    characterImageSyncRerunRequested = false;
    syncCharacterImagesFromCloud();
  }
}
window.syncCharacterImagesFromCloud = syncCharacterImagesFromCloud;

// --- Image retry queue: enqueue, reconcile, retry runner ---
// Cover and character uploads/cloud deletes that failed or couldn't be
// attempted are recorded as image tasks in the offline queue (see
// "Image retry queue" near getPendingWrites()). retryPendingImageTasks()
// runs them via reconcileImage(), which makes the cloud match whatever
// the LIVE local state is at that moment - so a record only says "this
// image needs attention", never what to upload.
//
// requestedAt is the Date.now() of the user action that queued it. Cloud
// versions are also Date.now() stamps taken at upload time, so a
// request newer than the entry's current version means the local copy
// is newer than the cloud one (localCoverVersion can't tell us that: a
// pick deliberately records the OLD cloud version there, see the
// coverImageInput listener). The catch-up scan queues with requestedAt
// 0, meaning "upload only if there's no cloud version at all".

const IMAGE_RETRY_DELAYS_MS = [30 * 1000, 2 * 60 * 1000, 10 * 60 * 1000, 60 * 60 * 1000];
const IMAGE_RETRY_DAILY_MS = 24 * 60 * 60 * 1000;
const IMAGE_TASK_MAX_ATTEMPTS = 8;
const MAX_CONCURRENT_IMAGE_TASKS = 2;
const IMAGE_CATCH_UP_LIMIT = 5;

// Record keys with a reconcile running right now, so the same image is
// never reconciled twice at once.
const imageTasksInFlight = new Set();
let imageNotSyncedMessageShown = false;
let imageCatchUpScanDone = false;
let imageRetryTimer = null;

// Delay after the Nth failed attempt: 30 s, 2 min, 10 min, 1 h, then daily.
function getImageRetryDelay(attempts) {
  return IMAGE_RETRY_DELAYS_MS[attempts - 1] || IMAGE_RETRY_DAILY_MS;
}

// The signed-in user's id, or null. Reads the saved login locally (no
// network), and doesn't log when signed out.
async function getImageSessionUserId() {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    return session ? session.user.id : null;
  } catch (error) {
    return null;
  }
}

// One non-blocking banner per page session.
function notifyImageNotSynced() {
  if (imageNotSyncedMessageShown) {
    return;
  }
  imageNotSyncedMessageShown = true;
  showSyncBanner('imageNotSynced');
}

// Saves (or overwrites) the one task record for this image. An older
// request never overwrites a newer one, and a record belonging to a
// different user is never touched. failure is null when the attempt
// couldn't be made at all (due right away, e.g. on the next 'online'),
// or { error } after a failed attempt (counts as attempt 1, 30 s wait).
function enqueueImageTask(kind, id, entryId, userId, requestedAt, failure) {
  if (accountDeletionInProgress) {
    return Promise.resolve();
  }
  if (!userId || !isValidCloudImageId(id)) {
    console.error('Image task not queued for ' + kind + ' ' + id + ': no user or bad id.');
    return Promise.resolve();
  }
  const key = getImageQueueKey(kind, id);
  const now = Date.now();
  const attempts = failure ? 1 : 0;
  return updateImageTaskRecord(key, function (existing) {
    if (existing && existing.userId !== userId) {
      console.warn('Image task ' + key + ' belongs to another account; left alone.');
      return undefined;
    }
    if (existing && (existing.requestedAt || 0) > requestedAt) {
      return undefined; // a newer request is already queued
    }
    return {
      entry_id: key,
      kind: kind,
      id: id,
      entryId: entryId || null,
      userId: userId,
      requestedAt: requestedAt,
      attempts: attempts,
      nextAttemptAt: attempts ? now + getImageRetryDelay(attempts) : now,
      lastError: failure ? String(failure.error || 'failed') : null
    };
  }).then(function () {
    updatePendingIndicator();
    scheduleImageRetryTimer();
  }).catch(function (error) {
    console.error('Could not queue image task ' + key + ':', error);
  });
}

// Drops this image's record if it isn't newer than requestedAt (used
// after an immediate success: an older failed attempt is now obsolete).
function clearImageTaskIfNotNewer(kind, id, userId, requestedAt) {
  const key = getImageQueueKey(kind, id);
  return updateImageTaskRecord(key, function (existing) {
    if (!existing || existing.userId !== userId) {
      return undefined;
    }
    return (existing.requestedAt || 0) <= requestedAt ? null : undefined;
  }).then(updatePendingIndicator).catch(function (error) {
    console.error('Could not clear image task ' + key + ':', error);
  });
}

// What the immediate (Choose Image) flows do with runCoverUpload() /
// runCharacterImageUpload()'s result.
function handleImmediateUploadResult(kind, id, entryId, userId, requestedAt, result) {
  if (result.status === 'uploaded') {
    clearImageTaskIfNotNewer(kind, id, userId, requestedAt);
    result.cleanup.then(function (cleaned) {
      if (cleaned.ok) {
        return;
      }
      if (cleaned.permanent) {
        // Only stale older versions are left behind; nothing for the
        // user to act on, so log instead of showing the message.
        console.error('Old cloud versions for ' + kind + ' ' + id + ' could not be removed:', cleaned.error);
        return;
      }
      // Entry didn't sync or cleanup failed: reconcile cleans up later.
      enqueueImageTask(kind, id, entryId, userId, requestedAt, { error: cleaned.error });
    });
    return;
  }
  if (result.status === 'stale' || result.status === 'gone') {
    return; // the newer action / the delete owns this image now
  }
  // Failed. A cloud rejection that can never succeed is dropped with
  // the message. A resize failure of the picked file is queued: the
  // retry resizes the saved local copy instead.
  if (result.permanent && result.stage !== 'resize') {
    console.error('Image ' + kind + ' ' + id + ' rejected by the cloud; not retrying:', result.error);
    clearImageTaskIfNotNewer(kind, id, userId, requestedAt);
    notifyImageNotSynced();
    return;
  }
  enqueueImageTask(kind, id, entryId, userId, requestedAt, { error: result.error });
}

// Same for the immediate cloud deletes.
function handleImmediateDeleteResult(kind, id, entryId, userId, requestedAt, result) {
  if (result.ok) {
    clearImageTaskIfNotNewer(kind, id, userId, requestedAt);
    return;
  }
  if (result.permanent) {
    console.error('Cloud delete for ' + kind + ' ' + id + ' rejected; not retrying:', result.error);
    clearImageTaskIfNotNewer(kind, id, userId, requestedAt);
    notifyImageNotSynced();
    return;
  }
  enqueueImageTask(kind, id, entryId, userId, requestedAt, { error: result.error });
}

// Turns a { ok:false, error, permanent } / failed-upload result into a
// reconcile outcome.
function toImageFailureOutcome(result) {
  return result.permanent
    ? { permanent: true, error: result.error }
    : { retry: true, error: result.error };
}

// Makes the cloud match the live local state for ONE image task.
// Resolves an outcome:
//   { done: true }              record can be dropped
//   { stale: true }             a newer local action took over; leave it
//   { retry: true, error }      try again later (backoff)
//   { permanent: true, error }  drop it, show the message
// Runs on the image's own cloud chain, so it never overlaps with a pick,
// remove, delete or another cleanup for the same image.
async function reconcileImage(record, userId) {
  const isCover = record.kind === 'cover';
  const id = record.id;
  const state = isCover ? getCoverCloudState(id) : getCharacterImageCloudState(id);
  const queueTask = isCover ? queueCoverCloudTask : queueCharacterImageCloudTask;
  const generation = coverSyncGeneration;

  const step = await queueTask(id, async function () {
    const turnAtStart = state.latest;
    function isCurrent() {
      return state.latest === turnAtStart && generation === coverSyncGeneration;
    }
    function removeAll() {
      return isCover
        ? removeCloudCoverFilesResult(id, null, userId)
        : removeCloudCharacterFilesResult(id, null, userId);
    }

    // Re-read the live entry / character by id.
    let liveEntry;
    let liveImageOwner; // the object holding hasImage + the version field
    if (isCover) {
      liveEntry = findEntryById(id);
      liveImageOwner = liveEntry;
    } else {
      const found = findCharacterById(id);
      liveEntry = found ? found.entry : null;
      liveImageOwner = found ? found.character : null;
    }
    const versionField = isCover ? 'coverVersion' : 'imageVersion';

    // Deleted: remove every cloud file for it (and the legacy path).
    if (!liveImageOwner) {
      const removed = await removeAll();
      return removed.ok ? { done: true } : toImageFailureOutcome(removed);
    }

    // Removed locally: delete the cloud folder, then clear the version
    // field only if it's still set (and nothing newer happened).
    if (!liveImageOwner.hasImage) {
      const removed = await removeAll();
      if (!removed.ok) {
        return toImageFailureOutcome(removed);
      }
      if (!isCurrent()) {
        return { stale: true };
      }
      const again = isCover ? findEntryById(id) : findCharacterById(id);
      const againOwner = again ? (isCover ? again : again.character) : null;
      const againEntry = again ? (isCover ? again : again.entry) : null;
      if (againOwner && !againOwner.hasImage && againOwner[versionField] !== undefined) {
        delete againOwner[versionField];
        touchEntry(againEntry);
        saveToStorage();
        syncEntryToSupabase(againEntry);
      }
      return { done: true };
    }

    const status = isCover ? await getLocalCoverStatus(id) : await getLocalCharacterImageStatus(id);
    if (!status.hasLocal) {
      console.warn('Image task ' + record.entry_id + ': hasImage is true but there is no local image on this device; dropping the task.');
      return { done: true };
    }

    const cloudVersion = isValidCoverVersion(liveImageOwner[versionField]) ? liveImageOwner[versionField] : null;
    const localIsNewer = cloudVersion === null || (record.requestedAt || 0) > cloudVersion;

    if (localIsNewer) {
      // Read the blob from the local copy NOW, then the same upload flow
      // Choose Image uses.
      const blob = isCover ? await loadImageForComic(id) : await loadImageForCharacter(id);
      if (!(blob instanceof Blob)) {
        console.warn('Image task ' + record.entry_id + ': local image could not be read; dropping the task.');
        return { done: true };
      }
      if (!isCurrent()) {
        return { stale: true };
      }
      const result = isCover
        ? await runCoverUpload(id, blob, isCurrent, userId)
        : await runCharacterImageUpload(id, blob, isCurrent, userId);
      if (result.status === 'uploaded') {
        return { cleanup: result.cleanup };
      }
      if (result.status === 'stale') {
        return { stale: true };
      }
      if (result.status === 'gone') {
        // Deleted mid-upload: the next run removes whatever was uploaded.
        return { retry: true, error: 'deleted during upload' };
      }
      return toImageFailureOutcome(result);
    }

    // The entry points at a cloud version this device has locally: only
    // remove stale older versions (after the entry has synced).
    if (status.version === cloudVersion) {
      return {
        cleanup: isCover
          ? syncEntryThenRemoveOlderCovers(id, cloudVersion, isCurrent, userId)
          : syncEntryThenRemoveOlderCharacterImages(id, cloudVersion, isCurrent, userId)
      };
    }

    // The cloud holds a newer image from another device; the download
    // sync brings it here. Nothing for this task to do.
    return { done: true };
  });

  if (!step) {
    return { retry: true, error: 'reconcile task threw' };
  }
  // Awaited here, OUTSIDE the chain task: the cleanup queues its own
  // task on the same chain.
  if (step.cleanup) {
    const cleaned = await step.cleanup;
    return cleaned.ok ? { done: true } : toImageFailureOutcome(cleaned);
  }
  return step;
}

// Runs one record and updates or drops it. Only ever changes the record
// if it's still the same request (same requestedAt) for the same user -
// a newer enqueue made meanwhile is left for the next run.
async function processImageTask(record, userId) {
  const key = record.entry_id;
  if (imageTasksInFlight.has(key)) {
    return;
  }
  imageTasksInFlight.add(key);
  try {
    let outcome;
    try {
      outcome = await reconcileImage(record, userId);
    } catch (error) {
      console.error('Image task ' + key + ' failed:', error);
      outcome = { retry: true, error: describeStorageError(error) };
    }
    if (outcome.stale) {
      return;
    }

    function isSameRequest(existing) {
      return existing && existing.userId === userId &&
        (existing.requestedAt || 0) === (record.requestedAt || 0);
    }

    if (outcome.done) {
      await updateImageTaskRecord(key, function (existing) {
        return isSameRequest(existing) ? null : undefined;
      });
      return;
    }

    const attempts = (record.attempts || 0) + 1;
    if (outcome.permanent || attempts >= IMAGE_TASK_MAX_ATTEMPTS) {
      console.error('Image task ' + key + ' dropped after ' + attempts + ' attempt(s): ' + outcome.error);
      await updateImageTaskRecord(key, function (existing) {
        return isSameRequest(existing) ? null : undefined;
      });
      notifyImageNotSynced();
      return;
    }

    console.warn('Image task ' + key + ' will retry (attempt ' + attempts + '): ' + outcome.error);
    await updateImageTaskRecord(key, function (existing) {
      if (!isSameRequest(existing)) {
        return undefined;
      }
      return Object.assign({}, existing, {
        attempts: attempts,
        nextAttemptAt: Date.now() + getImageRetryDelay(attempts),
        lastError: String(outcome.error || 'failed')
      });
    });
  } finally {
    imageTasksInFlight.delete(key);
  }
}

// Retries due image tasks for the signed-in user, at most 2 at a time.
// Skips when offline, signed out, or before this user's library has
// loaded (reconcile reads live entries, and "entry not found" would
// otherwise look like a delete). Called right after retryPendingWrites()
// finishes. If called while running, it runs once more afterwards; that
// can't loop quickly because failed records are pushed out by backoff.
let imageRetryRunPromise = null;
let imageRetryRerunRequested = false;
function retryPendingImageTasks() {
  if (accountDeletionInProgress) {
    return imageRetryRunPromise || Promise.resolve();
  }
  if (imageRetryRunPromise) {
    imageRetryRerunRequested = true;
    return imageRetryRunPromise;
  }
  imageRetryRunPromise = (async function () {
    try {
      const userId = await getImageSessionUserId();
      if (!userId || !navigator.onLine || libraryLoadState !== 'loaded' ||
          manhwaEntriesOwnerId !== userId) {
        return;
      }
      const now = Date.now();
      const due = (await getPendingImageTasks()).filter(function (record) {
        return record.userId === userId && (record.nextAttemptAt || 0) <= now;
      });

      let nextIndex = 0;
      async function worker() {
        while (nextIndex < due.length) {
          const record = due[nextIndex++];
          // Stop if the user changed or we went offline meanwhile.
          if (accountDeletionInProgress || !navigator.onLine ||
              (await getImageSessionUserId()) !== userId) {
            return;
          }
          await processImageTask(record, userId);
        }
      }
      const workers = [];
      for (let i = 0; i < MAX_CONCURRENT_IMAGE_TASKS; i++) {
        workers.push(worker());
      }
      await Promise.all(workers);

      // Once per page session, after the runner has finished.
      if (!imageCatchUpScanDone && navigator.onLine && !accountDeletionInProgress &&
          (await getImageSessionUserId()) === userId) {
        imageCatchUpScanDone = true;
        if ((await runImageCatchUpScan(userId)) > 0) {
          imageRetryRerunRequested = true;
        }
      }
    } catch (error) {
      console.error('Could not retry pending image tasks:', error);
    } finally {
      imageRetryRunPromise = null;
      updatePendingIndicator();
      scheduleImageRetryTimer();
      if (imageRetryRerunRequested) {
        imageRetryRerunRequested = false;
        retryPendingImageTasks();
      }
    }
  })();
  return imageRetryRunPromise;
}
window.retryPendingImageTasks = retryPendingImageTasks;

// One timer for the earliest FUTURE nextAttemptAt of this user's tasks,
// so backoff retries happen even with no online/foreground event. Tasks
// already due (e.g. queued while offline) wait for the next event
// instead, so this never fires in a tight loop.
async function scheduleImageRetryTimer() {
  clearTimeout(imageRetryTimer);
  imageRetryTimer = null;
  if (accountDeletionInProgress) {
    return;
  }
  try {
    const userId = await getImageSessionUserId();
    if (!userId || accountDeletionInProgress) {
      return;
    }
    const now = Date.now();
    let earliest = Infinity;
    (await getPendingImageTasks()).forEach(function (record) {
      if (record.userId === userId && (record.nextAttemptAt || 0) > now) {
        earliest = Math.min(earliest, record.nextAttemptAt);
      }
    });
    if (earliest === Infinity) {
      return;
    }
    clearTimeout(imageRetryTimer);
    imageRetryTimer = setTimeout(function () {
      imageRetryTimer = null;
      retryPendingImageTasks();
    }, Math.min(earliest - now + 1000, IMAGE_RETRY_DAILY_MS));
  } catch (error) {
    console.error('Could not schedule image retry:', error);
  }
}

// Queues up to 5 images (per page session) that have hasImage true and
// a local copy but no cloud version - covers/character images whose
// upload failed before this retry queue existed. Skips images that
// already have a task. Returns how many it queued.
async function runImageCatchUpScan(userId) {
  let queued = 0;
  if (accountDeletionInProgress) {
    return queued;
  }
  try {
    const existingKeys = new Set((await getPendingImageTasks()).map(function (record) {
      return record.entry_id;
    }));
    const candidates = [];
    manhwaEntries.forEach(function (entry) {
      if (entry && entry.id && entry.hasImage && !isValidCoverVersion(entry.coverVersion) &&
          !existingKeys.has(getImageQueueKey('cover', entry.id))) {
        candidates.push({ kind: 'cover', id: entry.id, entryId: entry.id });
      }
      ((entry && entry.characters) || []).forEach(function (character) {
        if (character && character.id && character.hasImage &&
            !isValidCoverVersion(character.imageVersion) &&
            !existingKeys.has(getImageQueueKey('character', character.id))) {
          candidates.push({ kind: 'character', id: character.id, entryId: entry.id });
        }
      });
    });

    for (let i = 0; i < candidates.length && queued < IMAGE_CATCH_UP_LIMIT; i++) {
      const candidate = candidates[i];
      if (manhwaEntriesOwnerId !== userId) {
        break;
      }
      const status = candidate.kind === 'cover'
        ? await getLocalCoverStatus(candidate.id)
        : await getLocalCharacterImageStatus(candidate.id);
      if (!status.hasLocal) {
        continue;
      }
      // requestedAt 0: "upload only if there's still no cloud version".
      await enqueueImageTask(candidate.kind, candidate.id, candidate.entryId, userId, 0, null);
      queued++;
    }
  } catch (error) {
    console.error('Image catch-up scan failed:', error);
  }
  return queued;
}

// Builds the small "pencil" (edit) + "trash" (delete) icon button row.
// Shared by the normal card display, the private-mode list row, and
// the private-mode Quick Note row below.
//
// "onEditClick" is optional. Leave it out and Edit does what it
// always did: switch this entry into the big inline edit-inputs form
// (the "isEditing" branch inside renderList()). Pass a function
// instead and Edit calls that function instead - this is what lets
// buildPrivateNoteRow() below reuse this same edit/delete pair for
// Quick Notes, but have Edit open the Quick Note popup instead (a
// note has no chapter/status/type fields for that inline form to
// edit in the first place).
function buildEntryActions(entry, onEditClick) {
  const actionsRow = document.createElement('div');
  actionsRow.className = 'entry-actions';

  const editButton = document.createElement('button');
  editButton.className = 'icon-button edit-button';
  editButton.innerHTML = ICON_PENCIL;
  editButton.title = 'Edit';
  editButton.setAttribute('aria-label', 'Edit');
  editButton.addEventListener('click', function () {
    if (onEditClick) {
      onEditClick();
      return;
    }

    entryBeingEdited = entry;

    // Redraw so this card now renders in the "isEditing" branch above.
    renderList();
  });
  actionsRow.appendChild(editButton);

  const deleteButton = document.createElement('button');
  deleteButton.className = 'icon-button delete-button';
  deleteButton.innerHTML = ICON_TRASH;
  deleteButton.title = 'Delete';
  deleteButton.setAttribute('aria-label', 'Delete');
  deleteButton.addEventListener('click', function () {
    // Every entry asks first ("Delete this entry?", or "Delete this
    // note?" for Quick Notes) - see the "Delete entry confirmation"
    // section below. Only its Delete button calls deleteEntryNow().
    if (entry.type === 'Note') {
      openDeleteNoteConfirm(entry, deleteButton, function (live) {
        deleteEntryNow(live);
      });
      return;
    }
    openDeleteEntryConfirm(entry, deleteButton);
  });
  actionsRow.appendChild(deleteButton);

  return actionsRow;
}

// The trash button's delete, unchanged - just moved out of the click
// handler so the confirmation popup can call it.
function deleteEntryNow(entry) {
  {
    // "entry" here is the exact same object that lives inside
    // manhwaEntries (filter() doesn't copy objects, it just picks
    // which ones to include). So indexOf() finds its real position
    // in the full array - not just the filtered list we're showing -
    // which is what makes this delete work no matter which tab is active.
    const indexToRemove = manhwaEntries.indexOf(entry);
    manhwaEntries.splice(indexToRemove, 1);

    // Also clean up this comic's cover image, if it had one - it's
    // stored separately in IndexedDB (see the "Cover images" section
    // above), so removing the comic from manhwaEntries doesn't
    // automatically remove its image too. Safe to call even when
    // entry.hasImage is false; deleting a key that was never saved is
    // just a no-op.
    deleteImageForComic(entry.id).catch(function (error) {
      console.error('Could not delete cover image:', error);
    });
    forgetCachedImageUrl(entry.id);

    // Save the shorter list to localStorage so the deleted entry
    // doesn't come back after a page refresh.
    saveToStorage();
    deleteEntryFromSupabase(entry.id);
    removeEntryFromAllLists(entry.id);

    // Always stop any in-flight cover upload from setting coverVersion
    // and re-syncing (which would recreate the deleted row). Then, if
    // the comic had a cover, delete the cloud copy in the background.
    cancelPendingCoverUploads(entry.id);
    if (entry.hasImage || entry.coverVersion) {
      deleteCoverFromCloudInBackground(entry.id);
    }

    // Same for every character in this comic: their local images (which
    // used to be left behind) and their cloud files.
    (entry.characters || []).forEach(function (character) {
      if (!character || !character.id) {
        return;
      }
      cancelPendingCharacterImageUploads(character.id);
      deleteImageForCharacter(character.id).catch(function (error) {
        console.error('Could not delete character image:', error);
      });
      forgetCachedCharacterImageUrl(character.id);
      if (character.hasImage || character.imageVersion) {
        deleteCharacterImageFromCloudInBackground(character.id, entry.id);
      }
    });

    // Redraw the shelf so the deleted card disappears immediately
    renderList();
  }
}

// --- Delete entry confirmation ---
// One shared "Delete ...?" popup (comics, Videos and Quick Notes).
// Same look as the "Log out?" popup. Cancel, the backdrop and Escape
// all close it without deleting; only Delete runs the pending action.
const deleteEntryConfirmOverlay = document.getElementById('deleteEntryConfirmOverlay');
const deleteEntryConfirmHeading = document.getElementById('deleteEntryConfirmHeading');
const deleteEntryConfirmMessage = document.getElementById('deleteEntryConfirmMessage');
const deleteEntryCancelButton = document.getElementById('deleteEntryCancelButton');
const deleteEntryConfirmButton = document.getElementById('deleteEntryConfirmButton');
const DELETE_ENTRY_TITLE_MAX = 60;
// Ignore Delete for a moment after the popup opens, so a double tap
// on the trash button can't land on Delete by accident.
const DELETE_ENTRY_ARM_DELAY_MS = 500;
let deleteEntryPendingAction = null;
let deleteEntryReturnFocus = null;
let deleteEntryOpenedAt = 0;

// Shortens text to DELETE_ENTRY_TITLE_MAX characters with an ellipsis.
function truncateForDeleteConfirm(text) {
  return text.length > DELETE_ENTRY_TITLE_MAX
    ? text.slice(0, DELETE_ENTRY_TITLE_MAX - 1).trimEnd() + '\u2026'
    : text;
}

// heading/message/fullText are plain text (set with textContent, never
// innerHTML, since they can hold user-typed titles and note text).
// onConfirm runs only when Delete is pressed.
function openDeleteConfirm(heading, message, fullText, returnFocusTo, onConfirm) {
  deleteEntryConfirmHeading.textContent = heading;
  deleteEntryConfirmMessage.textContent = message;
  deleteEntryConfirmMessage.title = fullText;

  deleteEntryPendingAction = onConfirm;
  deleteEntryReturnFocus = returnFocusTo || null;
  deleteEntryOpenedAt = Date.now();
  deleteEntryConfirmOverlay.style.display = 'flex';
  deleteEntryCancelButton.focus();
}

function openDeleteEntryConfirm(entry, returnFocusTo) {
  const rawTitle = (entry.title || '').trim();
  const message = rawTitle
    ? 'Delete \u201c' + truncateForDeleteConfirm(rawTitle) + '\u201d?'
    : 'Delete this entry?';
  openDeleteConfirm('Delete this entry?', message, rawTitle, returnFocusTo, function () {
    // A sync while the popup was open may have swapped in a fresh copy
    // of this entry, or removed it. Delete the live one, or nothing.
    const live = manhwaEntries.indexOf(entry) !== -1 ? entry : findEntryById(entry.id);
    if (live) {
      deleteEntryNow(live);
    }
  });
}

// Quick Notes: previews the note's text (links are plain URLs inside
// it, so a link note shows its URL), falling back to its title, then
// to "this note". onDelete(liveNote) is the caller's existing delete.
function openDeleteNoteConfirm(note, returnFocusTo, onDelete) {
  const rawText = (note.noteText || '').replace(/\s+/g, ' ').trim() ||
    (note.title || '').replace(/\s+/g, ' ').trim();
  const message = rawText
    ? 'Delete \u201c' + truncateForDeleteConfirm(rawText) + '\u201d?'
    : 'Delete this note?';
  openDeleteConfirm('Delete this note?', message, rawText, returnFocusTo, function () {
    const live = manhwaEntries.indexOf(note) !== -1 ? note : findEntryById(note.id);
    if (live) {
      onDelete(live);
    }
  });
}

function closeDeleteEntryConfirm() {
  deleteEntryConfirmOverlay.style.display = 'none';
  deleteEntryPendingAction = null;
  const target = deleteEntryReturnFocus;
  deleteEntryReturnFocus = null;
  if (target && target.isConnected) {
    target.focus();
  }
}

deleteEntryCancelButton.addEventListener('click', closeDeleteEntryConfirm);
deleteEntryConfirmButton.addEventListener('click', function () {
  if (Date.now() - deleteEntryOpenedAt < DELETE_ENTRY_ARM_DELAY_MS) {
    return;
  }
  const action = deleteEntryPendingAction;
  deleteEntryReturnFocus = null;
  closeDeleteEntryConfirm();
  if (action) {
    action();
  }
});
deleteEntryConfirmOverlay.addEventListener('click', function (event) {
  if (event.target === deleteEntryConfirmOverlay) {
    closeDeleteEntryConfirm();
  }
});
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && deleteEntryConfirmOverlay.style.display !== 'none') {
    closeDeleteEntryConfirm();
    // Only close this popup, not the Quick Note popup underneath it
    // (its Escape listener is registered later on document).
    event.stopImmediatePropagation();
  }
});

// Fills in one Private-mode row for a comic: the title, given most of
// the row's width (see ".private-row-title" in style.css), and the
// link on the right. listItem already exists (renderList() created it
// and gave it the "private-row" class) - this function just adds the
// pieces inside it.
//
// The chapter/status text and the edit/delete icons used to live here
// too, but there wasn't enough room for all of it alongside a wide
// title - long titles were getting truncated down to almost nothing.
// Editing is still reachable from here (click the title to open the
// detail page, which has its own Edit button). Deleting isn't - the
// only way to delete a comic while Private mode is on is to switch it
// off first and use the delete icon on the card in Cover view.
function buildPrivateRow(listItem, entry) {
  const titleElement = document.createElement('div');
  // "private-row-title-wide" is what caps this title at ~72% of the
  // row's width instead of letting it stretch to fill everything -
  // see the CSS comment on that class in style.css. Quick Note rows
  // (buildPrivateNoteRow() below) don't add this class, so their
  // titles still behave the old way.
  titleElement.className = 'private-row-title private-row-title-wide detail-link-target';
  titleElement.textContent = entry.title;
  // Clicking the title opens this comic's detail page - see the
  // "Detail view" section above for what showDetailView() actually does.
  titleElement.addEventListener('click', function () {
    showDetailView(entry);
  });
  listItem.appendChild(titleElement);

  // Same clickable link as the card view - clicking it pops open the
  // Open/Copy popup instead of opening in a new tab right away, same
  // as everywhere else - see the "Link popup" section near the bottom
  // of this file for wireLinkPopup().
  // When the link is empty or unsafe, safeUrl() returns '' and we skip
  // the Link button entirely - same as the detail page, which shows
  // "No link added" instead of a link that does nothing.
  const privateRowUrl = safeUrl(entry.link);
  if (privateRowUrl) {
    const linkElement = document.createElement('a');
    linkElement.className = 'entry-link';
    linkElement.href = privateRowUrl;
    // "Link" here is a fixed word we typed ourselves (not user input),
    // so it's fine to include directly in the same HTML string as the icon.
    linkElement.innerHTML = ICON_LINK + ' Link';
    linkElement.target = '_blank';
    linkElement.rel = 'noopener noreferrer';
    wireLinkPopup(linkElement);
    listItem.appendChild(linkElement);
  }
}

// Fills in one Private-mode row for a Quick Note. Same idea as
// buildPrivateRow() just above, but much simpler: a note has no
// chapter/status/link, just a title, so those pieces are skipped
// entirely instead of being shown blank. listItem already has the
// "private-row" class added by renderList() - the exact same class
// (and CSS) a comic's private row uses - which is what makes a note
// row line up as the same plain, compact row instead of the big
// Cover-mode note card.
function buildPrivateNoteRow(listItem, entry) {
  const titleElement = document.createElement('div');
  titleElement.className = 'private-row-title detail-link-target';
  titleElement.textContent = entry.title;
  // Notes don't have a detail page like comics do, so clicking the
  // title opens the same Quick Note popup used everywhere else a
  // note is opened/edited (see openQuickNoteModal() in the "Quick
  // Notes" section further down).
  titleElement.addEventListener('click', function () {
    openQuickNoteModal(entry);
  });
  listItem.appendChild(titleElement);

  // Same edit/delete icons every other private row gets, just with
  // Edit pointed at the Quick Note popup instead of the inline
  // comic-editing form (see the "onEditClick" comment on
  // buildEntryActions() above for why).
  listItem.appendChild(buildEntryActions(entry, function () {
    openQuickNoteModal(entry);
  }));
}

// --- Detail view ---
// This whole app is ONE HTML page (index.html) - there's no second
// page to navigate to. "Opening the detail page" really just means:
// hide the #libraryView div (the shelf, tabs, search bar, everything)
// and show the #detailView div in its place. "Going back" is the
// exact same trick in reverse. Both divs are sitting in index.html the
// entire time; only their CSS `display` style changes, which is what
// showDetailView() and showLibraryView() below do.
//
// Because currentFilter, currentSearchTerm, and displayMode (the
// active tab, the search box text, and cover/private mode) are never
// touched by either function, the shelf comes back looking exactly
// how it was left the moment showLibraryView() runs - there's nothing
// to "restore", it was never changed in the first place.

// Which entry the detail page is currently showing. The Save Notes
// button (see below) needs this: it has no other way to know which
// comic's notes it should be saving to. Same "store the real object,
// not a copy" approach as entryBeingEdited above, so saving notes
// updates the actual entry inside manhwaEntries.
let currentDetailEntry = null;

// --- Favorite Characters: Add/Edit form state ---
// The #addCharacterForm panel is reused for BOTH adding a brand new
// character and editing an existing one - these four variables are how
// the Save button (see saveCharacterButton's listener below) tells
// those two cases apart and knows what to do with whatever's currently
// in the form.

// null while adding a brand new character; set to that character's own
// "id" while editing an existing one instead (see
// startEditCharacter()/startAddCharacter() below).
let editingCharacterId = null;

// The resized image Blob for whichever picture was just picked in the
// form THIS session (not yet saved to IndexedDB - that only happens
// once "Save Character" is actually clicked). null means no new picture
// has been picked since the form was last opened/reset.
let pickedCharacterImageBlob = null;

// The original File behind pickedCharacterImageBlob. The cloud upload
// resizes this with resizeImageForUpload() (the same way covers do),
// rather than re-compressing the already-shrunk local Blob.
let pickedCharacterImageFile = null;

// The temporary "blob:..." preview url made straight from
// pickedCharacterImageBlob, purely so the form can show that picture
// immediately without waiting to save it first. Kept separate from
// characterImageObjectUrlCache (which only ever holds urls for
// pictures that ARE actually saved), and always revoked before being
// replaced or thrown away - see resetCharacterFormFields() below.
let pickedCharacterImagePreviewUrl = null;

// true if "Remove Image" was clicked in the form this session - tells
// the Save button "delete this character's existing saved picture (if
// it has one)", the same way pickedCharacterImageBlob tells it "save
// this new picture instead".
let characterImageWasRemoved = false;

// Fills in every field on the detail page for one entry, then swaps
// #detailView into view in place of #libraryView. Quick Notes never call
// this anymore - they have their own popup/modal instead (see the
// "Quick Notes" section further down this file for why a small popup
// made more sense for them than this full-page swap), so this function
// only ever deals with actual comics now.
// The detail page's progress line (with the MangaUpdates chapter count,
// if saved) and the "Details from MangaUpdates" credit. Also called when a
// background lookup finishes while this entry is open.
function updateDetailLinkDetails(entry) {
  const progressText = formatProgressWithTotal(entry);
  detailChapter.textContent = progressText;
  detailChapter.style.display = progressText ? '' : 'none';
  const fromMangaUpdates = entry.detailsSource === 'mangaupdates';
  detailDetailsCredit.hidden = !fromMangaUpdates;
  if (fromMangaUpdates) {
    detailDetailsCreditLink.href = getMangaUpdatesCreditUrl(entry.link);
  }
}

function showDetailView(entry) {
  // Save the box onto the entry it was opened for BEFORE it's refilled:
  // covers opening another entry, and the Edit form's Save redrawing
  // this same entry (which would otherwise reset the box to old notes).
  saveDetailNotes(false);

  currentDetailEntry = entry;
  detailNotesEntryId = entry.id;

  detailTitle.textContent = entry.title;
  detailCoverColumn.style.display = '';
  detailStatusBadge.style.display = '';
  detailLink.style.display = '';
  detailTags.style.display = '';

  // Same formatProgressText() helper the card and private-mode row use
  // (see the "Type" section near the top of this file) - shows "Ch.
  // 12" / "Vol. 3, Pg. 45" / "Ep. 6" depending on entry.type, or hides
  // this line entirely if the relevant progress field(s) are blank
  // (e.g. a Videos entry with no episode number).
  updateDetailLinkDetails(entry);

  // Author: only meaningful for Manhwa / Other Comics (see
  // updateAuthorFieldVisibility() near the top of this file), and only
  // shown at all if one was actually typed in - same "hide the whole
  // line rather than show it empty" idea as detailChapter just above.
  // "entry.author || ''" covers comics saved before this feature
  // existed, same fallback pattern used for entry.tags/entry.notes
  // elsewhere in this function.
  const authorText = entry.author || '';
  detailAuthor.textContent = 'Author: ' + authorText;
  detailAuthor.style.display = authorText ? '' : 'none';

  // Same trick renderList() uses for the card's status ribbon: the
  // status name (lowercased) becomes part of the class name (e.g.
  // "status-reading"), which is how style.css knows which color to
  // give this badge.
  detailStatusBadge.textContent = entry.status;
  detailStatusBadge.className = 'detail-status-badge status-' + String(entry.status || '').toLowerCase();

  // A comic added without a link has entry.link === ''. An <a> with no
  // href isn't clickable, so we leave href unset in that case and show
  // a plain gray "No link added" message instead of a live link.
  //
  // The visible text is the link itself (entry.link), not a fixed
  // label like "Open Link" - so what you read is exactly where
  // clicking it will take you. textContent (not innerHTML) is used on
  // purpose: entry.link is text the user typed in, and textContent
  // always shows it as plain text no matter what's in it, instead of
  // risking it being read as HTML/code the way innerHTML could.
  const detailUrl = safeUrl(entry.link);
  if (detailUrl) {
    detailLink.href = detailUrl;
    detailLink.textContent = detailUrl;
    detailLink.classList.remove('detail-link-empty');
  } else {
    detailLink.removeAttribute('href');
    detailLink.textContent = 'No link added';
    detailLink.classList.add('detail-link-empty');
  }

  // "entry.tags || []" covers comics saved before the tags feature
  // existed, same as everywhere else in this file that reads entry.tags.
  buildReadOnlyTagChips(detailTags, entry.tags || []);

  // Star rating: shown for every Completed comic, even ones with no
  // rating yet (renderDetailRatingStars() below just draws those as 5
  // empty stars) - unlike the read-only stars on the shelf card, this
  // row is how a rating gets SET now, so it has to be visible before a
  // rating exists, not just after. Any other status still hides the
  // row completely, same as before.
  if (entry.status === 'Completed') {
    detailRating.style.display = '';
    renderDetailRatingStars(entry);
  } else {
    detailRating.style.display = 'none';
    detailRating.innerHTML = '';
  }

  // "entry.notes || ''" covers both a comic that's never had notes
  // saved (entry.notes is undefined) and one saved before this feature
  // existed - either way the textarea just starts empty, never with
  // any placeholder text that could look like a real saved note.
  detailNotesTextarea.value = entry.notes || '';
  // Fresh box for this entry: no leftover status from the last one.
  notesStatusToken++;
  setDetailNotesStatus('');

  // Reset the "Edit" form (see the "Detail page Edit form" section
  // below) back to hidden every time a (possibly different) comic's
  // detail page is opened - same "never show another comic's
  // half-finished form by mistake" idea as addSceneForm/
  // addCharacterForm being reset just below this.
  detailEditForm.style.display = 'none';
  detailViewFields.style.display = '';

  // Favorite Scenes: comics saved before this feature existed have no
  // "scenes" field yet (same idea as the "entry.tags || []" fallback
  // above) - give this entry a real empty array the first time its
  // detail page is opened, so the Save Scene / delete-scene handlers
  // below can always push/splice straight onto entry.scenes without
  // needing to check whether it exists first.
  if (!entry.scenes) {
    entry.scenes = [];
  }
  renderSceneEntries(entry);

  // Reset the "Add Scene" form back to hidden and empty every time a
  // (possibly different) comic's detail page is opened, so it never
  // shows another comic's half-typed scene by mistake.
  addSceneForm.style.display = 'none';
  sceneDescriptionInput.value = '';
  sceneLinkInput.value = '';

  // Favorite Characters: same "comics saved before this feature existed
  // have no 'characters' field yet" backfill as entry.scenes just
  // above, and the same "reset the Add/Edit form back to hidden every
  // time a (possibly different) comic's detail page is opened" idea as
  // the Add Scene form just above it - see resetCharacterFormFields()
  // in the "Favorite Characters" section further down this file.
  if (!entry.characters) {
    entry.characters = [];
  }
  renderCharacterEntries(entry);

  addCharacterForm.style.display = 'none';
  editingCharacterId = null;
  resetCharacterFormFields();

  // Reset the cover box back to its plain "No Cover" state first,
  // then load this comic's real image on top of it if it has one.
  // Doing the reset unconditionally (rather than only in the "else"
  // case) matters because detailCoverBox is one single, reused element
  // - without resetting it first, opening a comic that has no image
  // right after one that DOES have an image would leave the previous
  // comic's photo showing by mistake.
  clearCoverElementImage(detailCoverBox);
  if (entry.hasImage) {
    applyCoverImageToElement(detailCoverBox, entry.id);
  }
  // Video with no own cover: automatic thumbnail (hidden in Private
  // mode). Also removes a thumbnail left over from the last entry shown.
  applyDetailThumbnail(entry);

  libraryView.style.display = 'none';
  detailView.style.display = 'block';

  // Jump to the top of the page so the Back button (and the rest of
  // the detail page) is visible right away, even if the shelf had
  // been scrolled down when it was clicked.
  window.scrollTo(0, 0);
}

// The reverse of showDetailView(): hide the detail page, show the
// shelf again. See the big comment above this section for why nothing
// else needs to happen here for the tab/search/privacy mode to "come
// back" correctly.
function showLibraryView() {
  // Back button (and any other way off the detail page): save unsaved
  // notes first, then stop tying the box to that entry.
  saveDetailNotes(false);
  detailNotesEntryId = null;

  detailView.style.display = 'none';
  libraryView.style.display = 'block';

  // If a character was reached from the Characters tab, its comic's
  // detail page lets you add/edit/delete characters (see the
  // "Favorite Characters" section above) - so the combined list
  // needs a fresh rebuild here, in case what it should show just
  // changed. currentFilter is still 'Characters' at this point (it's
  // never touched by opening/closing a comic's detail page), so
  // checking it here is what makes Back return to the Characters tab
  // itself, not whichever comic-status tab was active before it.
  if (currentFilter === 'Characters') {
    renderCharactersList();
  }

  // Same for the Lists tab: a comic opened from a list may have been
  // edited or deleted on its detail page.
  if (currentFilter === 'Lists') {
    renderListsView();
  }
}

backButton.addEventListener('click', showLibraryView);

// Save Notes button: copies whatever's currently typed in the
// textarea onto the entry that's currently open (currentDetailEntry),
// then saves the whole manhwaEntries array to localStorage the same
// way every other edit in this app does - so the notes are still
// there next time this comic's detail page is opened, even after a
// page refresh.
//
// Autosave uses this exact same code path (saveDetailNotes() below):
// 1.5s after typing stops, and right away when the box loses focus,
// Back is pressed, another entry is opened, the Edit form opens or
// saves, the tab is switched, or the page is hidden / unloaded.

// The id of the entry the notes box was filled from, captured in
// showDetailView(). Notes are only ever saved onto THIS entry (looked
// up live by id at save time), never onto whatever currentDetailEntry
// happens to point at later. null when no detail page is open.
let detailNotesEntryId = null;

// Pending 1.5s autosave timer, and a counter so an older save's
// "Saved" can't overwrite a newer save's "Saving..." in the status.
const NOTES_AUTOSAVE_DELAY_MS = 1500;
let notesAutosaveTimer = null;
let notesStatusToken = 0;
let notesStatusClearTimer = null;
const detailNotesStatus = document.getElementById('detailNotesStatus');

function setDetailNotesStatus(text) {
  clearTimeout(notesStatusClearTimer);
  detailNotesStatus.textContent = text;
}

// Saves the notes box onto the entry it was opened for. Unless force is
// true (the Save Notes button), does nothing when the box matches what
// that entry already has. Local state is updated synchronously; the
// Supabase sync is started but not awaited (a failed send goes to the
// offline queue inside syncEntryToSupabase()). Returns true if it saved.
function saveDetailNotes(force) {
  clearTimeout(notesAutosaveTimer);
  notesAutosaveTimer = null;
  if (accountDeletionInProgress || detailNotesEntryId === null) {
    return false;
  }
  const entry = findEntryById(detailNotesEntryId);
  if (!entry) {
    return false;
  }
  const value = detailNotesTextarea.value;
  const changed = value !== (entry.notes || '');
  if (!force && !changed) {
    return false;
  }

  entry.notes = value;
  touchEntry(entry);
  saveToStorage();

  const syncPromise = syncEntryToSupabase(entry);
  // Status only when the text actually changed (the button's own
  // "Saved!" label covers a Save Notes click on an unchanged box).
  if (!changed) {
    return true;
  }
  const token = ++notesStatusToken;
  setDetailNotesStatus('Saving…');
  syncPromise.then(function () {
    // Saved either way: synced, or queued to retry when back online.
    if (token !== notesStatusToken) {
      return;
    }
    setDetailNotesStatus('Saved');
    notesStatusClearTimer = setTimeout(function () {
      if (token === notesStatusToken) {
        detailNotesStatus.textContent = '';
      }
    }, 2000);
  });
  return true;
}

// Restart the 1.5s timer on every keystroke; only saves if changed.
detailNotesTextarea.addEventListener('input', function () {
  clearTimeout(notesAutosaveTimer);
  notesAutosaveTimer = setTimeout(function () {
    saveDetailNotes(false);
  }, NOTES_AUTOSAVE_DELAY_MS);
});

detailNotesTextarea.addEventListener('blur', function () {
  saveDetailNotes(false);
});

// Page being hidden (app switched, tab switched, phone locked) or
// unloaded: save now. Local state updates synchronously and the sync
// starts; if it doesn't finish, the offline queue picks it up.
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') {
    saveDetailNotes(false);
  }
});
window.addEventListener('pagehide', function () {
  saveDetailNotes(false);
});

saveNotesButton.addEventListener('click', function () {
  saveDetailNotes(true);

  // Quick "Saved!" confirmation on the button itself, then switch the
  // label back after a second - just enough feedback to confirm the
  // click did something, without needing a popup or alert().
  saveNotesButton.textContent = 'Saved!';
  setTimeout(function () {
    saveNotesButton.textContent = 'Save Notes';
  }, 1000);
});

// --- Detail page "Edit" form ---
// This is a SECOND place you can edit a comic's basic fields (title,
// type, author, progress, link, status, tags, rating) - the first is
// the pencil icon on the card itself, over in the "isEditing" branch
// of renderList(). Both edit the exact same entry object (the one
// currentDetailEntry is pointing at, which is also the one sitting
// inside the manhwaEntries array), so there's no syncing step needed
// between them: whichever one you save with, the change is already
// "the real data" - the other edit screen just hasn't been redrawn to
// show it yet, and will as soon as it's opened/reopened.
//
// The field list, the "type/status change live-toggles other fields"
// behavior, and the copy-the-tags-array-until-Save-is-clicked trick
// below are all deliberately copied from that same card edit mode -
// see its own comments for the reasoning, which applies here unchanged.

// Bundles the detail-edit-form's four progress fields together so
// updateProgressFieldsVisibility() (see the "Type" section near the
// top of this file) can be reused here exactly like it is for the
// Add-entry form and the card's edit mode.
const editEntryProgressFields = {
  chapterField: editEntryChapter,
  volumeField: editEntryVolume,
  pageField: editEntryPage,
  episodeField: editEntryEpisode
};

// Holds the tags being built up while the edit form is open - a
// *copy* of currentDetailEntry.tags (made fresh each time the form is
// opened, see openDetailEditForm() below), not currentDetailEntry.tags
// itself. That's what makes "Cancel" work: adding/removing chips only
// ever changes this array, so if Cancel is clicked instead of Save,
// currentDetailEntry.tags was never touched and nothing needs to be
// undone.
let detailEditTags = [];

// Fills every field in #detailEditForm with currentDetailEntry's
// current values, then swaps it in for #detailViewFields. Called by
// editEntryButton's click handler below.
function openDetailEditForm() {
  saveDetailNotes(false);
  const entry = currentDetailEntry;

  editEntryTitle.value = entry.title;
  editEntryType.value = entry.type;
  editEntryAuthor.value = entry.author || '';
  editEntryChapter.value = entry.chapter || '';
  editEntryVolume.value = entry.volume || '';
  editEntryPage.value = entry.page || '';
  editEntryEpisode.value = entry.episode || '';
  editEntryLink.value = entry.link || '';
  editEntryStatus.value = entry.status;

  updateAuthorFieldVisibility(entry.type, editEntryAuthor);
  updateProgressFieldsVisibility(entry.type, editEntryProgressFields);

  detailEditTags = (entry.tags || []).slice();
  renderTagChips(editEntryTagsPreview, detailEditTags);
  editEntryTagInput.value = '';

  detailViewFields.style.display = 'none';
  detailEditForm.style.display = 'flex';
}

editEntryButton.addEventListener('click', openDetailEditForm);

// Type dropdown changing live-toggles the Author field and the
// progress field(s) shown below it, same as the card's edit mode.
editEntryType.addEventListener('change', function () {
  updateAuthorFieldVisibility(editEntryType.value, editEntryAuthor);
  updateProgressFieldsVisibility(editEntryType.value, editEntryProgressFields);
});

// Tag editor: same "Add Tag" button + Enter-key shortcut as the
// Add-comic form and the card's edit mode - see addTagFromInput() near
// the top of this file.
editEntryTagAddButton.addEventListener('click', function () {
  addTagFromInput(editEntryTagInput, detailEditTags, editEntryTagsPreview);
});

editEntryTagInput.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    addTagFromInput(editEntryTagInput, detailEditTags, editEntryTagsPreview);
  }
});

// "Cancel": just hide the form and go back to the plain read-only
// fields. Nothing was ever written onto currentDetailEntry, so there's
// nothing to undo - the next time the form is opened,
// openDetailEditForm() fills it in fresh from currentDetailEntry again.
cancelEntryEditButton.addEventListener('click', function () {
  detailEditForm.style.display = 'none';
  detailViewFields.style.display = '';
});

// "Save": writes every field straight onto currentDetailEntry - the
// same object that's sitting inside manhwaEntries, and the same object
// the pencil-icon card edit writes onto - so this is genuinely the one
// underlying entry being updated, not a separate copy. Then saves to
// localStorage (same as every other edit in this app) and re-runs
// showDetailView() on this same entry to redraw the read-only fields
// with the new values, plus renderList() so the card behind this page
// (e.g. its status ribbon, or which tab it belongs in if Type changed)
// is already correct by the time Back is clicked.
saveEntryEditButton.addEventListener('click', function () {
  // Save unsaved notes first so the showDetailView() redraw below
  // refills the box with them, not with the old notes.
  saveDetailNotes(false);
  const entry = currentDetailEntry;
  const linkBeforeEdit = entry.link;

  entry.title = editEntryTitle.value;
  entry.type = editEntryType.value;
  // Videos entries don't have an Author (see updateAuthorFieldVisibility()
  // above) - force it blank even if Type was just switched to Videos
  // while text was still sitting in the now-hidden Author field.
  entry.author = (editEntryType.value === 'Videos') ? '' : editEntryAuthor.value;
  entry.chapter = editEntryChapter.value;
  entry.volume = editEntryVolume.value;
  entry.page = editEntryPage.value;
  entry.episode = editEntryEpisode.value;
  entry.link = safeUrl(editEntryLink.value);
  entry.status = editEntryStatus.value;

  // detailEditTags already holds exactly the tags built up via the
  // chips above - assigning it here is what finally commits those
  // changes onto the real entry.
  entry.tags = detailEditTags;

  // There's no Rating field in this form anymore (rating is set by
  // tapping the star row directly on the detail page - see
  // renderDetailRatingStars() below), so the only rating-related thing
  // left for Save to do here is clear it out if Status is being
  // changed AWAY from Completed - same rule as before: a rating only
  // ever makes sense for a Completed comic. If Status is staying (or
  // becoming) Completed, entry.rating is left exactly as it already
  // was - editing the title/chapter/etc. here should never wipe out a
  // rating that was set separately by tapping stars.
  if (editEntryStatus.value !== 'Completed') {
    entry.rating = null;
  }

  // Mark this entry as just-modified so it moves back to the top of
  // the shelf - see touchEntry() and renderList()'s sort step.
  touchEntry(entry);

  saveToStorage();
  syncEntryToSupabase(entry);

  showDetailView(entry);
  renderList();

  // Link changed: (re)look up the cover, or clear it. A type change
  // alone doesn't, so old entries are never looked up just by editing.
  if (entry.link !== linkBeforeEdit) {
    scheduleThumbnailResolve(entry);
  }
});

// "Add Scene" button: just reveals the description/link form below it
// (starting empty) and moves keyboard focus into the description box,
// ready to type. Nothing is saved yet - that only happens once "Save
// Scene" is clicked below.
addSceneButton.addEventListener('click', function () {
  addSceneForm.style.display = 'flex';
  sceneDescriptionInput.focus();
});

// "Cancel" button inside the Add Scene form: hides the form again and
// clears out whatever had been typed, without saving anything.
cancelSceneButton.addEventListener('click', function () {
  addSceneForm.style.display = 'none';
  sceneDescriptionInput.value = '';
  sceneLinkInput.value = '';
});

// "Save Scene" button: reads the description + link that were typed
// into the form, and - as long as a description was actually entered -
// adds them as one new scene object onto the comic currently open
// (currentDetailEntry.scenes), the same "push onto the array, then
// save + redraw" pattern used everywhere else in this file. The link
// is allowed to be left blank (renderSceneEntries() shows "No link
// added" for those, same as the comic's own link field), but the
// description is required - a scene with no description would just
// show up as a blank row, which would look broken.
saveSceneButton.addEventListener('click', function () {
  const description = sceneDescriptionInput.value.trim();
  const link = safeUrl(sceneLinkInput.value);

  if (description === '') {
    alert('Please enter a description before saving this scene.');
    return;
  }

  currentDetailEntry.scenes.push({
    description: description,
    link: link
  });

  touchEntry(currentDetailEntry);
  saveToStorage();
  syncEntryToSupabase(currentDetailEntry);
  renderSceneEntries(currentDetailEntry);

  addSceneForm.style.display = 'none';
  sceneDescriptionInput.value = '';
  sceneLinkInput.value = '';
});

// Puts the Add/Edit Character form back into its "nothing picked"
// state: empty name, empty file input, no pending image Blob, and the
// preview box back to showing the plain placeholder. Called every time
// the form is opened fresh (for either Add or Edit) and every time it's
// closed (Cancel, Save, or switching to a different comic entirely),
// so it never carries anything left over from a previous character into
// the next time it's opened.
function resetCharacterFormFields() {
  characterNameInput.value = '';
  characterImageInput.value = '';

  if (pickedCharacterImagePreviewUrl) {
    URL.revokeObjectURL(pickedCharacterImagePreviewUrl);
    pickedCharacterImagePreviewUrl = null;
  }
  pickedCharacterImageBlob = null;
  pickedCharacterImageFile = null;
  characterImageWasRemoved = false;

  clearCoverElementImage(characterFormPreviewBox);
}

// "Add Character" button: opens the form empty and ready for a brand
// new character. editingCharacterId = null is what tells the Save
// button (below) that this is an ADD rather than an EDIT.
addCharacterButton.addEventListener('click', function () {
  editingCharacterId = null;
  resetCharacterFormFields();
  addCharacterForm.style.display = 'flex';
  characterNameInput.focus();
});

// Each character row's pencil/Edit button (see renderCharacterEntries()
// above) calls this with that character. Opens the exact same form as
// "Add Character" above, just pre-filled with this character's current
// name and picture instead of starting blank.
function startEditCharacter(character) {
  editingCharacterId = character.id;
  resetCharacterFormFields();
  characterNameInput.value = character.name;

  if (character.hasImage) {
    applyCharacterImageToElement(characterFormPreviewBox, character.id);
  }

  addCharacterForm.style.display = 'flex';
  characterNameInput.focus();
}

// "Cancel" inside the Add/Edit Character form: closes it and throws
// away anything typed/picked, without saving anything - same idea as
// cancelSceneButton above.
cancelCharacterButton.addEventListener('click', function () {
  addCharacterForm.style.display = 'none';
  resetCharacterFormFields();
  editingCharacterId = null;
});

// Fires once a file is actually picked from the form's "Choose Image"
// dialog. Unlike a comic's own cover image (which saves straight to
// IndexedDB the moment a photo is picked - see coverImageInput's
// listener below), a character's picture is only kept as a Blob in
// memory (pickedCharacterImageBlob) until "Save Character" is actually
// clicked. That's necessary here specifically because this form also
// has a Cancel button: saving to IndexedDB immediately, the way the
// cover picker does, would leave an orphaned picture behind in
// IndexedDB for a character that was never actually added.
characterImageInput.addEventListener('change', function () {
  const pickedFile = characterImageInput.files[0];
  if (!pickedFile) {
    return;
  }

  resizeImageFile(pickedFile, MAX_CHARACTER_IMAGE_WIDTH)
    .then(function (resizedBlob) {
      // Forget the preview from whatever was picked earlier in this
      // same form session (if anything), so we don't leak its url.
      if (pickedCharacterImagePreviewUrl) {
        URL.revokeObjectURL(pickedCharacterImagePreviewUrl);
      }

      pickedCharacterImageBlob = resizedBlob;
      pickedCharacterImageFile = pickedFile;
      characterImageWasRemoved = false;

      pickedCharacterImagePreviewUrl = URL.createObjectURL(resizedBlob);
      setCoverElementImage(characterFormPreviewBox, pickedCharacterImagePreviewUrl);
    })
    .catch(function (error) {
      console.error('Could not use that character image:', error);
      alert('Sorry, that image could not be used. Please try a different photo.');
    })
    .finally(function () {
      // Same reason as coverImageInput's own listener below: clears the
      // input so picking the exact same file again still fires "change".
      characterImageInput.value = '';
    });
});

// "Remove Image" inside the form: clears whatever picture is currently
// showing in the preview - whether that's a new one just picked above,
// or (while editing) the character's existing saved picture - back to
// the plain placeholder. Nothing is actually deleted from IndexedDB
// yet; characterImageWasRemoved just tells the Save button (below) to
// do that once Save is actually clicked.
removeCharacterImageButton.addEventListener('click', function () {
  if (pickedCharacterImagePreviewUrl) {
    URL.revokeObjectURL(pickedCharacterImagePreviewUrl);
    pickedCharacterImagePreviewUrl = null;
  }
  pickedCharacterImageBlob = null;
  pickedCharacterImageFile = null;
  characterImageWasRemoved = true;

  clearCoverElementImage(characterFormPreviewBox);
});

// Shared "we're done" step for the Save button below, once whatever
// (if anything) needed to happen to this character's picture in
// IndexedDB has finished: save the updated comic entry (characters live
// inside it, so saving the whole entry is what actually persists the
// character), redraw the character list, and close/reset the form.
function finishSavingCharacter(entry) {
  // Can run after an IndexedDB await - use the live entry with this id.
  // If it's gone, there's nothing to save, but still close the form.
  const live = findEntryById(entry.id);
  if (live) {
    touchEntry(live);
    saveToStorage();
    syncEntryToSupabase(live);
    renderCharacterEntries(live);
  }

  addCharacterForm.style.display = 'none';
  resetCharacterFormFields();
  editingCharacterId = null;
}

// "Save Character" button: reads the name typed into the form and -
// as long as one was actually entered - either adds a brand new
// character (editingCharacterId is null) or updates the existing one
// being edited, same "push/find, then save + redraw" pattern used
// throughout this file.
saveCharacterButton.addEventListener('click', function () {
  const name = characterNameInput.value.trim();

  if (name === '') {
    alert('Please enter a name before saving this character.');
    return;
  }

  const entry = currentDetailEntry;
  let character;

  if (editingCharacterId === null) {
    // Adding a brand new character: give it its own id up front (the
    // same way a new comic gets one - see generateComicId()), since
    // that id is needed immediately below if a picture was picked too.
    character = {
      id: generateCharacterId(),
      name: name,
      hasImage: false
    };
    entry.characters.push(character);
  } else {
    character = entry.characters.find(function (existingCharacter) {
      return existingCharacter.id === editingCharacterId;
    });
  }

  character.name = name;

  if (pickedCharacterImageBlob) {
    // Captured now: finishSavingCharacter() resets the form fields.
    const fileToUpload = pickedCharacterImageFile || pickedCharacterImageBlob;
    // A new picture was picked in this form session - save it into
    // IndexedDB under this character's own id, the exact same way a
    // comic's own cover photo is saved under ITS id (see
    // saveImageForComic, right alongside saveImageForCharacter in the
    // "Cover images" section further up this file).
    saveImageForCharacter(character.id, pickedCharacterImageBlob)
      .then(function () {
        // This character might already have had an older picture cached
        // from before - forget it before caching the new one, same
        // reasoning as coverImageInput's own listener below.
        forgetCachedCharacterImageUrl(character.id);
        // Re-read: set only this field, on the live character.
        const liveCharacter = findCharacterById(character.id);
        if (liveCharacter) {
          liveCharacter.character.hasImage = true;
        }

        // This just-picked image is newer than whatever is in the cloud.
        // Mark it as matching the current cloud version so the download
        // sync won't replace it with the older copy while the upload is
        // pending (or if it fails) - same as covers.
        const currentImageVersion = liveCharacter && liveCharacter.character.imageVersion;
        if (currentImageVersion) {
          setLocalCharacterImageVersion(character.id, currentImageVersion).catch(function (error) {
            console.error('Could not record local image version for character ' + character.id + ':', error);
          });
        }

        finishSavingCharacter(entry);

        // Local copy saved and showing - upload in the background. Not
        // awaited, so it can never block or undo anything above.
        uploadCharacterImageInBackground(character.id, fileToUpload);
      })
      .catch(function (error) {
        console.error('Could not save character image:', error);
        alert('Sorry, that image could not be saved. The character will be saved without it.');
        const liveCharacter = findCharacterById(character.id);
        if (liveCharacter) {
          liveCharacter.character.hasImage = false;
        }
        finishSavingCharacter(entry);
      });
  } else if (characterImageWasRemoved && (character.hasImage || character.imageVersion)) {
    // "Remove Image" was clicked on a character that had a real saved
    // picture - actually delete it from IndexedDB now that Save has
    // been clicked (see the removeCharacterImageButton listener above
    // for why this is deferred until now instead of happening
    // immediately).
    // Stop any upload still in progress from setting imageVersion
    // after the image has been removed.
    cancelPendingCharacterImageUploads(character.id);
    deleteImageForCharacter(character.id)
      .then(function () {
        forgetCachedCharacterImageUrl(character.id);
        const liveCharacter = findCharacterById(character.id);
        if (liveCharacter) {
          liveCharacter.character.hasImage = false;
          delete liveCharacter.character.imageVersion;
        }
        finishSavingCharacter(entry);

        // Background cloud delete - not awaited, failures only logged.
        deleteCharacterImageFromCloudInBackground(character.id, entry.id);
      })
      .catch(function (error) {
        console.error('Could not remove character image:', error);
        finishSavingCharacter(entry);
      });
  } else {
    // No picture change at all this time - just save the name (and,
    // for a brand new character, the fact that it now exists).
    finishSavingCharacter(entry);
  }
});

// Shared by each character row's trash/Delete button (see
// renderCharacterEntries() above) - removes just this one character
// (by its position in entry.characters) and its saved picture (if any),
// same ".splice() + clean up IndexedDB + save + redraw" pattern
// buildEntryActions() uses to delete a whole comic.
function deleteCharacter(entry, character) {
  // Both were captured when the row was drawn: remove the character by
  // id from the live entry. If the entry is gone, do nothing.
  const live = findEntryById(entry.id);
  if (!live) {
    return;
  }
  entry = live;
  const indexToRemove = (entry.characters || []).findIndex(function (existing) {
    return existing && existing.id === character.id;
  });
  if (indexToRemove === -1) {
    renderCharacterEntries(entry);
    return;
  }
  entry.characters.splice(indexToRemove, 1);

  // Stop any in-flight upload from stamping imageVersion on a character
  // that no longer exists.
  cancelPendingCharacterImageUploads(character.id);
  deleteImageForCharacter(character.id).catch(function (error) {
    console.error('Could not delete character image:', error);
  });
  forgetCachedCharacterImageUrl(character.id);
  if (character.hasImage || character.imageVersion) {
    deleteCharacterImageFromCloudInBackground(character.id, entry.id);
  }

  touchEntry(entry);
  saveToStorage();
  syncEntryToSupabase(entry);
  renderCharacterEntries(entry);

  // If the character just deleted is the one currently open in the
  // Add/Edit form, close that form too instead of leaving it pointed at
  // a character that no longer exists.
  if (editingCharacterId === character.id) {
    addCharacterForm.style.display = 'none';
    resetCharacterFormFields();
    editingCharacterId = null;
  }
}

// Fires once a file is actually picked from the "Choose Image" dialog
// (clicking the <label> just opens that dialog - this is a separate
// event for once the user has actually chosen something in it).
coverImageInput.addEventListener('change', function () {
  const pickedFile = coverImageInput.files[0];
  if (!pickedFile || !currentDetailEntry) {
    return;
  }

  const entry = currentDetailEntry;

  resizeImageFile(pickedFile, MAX_COVER_IMAGE_WIDTH)
    .then(function (resizedBlob) {
      return saveImageForComic(entry.id, resizedBlob).then(function () {
        // This comic may already have had an older image cached from
        // before - forget that cached url (and free its memory) before
        // caching the new one, so nothing keeps pointing at the old photo.
        forgetCachedImageUrl(entry.id);
        const newObjectUrl = URL.createObjectURL(resizedBlob);
        imageObjectUrlCache.set(entry.id, newObjectUrl);

        // This just-picked cover is newer than whatever is in the
        // cloud. Mark it as matching the current cloud version so the
        // download sync won't replace it with the older cloud copy
        // while the upload is pending (or if it fails). A successful
        // upload then records its own new version.
        // Runs after IndexedDB awaits: use the live entry with this id.
        const live = findEntryById(entry.id);
        if (live && live.coverVersion) {
          setLocalCoverVersion(entry.id, live.coverVersion).catch(function (error) {
            console.error('Could not record local cover version for entry ' + entry.id + ':', error);
          });
        }

        if (live) {
          live.hasImage = true;
        }
        saveToStorage();

        // Update the big cover on this detail page immediately...
        setCoverElementImage(detailCoverBox, newObjectUrl);
        // ...and redraw the shelf so this comic's card thumbnail picks
        // up the same new image too (it'll use the url we just cached
        // above, so this redraw shows it instantly - no extra loading
        // moment on the shelf).
        renderList();

        // Local copy is saved and showing - now upload to the cloud in
        // the background. Deliberately NOT returned/awaited, so a slow
        // or failed upload can never hit the alert() below or undo
        // anything above.
        uploadCoverInBackground(entry, pickedFile);
      });
    })
    .catch(function (error) {
      console.error('Could not save cover image:', error);
      if (error && error.imageStorageBlocked) {
        alert('Your browser is blocking image storage, which can happen in a private window. Try a normal window.');
      } else {
        alert('Sorry, that image could not be used. Please try a different photo.');
      }
    })
    .finally(function () {
      // Clear the file input's value so picking the exact same file
      // again later still fires this "change" event (without this,
      // selecting an identical file twice in a row would be silently
      // ignored, since the input's value wouldn't have "changed").
      coverImageInput.value = '';
    });
});

// "Remove Image" button: deletes this comic's saved image out of
// IndexedDB entirely and reverts the cover back to the default
// placeholder, both here on the detail page and on the shelf.
removeCoverImageButton.addEventListener('click', function () {
  const entry = currentDetailEntry;
  if (!entry) {
    return;
  }

  // Stop any upload still in progress from setting coverVersion after
  // the user has already removed this cover.
  cancelPendingCoverUploads(entry.id);

  deleteImageForComic(entry.id)
    .then(function () {
      forgetCachedImageUrl(entry.id);

      // Runs after an IndexedDB await: clear only the cover fields, on
      // the live entry with this id. Gone: nothing to sync.
      const live = findEntryById(entry.id);
      if (live) {
        live.hasImage = false;
        delete live.coverVersion;
        touchEntry(live);
        saveToStorage();
        syncEntryToSupabase(live);
      }

      clearCoverElementImage(detailCoverBox);
      renderList();

      // Background cloud delete - not awaited, failures only logged.
      deleteCoverFromCloudInBackground(entry.id);
    })
    .catch(function (error) {
      console.error('Could not remove cover image:', error);
    });
});

// --- Lists tab ---
// The "Lists" folder tab swaps the shelf for #listsView, the same way
// the Characters tab swaps it for #charactersList (see renderList()).
// #listsView shows one of two things:
//   - the overview: a "New list" box plus a grid of square list tiles
//     (see buildListTile()), or
//   - one open list's comics, when currentOpenListId is set.
// Every change goes through the data-layer functions in the
// "--- Lists ---" section (createList, renameList, ...), so the sync
// and offline queue behave exactly as they already do.
//
// List names are typed by the user, so they're always written with
// textContent, never innerHTML.

// listId of the list being viewed, or null for the overview. Reset to
// null whenever a tab is clicked (see selectTypeFilter()), so clicking
// "Lists" always lands on the overview.
let currentOpenListId = null;

// listId of the list whose name is currently an inline rename box, or
// null when none is.
let listBeingRenamedId = null;

// When a list was created. listIds look like "list-<Date.now()>-xxxx"
// (see generateListId()), so the creation time is read from there;
// falls back to updatedAt if the id doesn't have that shape.
function getListCreatedAt(list) {
  const match = /^list-(\d+)-/.exec(list.listId || '');
  return match ? Number(match[1]) : (list.updatedAt || 0);
}

// The comic an item points at, or null if that comic no longer exists.
function findEntryById(entryId) {
  return manhwaEntries.find(function (entry) {
    return entry.id === entryId;
  }) || null;
}

// "1 comic" / "4 comics". Only counts items whose comic still exists,
// so the number matches what opening the list shows.
function formatListItemCount(list) {
  const count = list.items.filter(function (item) {
    return findEntryById(item.entry_id) !== null;
  }).length;
  return count + (count === 1 ? ' comic' : ' comics');
}

function renderListsView() {
  // The old tiles are about to be thrown away - free their covers.
  revokeListCollageUrls();
  listsView.innerHTML = '';

  const openList = currentOpenListId ? findList(currentOpenListId) : null;
  if (openList) {
    renderListDetail(openList);
  } else {
    // The open list may have been deleted (or the user logged out).
    currentOpenListId = null;
    renderListsOverview();
    refreshListCovers();
  }
}

function renderListsOverview() {
  // "New list" input + button.
  const createRow = document.createElement('div');
  createRow.className = 'lists-create-row';

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'lists-create-input';
  nameInput.placeholder = 'New list name';
  nameInput.maxLength = 100;
  nameInput.setAttribute('aria-label', 'New list name');

  const createButton = document.createElement('button');
  createButton.type = 'button';
  createButton.className = 'lists-create-button';
  createButton.textContent = 'New list';

  function submitNewList() {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    createList(name);
    renderListsView();
    // The re-render built a fresh input - put the cursor back in it
    // so several lists can be created in a row.
    const freshInput = listsView.querySelector('.lists-create-input');
    if (freshInput) {
      freshInput.focus();
    }
  }

  createButton.addEventListener('click', submitNewList);
  nameInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      submitNewList();
    }
  });

  createRow.appendChild(nameInput);
  createRow.appendChild(createButton);
  listsView.appendChild(createRow);

  if (userLists.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.className = 'lists-empty-state';
    emptyState.textContent = 'No lists yet. Create one above to start organizing your comics.';
    listsView.appendChild(emptyState);
    return;
  }

  // Newest-created first. .slice() so userLists itself isn't reordered.
  const sortedLists = userLists.slice().sort(function (a, b) {
    return getListCreatedAt(b) - getListCreatedAt(a);
  });

  const listOfLists = document.createElement('ul');
  listOfLists.className = 'lists-overview';

  sortedLists.forEach(function (list) {
    listOfLists.appendChild(buildListTile(list));
  });

  listsView.appendChild(listOfLists);
}

// --- List tile collage covers ---
// Each overview tile's background is a 2x2 collage of the FIRST FOUR
// comics added to that list (smallest added_at first), in reading
// order: top-left, top-right, bottom-left, bottom-right. Every slot
// keeps its position - a missing cover or a deleted comic is a
// placeholder in that slot, never skipped - so a tile looks the same
// on every device.

// The ONE place the collage gets a cover from. Returns a Promise that
// resolves to a usable image URL, or null if this comic has no cover
// available. A returned blob: URL is a fresh object URL owned by the
// caller, who must revoke it (refreshListCovers() does).
// If there's no local cover but the comic has a coverVersion, it tries
// the cloud download once (downloadCoverIfNeeded() - saved locally, never
// re-uploaded; failures are remembered for the session) and then
// returns the local URL, or null if that didn't work.
function getCoverUrl(entryId) {
  if (!entryId) {
    return Promise.resolve(null);
  }
  return loadImageForComic(entryId).then(function (imageBlob) {
    if (imageBlob) {
      return URL.createObjectURL(imageBlob);
    }
    const entry = findEntryById(entryId);
    if (!entry || !entry.coverVersion || !coverSyncUserId) {
      return null;
    }
    return downloadCoverIfNeeded(entryId).then(function (downloaded) {
      if (downloaded) {
        // Shelf/detail boxes for this comic can show it now too.
        refreshShownCovers([entryId]);
      }
      return loadImageForComic(entryId);
    }).then(function (downloadedBlob) {
      return downloadedBlob ? URL.createObjectURL(downloadedBlob) : null;
    });
  }).catch(function (error) {
    console.error('Could not load cover for list collage:', error);
    return null;
  });
}

// Object URLs the collage currently holds, revoked on every re-render.
let listCollageObjectUrls = [];
// Bumped on every refresh, so a cover lookup that finishes after a
// newer render knows it's stale and throws its URL away.
let listCollageRenderToken = 0;

function revokeListCollageUrls() {
  listCollageObjectUrls.forEach(function (url) {
    // Harmless for a non-blob URL (e.g. a future remote copy).
    URL.revokeObjectURL(url);
  });
  listCollageObjectUrls = [];
}

// The entry_ids for a list's four collage slots, oldest-added first.
// Shorter lists are padded with null (a placeholder slot).
function getListCollageEntryIds(list) {
  const oldestFirst = list.items.slice().sort(function (a, b) {
    return (a.added_at || 0) - (b.added_at || 0);
  });
  const entryIds = [];
  for (let i = 0; i < 4; i++) {
    entryIds.push(oldestFirst[i] ? oldestFirst[i].entry_id : null);
  }
  return entryIds;
}

// Re-fills just the collage slots of whatever tiles are on the page,
// without rebuilding the tiles. Called after the Lists tab renders, and
// exposed on window so cloud image sync can call it later once remote
// covers finish loading.
function refreshListCovers() {
  revokeListCollageUrls();
  listCollageRenderToken++;
  const token = listCollageRenderToken;

  listsView.querySelectorAll('.list-tile-slot').forEach(function (slot) {
    slot.style.backgroundImage = '';
    slot.classList.remove('has-image');

    const entryId = slot.dataset.entryId || '';
    // Deleted comics and Quick Notes stay placeholders, and so does
    // everything in Private mode (the shelf hides covers there too).
    const entry = entryId ? findEntryById(entryId) : null;
    if (!entry || entry.type === 'Note' || displayMode === 'private') {
      return;
    }

    // Promise.resolve() so this works whether getCoverUrl() returns a
    // URL straight away or a Promise for one.
    Promise.resolve(getCoverUrl(entryId)).then(function (url) {
      if (!url) {
        return;
      }
      if (token !== listCollageRenderToken || !document.body.contains(slot)) {
        URL.revokeObjectURL(url);
        return;
      }
      listCollageObjectUrls.push(url);
      slot.style.backgroundImage = 'url("' + url + '")';
      slot.classList.add('has-image');
    }).catch(function (error) {
      console.error('Could not show list collage cover:', error);
    });
  });
}
window.refreshListCovers = refreshListCovers;

// Small icons for a tile's corner buttons. Fixed markup, no user text.
const LIST_TILE_RENAME_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zm17.7-10.2a1 1 0 0 0 0-1.42l-2.33-2.33a1 1 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
const LIST_TILE_DELETE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';

// The 2x2 collage. Slots start as placeholders; refreshListCovers()
// fills in whichever covers it can find.
function buildListCollage(list) {
  const collage = document.createElement('div');
  collage.className = 'list-tile-collage';
  collage.setAttribute('aria-hidden', 'true');
  getListCollageEntryIds(list).forEach(function (entryId) {
    const slot = document.createElement('div');
    slot.className = 'list-tile-slot';
    slot.dataset.entryId = entryId || '';
    collage.appendChild(slot);
  });
  return collage;
}

// One square tile in the overview: collage background, name + count
// on a dark gradient at the bottom (click anywhere to open), and small
// Rename / Delete icon buttons in the top-right corner. While being
// renamed, the bottom becomes a text box with Save/Cancel instead.
function buildListTile(list) {
  const tile = document.createElement('li');
  tile.className = 'list-tile';
  tile.appendChild(buildListCollage(list));

  if (list.listId === listBeingRenamedId) {
    const renameBox = document.createElement('div');
    renameBox.className = 'list-tile-rename';

    const renameInput = document.createElement('input');
    renameInput.type = 'text';
    renameInput.className = 'list-rename-input';
    renameInput.value = list.name;
    renameInput.maxLength = 100;
    renameInput.setAttribute('aria-label', 'List name');

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'list-row-button';
    saveButton.textContent = 'Save';

    const cancelButton = document.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'list-row-button';
    cancelButton.textContent = 'Cancel';

    function saveRename() {
      // renameList() trims and refuses an empty name; in that case
      // keep the box open so the user can fix it.
      if (!renameList(list.listId, renameInput.value)) {
        renameInput.focus();
        return;
      }
      listBeingRenamedId = null;
      renderListsView();
    }

    function cancelRename() {
      listBeingRenamedId = null;
      renderListsView();
    }

    saveButton.addEventListener('click', saveRename);
    cancelButton.addEventListener('click', cancelRename);
    renameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        saveRename();
      } else if (event.key === 'Escape') {
        cancelRename();
      }
    });

    renameBox.appendChild(renameInput);
    const renameActions = document.createElement('div');
    renameActions.className = 'list-tile-rename-actions';
    renameActions.appendChild(saveButton);
    renameActions.appendChild(cancelButton);
    renameBox.appendChild(renameActions);
    tile.appendChild(renameBox);

    // Focus once the tile is actually on the page.
    setTimeout(function () {
      renameInput.focus();
      renameInput.select();
    }, 0);
    return tile;
  }

  // Covers the whole tile, so clicking anywhere opens the list. A real
  // <button> so it's reachable by keyboard.
  const openButton = document.createElement('button');
  openButton.type = 'button';
  openButton.className = 'list-tile-open';

  const label = document.createElement('span');
  label.className = 'list-tile-label';

  const nameElement = document.createElement('span');
  nameElement.className = 'list-tile-name';
  nameElement.textContent = list.name;
  label.appendChild(nameElement);

  const countElement = document.createElement('span');
  countElement.className = 'list-tile-count';
  countElement.textContent = formatListItemCount(list);
  label.appendChild(countElement);

  openButton.appendChild(label);
  openButton.addEventListener('click', function () {
    currentOpenListId = list.listId;
    listBeingRenamedId = null;
    renderListsView();
    window.scrollTo(0, 0);
  });
  tile.appendChild(openButton);

  // Sits above openButton (later in the DOM + z-index), so these
  // clicks never also open the list.
  const actions = document.createElement('div');
  actions.className = 'list-tile-actions';

  const renameButton = document.createElement('button');
  renameButton.type = 'button';
  renameButton.className = 'list-tile-icon-button';
  renameButton.innerHTML = LIST_TILE_RENAME_ICON;
  renameButton.setAttribute('aria-label', 'Rename list');
  renameButton.title = 'Rename';
  renameButton.addEventListener('click', function () {
    listBeingRenamedId = list.listId;
    renderListsView();
  });
  actions.appendChild(renameButton);

  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'list-tile-icon-button list-tile-delete';
  deleteButton.innerHTML = LIST_TILE_DELETE_ICON;
  deleteButton.setAttribute('aria-label', 'Delete list');
  deleteButton.title = 'Delete';
  deleteButton.addEventListener('click', function () {
    // confirm() shows its message as plain text, so the user-typed
    // name is safe here.
    if (!window.confirm('Delete the list "' + list.name + '"? The comics in it will not be deleted.')) {
      return;
    }
    deleteList(list.listId);
    renderListsView();
  });
  actions.appendChild(deleteButton);

  tile.appendChild(actions);
  return tile;
}

// One open list: Back button, the list's name (and description, if it
// has one), then its comics newest-added first.
function renderListDetail(list) {
  const backToListsButton = document.createElement('button');
  backToListsButton.type = 'button';
  backToListsButton.className = 'back-button';
  backToListsButton.textContent = '← Back';
  backToListsButton.addEventListener('click', function () {
    currentOpenListId = null;
    renderListsView();
  });
  listsView.appendChild(backToListsButton);

  const heading = document.createElement('h2');
  heading.className = 'list-detail-title';
  heading.textContent = list.name;
  listsView.appendChild(heading);

  if (list.description) {
    const description = document.createElement('p');
    description.className = 'list-detail-description';
    description.textContent = list.description;
    listsView.appendChild(description);
  }

  // Newest-added first. Items whose comic no longer exists are skipped.
  const itemsToShow = list.items
    .slice()
    .sort(function (a, b) {
      return (b.added_at || 0) - (a.added_at || 0);
    })
    .map(function (item) {
      return findEntryById(item.entry_id);
    })
    .filter(function (entry) {
      return entry !== null;
    });

  if (itemsToShow.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.className = 'lists-empty-state';
    emptyState.textContent = 'This list is empty. Add comics from their card or detail page.';
    listsView.appendChild(emptyState);
    return;
  }

  // Same fixed-size card grid the Characters tab uses (".characters-list"
  // in style.css), so these cards match the shelf without the zoom slider.
  const grid = document.createElement('ul');
  grid.className = 'characters-list list-detail-items';

  itemsToShow.forEach(function (entry) {
    grid.appendChild(buildListComicCard(list, entry));
  });

  listsView.appendChild(grid);
}

// A comic card for an open list. renderList()'s shelf card is built
// inline (with edit mode, private rows, etc.), so it can't be called
// on its own - this builds a read-only card from the same classes
// (.cover-placeholder, .status-ribbon, .entry-title, .entry-info-row)
// so it looks the same, plus a "Remove from list" button.
// In Private mode the cover is left out, same as the shelf hides covers.
function buildListComicCard(list, entry) {
  const card = document.createElement('li');
  card.className = 'character-card list-comic-card';

  const isNote = entry.type === 'Note';
  function openEntry() {
    if (isNote) {
      openQuickNoteModal(entry);
    } else {
      showDetailView(entry);
    }
  }

  if (displayMode !== 'private') {
    if (isNote) {
      const notePreview = document.createElement('div');
      notePreview.className = 'note-preview detail-link-target';
      const noteRibbon = document.createElement('div');
      noteRibbon.className = 'status-ribbon status-note';
      noteRibbon.textContent = 'Note';
      notePreview.appendChild(noteRibbon);
      const notePreviewText = document.createElement('span');
      notePreviewText.className = 'note-preview-text';
      renderNoteTextInto(notePreviewText, entry.noteText, { preview: true });
      notePreview.appendChild(notePreviewText);
      notePreview.addEventListener('click', openEntry);
      card.appendChild(notePreview);
    } else {
      const cover = document.createElement('div');
      // dimmable-cover: opts this box into Cover dimming (see
      // setCoverElementImage()).
      cover.className = 'cover-placeholder dimmable-cover detail-link-target';
      if (entry.type === 'Videos') {
        cover.classList.add('video-cover');
      }
      const coverText = document.createElement('span');
      coverText.className = 'cover-placeholder-text';
      coverText.textContent = 'No Cover';
      cover.appendChild(coverText);
      const coverTitle = document.createElement('span');
      coverTitle.className = 'cover-placeholder-title';
      coverTitle.textContent = entry.title;
      cover.appendChild(coverTitle);
      const statusRibbon = document.createElement('div');
      statusRibbon.className = 'status-ribbon status-' + String(entry.status || '').toLowerCase();
      statusRibbon.textContent = entry.status;
      cover.appendChild(statusRibbon);
      if (entry.hasImage) {
        applyCoverImageToElement(cover, entry.id);
      } else if (canHaveLinkCover(entry)) {
        applyThumbnailToCoverElement(cover, entry);
      }
      cover.addEventListener('click', openEntry);
      card.appendChild(cover);
    }
  }

  const titleElement = document.createElement('div');
  titleElement.className = 'entry-title detail-link-target';
  titleElement.textContent = entry.title;
  titleElement.addEventListener('click', openEntry);
  card.appendChild(titleElement);

  if (!isNote) {
    const progressText = formatProgressWithTotal(entry);
    if (progressText) {
      const infoRow = document.createElement('div');
      infoRow.className = 'entry-info-row';
      const chapterElement = document.createElement('span');
      chapterElement.className = 'entry-chapter';
      chapterElement.textContent = progressText;
      infoRow.appendChild(chapterElement);
      card.appendChild(infoRow);
    }
  }

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'list-row-button list-remove-button';
  removeButton.textContent = 'Remove from list';
  removeButton.addEventListener('click', function () {
    removeEntryFromList(list.listId, entry.id);
    renderListsView();
  });
  card.appendChild(removeButton);

  return card;
}

// --- Add to list picker ---
// A small popup (a bottom sheet on phones - see ".list-picker-overlay"
// in style.css) for putting ONE comic into any of the user's lists.
// Opened from the "Add to list" button on each shelf comic card and on
// the comic's detail page.
//
// Every change goes straight through the data-layer functions in the
// "--- Lists ---" section (createList, addEntryToList,
// removeEntryFromList), so it works offline the same way the Lists tab
// does: a failed sync is queued and the sync banner reports it. There's
// no Save button - each checkbox applies the moment it's toggled.
//
// List names are typed by the user, so they're written with
// textContent, never innerHTML.

const listPickerOverlay = document.getElementById('listPickerOverlay');
const listPickerHeading = document.getElementById('listPickerHeading');
const listPickerRows = document.getElementById('listPickerRows');
const listPickerNewInput = document.getElementById('listPickerNewInput');
const listPickerNewButton = document.getElementById('listPickerNewButton');
const listPickerCloseButton = document.getElementById('listPickerCloseButton');
const listPickerDoneButton = document.getElementById('listPickerDoneButton');
const detailAddToListButton = document.getElementById('detailAddToListButton');

// Bookmark icon. Fixed markup, no user text.
const ICON_BOOKMARK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon-svg" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path></svg>';

// The comic the picker is open for, or null while it's closed.
let listPickerEntry = null;
// Whatever had focus before the picker opened, so closing it can put
// focus back there.
let listPickerReturnFocus = null;

// The small bookmark button for a shelf comic card. Sits in the same
// row as the card's edit/delete icons.
function buildAddToListButton(entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button add-to-list-button';
  button.innerHTML = ICON_BOOKMARK;
  button.title = 'Add to list';
  button.setAttribute('aria-label', 'Add to list');
  button.addEventListener('click', function () {
    openListPicker(entry);
  });
  return button;
}

function listContainsEntry(list, entryId) {
  return list.items.some(function (item) {
    return item.entry_id === entryId;
  });
}

// After any change: the Lists tab is always rebuilt from userLists when
// it's shown (renderList() / showLibraryView() call renderListsView()),
// so its tiles, collages and counts pick the change up on their own the
// next time it's opened. Only if it's on screen RIGHT NOW does it need
// redrawing here.
function refreshListsTabAfterPickerChange() {
  if (currentFilter === 'Lists' && libraryView.style.display !== 'none') {
    renderListsView();
  }
}

// Rebuilds the checkbox rows from userLists, newest-created list first
// (the same order as the Lists tab).
function renderListPickerRows() {
  listPickerRows.innerHTML = '';
  const entry = listPickerEntry;
  if (!entry) {
    return;
  }

  if (userLists.length === 0) {
    const emptyState = document.createElement('p');
    emptyState.className = 'list-picker-empty';
    emptyState.textContent = 'No lists yet. Create your first one below.';
    listPickerRows.appendChild(emptyState);
    return;
  }

  const sortedLists = userLists.slice().sort(function (a, b) {
    return getListCreatedAt(b) - getListCreatedAt(a);
  });

  sortedLists.forEach(function (list) {
    // The whole row is a <label>, so tapping anywhere on it toggles
    // the checkbox - a much bigger target than the box itself.
    const row = document.createElement('label');
    row.className = 'list-picker-row';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'list-picker-checkbox';
    checkbox.checked = listContainsEntry(list, entry.id);
    checkbox.addEventListener('change', function () {
      if (checkbox.checked) {
        addEntryToList(list.listId, entry.id);
      } else {
        removeEntryFromList(list.listId, entry.id);
      }
      // Match the box to what the list really holds now (e.g. if the
      // list was deleted elsewhere while the picker was open).
      const liveList = findList(list.listId);
      checkbox.checked = !!liveList && listContainsEntry(liveList, entry.id);
      refreshListsTabAfterPickerChange();
    });

    const nameElement = document.createElement('span');
    nameElement.className = 'list-picker-row-name';
    nameElement.textContent = list.name;

    row.appendChild(checkbox);
    row.appendChild(nameElement);
    listPickerRows.appendChild(row);
  });
}

function openListPicker(entry) {
  if (!entry || entry.type === 'Note') {
    return;
  }
  listPickerEntry = entry;
  listPickerReturnFocus = document.activeElement;

  listPickerHeading.textContent = entry.title;
  listPickerNewInput.value = '';
  renderListPickerRows();

  listPickerOverlay.style.display = 'flex';
  listPickerDoneButton.focus();
}

function closeListPicker() {
  if (listPickerOverlay.style.display === 'none') {
    return;
  }
  listPickerOverlay.style.display = 'none';
  listPickerEntry = null;
  listPickerRows.innerHTML = '';

  // Put focus back on the button that opened the picker, if it's still
  // on the page (a re-render may have replaced it).
  if (listPickerReturnFocus && document.body.contains(listPickerReturnFocus)) {
    listPickerReturnFocus.focus();
  }
  listPickerReturnFocus = null;
}

// "New list": creates the list, puts this comic in it, and shows it in
// the picker already checked (it's newest, so it lands at the top).
function submitListPickerNewList() {
  const entry = listPickerEntry;
  const name = listPickerNewInput.value.trim();
  if (!entry || !name) {
    listPickerNewInput.focus();
    return;
  }

  const newList = createList(name);
  if (!newList) {
    listPickerNewInput.focus();
    return;
  }
  addEntryToList(newList.listId, entry.id);

  listPickerNewInput.value = '';
  renderListPickerRows();
  refreshListsTabAfterPickerChange();
  listPickerNewInput.focus();
}

listPickerNewButton.addEventListener('click', submitListPickerNewList);
listPickerNewInput.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    submitListPickerNewList();
  }
});

listPickerCloseButton.addEventListener('click', closeListPicker);
listPickerDoneButton.addEventListener('click', closeListPicker);

// Tapping the dimmed backdrop (not the box itself) closes it - same
// check as the Quick Note popup.
listPickerOverlay.addEventListener('click', function (event) {
  if (event.target === listPickerOverlay) {
    closeListPicker();
  }
});

document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && listPickerOverlay.style.display !== 'none') {
    closeListPicker();
  }
});

detailAddToListButton.addEventListener('click', function () {
  openListPicker(currentDetailEntry);
});

// Rebuilds the <ul> on the page from the manhwaEntries array
// Shows/hides the two empty-state messages above #manhwaList (see
// #libraryEmptyState / #tabEmptyState in index.html). Pass
// onShelf = false for tabs that don't show the shelf at all
// (Characters, Lists) so both messages stay hidden there.
//   - Library card: only once a load has SUCCEEDED and there are zero
//     entries of any kind. Never while loading or after a failed load.
//   - Tab line: the library has entries, but none of the active type
//     tab's type (ignores status filter and search on purpose).
function updateEmptyStates(onShelf) {
  const libraryIsEmpty = onShelf
    && libraryLoadState === 'loaded'
    && manhwaEntries.length === 0;
  libraryEmptyState.hidden = !libraryIsEmpty;

  const tabIsEmpty = onShelf
    && !libraryIsEmpty
    && manhwaEntries.length > 0
    && ENTRY_TYPES.includes(currentFilter)
    && !manhwaEntries.some(function (entry) { return entry.type === currentFilter; });
  tabEmptyState.hidden = !tabIsEmpty;
}

function renderList() {
  // The "Characters" tab shows something completely different from
  // every other tab - one combined list of characters (see
  // renderCharactersList() above), not the comic shelf at all - so it
  // gets its own early branch here, before any of the normal
  // comic-card building below even starts. "return" at the end of this
  // branch means none of the shelf-building code further down runs.
  if (currentFilter === 'Lists') {
    updateEmptyStates(false);
    manhwaList.style.display = 'none';
    charactersList.style.display = 'none';
    listsView.style.display = '';
    renderListsView();
    return;
  }
  listsView.style.display = 'none';
  // Leaving the Lists tab: its collage covers aren't on screen anymore.
  revokeListCollageUrls();

  if (currentFilter === 'Characters') {
    updateEmptyStates(false);
    manhwaList.style.display = 'none';
    // '' (not 'grid') so this falls back to whatever style.css already
    // says #charactersList should be - which is "display: grid" (see
    // ".characters-list" in style.css), the same card-grid layout
    // #manhwaList uses for its own comic cards.
    charactersList.style.display = '';
    renderCharactersList();
    return;
  }

  // Any other tab: make sure charactersList is hidden and manhwaList
  // is showing again. manhwaList.style.display is set back to '' (not
  // 'grid') so it falls back to whatever style.css already says it
  // should be - which matters because style.css itself switches
  // #manhwaList between a grid (normal/"Cover" mode) and a single
  // column of rows (Private mode, see "body.private-mode #manhwaList"
  // in style.css) depending on the privacy toggle. Hardcoding 'grid'
  // here would silently break that Private-mode layout every time you
  // navigated away from the Characters tab.
  manhwaList.style.display = '';
  charactersList.style.display = 'none';

  // Clear out whatever is currently shown
  manhwaList.innerHTML = '';
  updateEmptyStates(true);

  // .filter() walks the full array and builds a new, shorter array
  // containing only the entries where the callback returns true.
  // It never changes manhwaEntries itself - it just picks which of
  // those entries get shown this time.
  //
  // This is where the folder tab and the search box combine: an entry
  // only makes it onto the shelf if it passes BOTH checks below, one
  // right after the other. That "both" is what makes search feel like
  // it's narrowing down whichever tab you're already on, instead of
  // searching the whole library regardless of tab.
  const entriesToShow = manhwaEntries.filter(function (entry) {
    // --- Check 1: does this entry belong to the active folder tab? ---
    // "All" means nothing gets filtered out by this check; any other
    // tab ("Manhwa", "Other Comics", or "Videos") only lets through
    // entries whose type matches that tab. This compares against
    // entry.type (not entry.status) - see typeInput in index.html for
    // where that value comes from when a comic is added.
    //
    // "Notes" is a special case: the tab is called "Notes" (plural,
    // matching TYPE_FILTER_OPTIONS above), but a Quick Note's own
    // entry.type is 'Note' (singular) - see the "Quick Notes" section
    // further down for why. So instead of comparing entry.type straight
    // against currentFilter like every other tab does, this one extra
    // branch checks for entry.type === 'Note' instead.
    const matchesFolder = (currentFilter === 'All')
      || (currentFilter === 'Notes' ? entry.type === 'Note' : entry.type === currentFilter);

    if (!matchesFolder) {
      // Already fails the folder check - no need to even look at the
      // search term, this entry is out either way.
      return false;
    }

    // --- Check 1b: does this entry match the active tab's OWN status filter? ---
    // "All" and every real type tab (Manhwa/Other Comics/Videos) have a
    // status filter - "Notes" doesn't (a Quick Note has no entry.status
    // to compare against), so it always shows every entry that made it
    // past Check 1 above, same as before. Looking filterState up directly
    // (rather than checking ENTRY_TYPES.includes(currentFilter)) is what
    // makes this cover "All" too - typeStatusFilters has real entries for
    // "All" plus the three types, so only "Notes"/"Characters" come back
    // undefined here. When a tab's own filter state is 'All' (see
    // typeStatusFilters above), this check is skipped too - it only
    // narrows things down once a specific status has been picked.
    const statusFilterState = typeStatusFilters[currentFilter];
    if (statusFilterState && statusFilterState.mode === 'Status' && entry.status !== statusFilterState.status) {
      return false;
    }

    // --- Check 2: does this entry match what's typed in the search box? ---
    // An empty search term means nothing has been typed, so every
    // entry that already passed the folder check counts as a match.
    if (currentSearchTerm === '') {
      return true;
    }

    // entry.title.toLowerCase() so "Solo" also matches a search for
    // "solo" - the search box is meant to be case-insensitive.
    // .includes() (rather than "===") is what makes this a *partial*
    // match: searching "isek" matches a title/tag containing "isekai"
    // anywhere inside it, not just an exact "isek".
    const titleMatches = entry.title.toLowerCase().includes(currentSearchTerm);

    // "entry.tags || []" covers comics saved before the tags feature
    // existed (see the same pattern up in the edit-mode code above).
    // .some() checks each tag and stops as soon as one matches. This
    // is also what makes search work correctly in Private mode: tags
    // aren't drawn on screen there, but they're still real data sitting
    // on "entry", so this check still runs against them either way -
    // search isn't just matching what's visible, it's matching the
    // underlying data regardless of which display mode is active.
    const tagsMatch = (entry.tags || []).some(function (tag) {
      return tag.toLowerCase().includes(currentSearchTerm);
    });

    return titleMatches || tagsMatch;
  });

  // --- Sort: newest-added/most-recently-edited entries first ---
  // entry.updatedAt (see touchEntry() near the top of this file) is a
  // timestamp set the moment an entry is created, and refreshed every
  // time it's edited - status/rating change, notes/scenes/characters
  // added, bulk add, etc. Sorting by it here, AFTER filtering by
  // tab/status/search above but BEFORE any cards get built below,
  // means this "newest first" order applies no matter which tab or
  // search term is active, without touching how that filtering works.
  //
  // "(b.updatedAt || 0) - (a.updatedAt || 0)" sorts biggest timestamp
  // first (b minus a, not a minus b). Comics saved before this feature
  // existed have no updatedAt at all (it's undefined), and
  // "undefined || 0" becomes 0 - which is smaller than every real
  // timestamp (real ones are huge numbers, like 1750000000000). That's
  // what sends every pre-existing entry to the bottom automatically.
  //
  // Array.prototype.sort() in JavaScript is "stable": entries that tie
  // (the comparison returns exactly 0) keep their original relative
  // order instead of getting shuffled. Every pre-existing entry ties
  // at 0, so this is what keeps all of them in their same order
  // relative to each other - they just move together as a block to
  // the end, nothing about them gets scrambled or lost.
  entriesToShow.sort(function (a, b) {
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  entriesToShow.forEach(function (entry) {
    // Each <li> is one card (or, in Private mode, one row) on the
    // shelf. The CSS grid on #manhwaList arranges these into
    // rows/columns; the flexbox on the <li> itself just stacks this
    // item's own pieces (in Cover mode: vertically, top to bottom; in
    // Private mode: horizontally, left to right - see ".private-row"
    // in style.css).
    const listItem = document.createElement('li');

    // Private mode + a Quick Note: draw the same plain, compact row
    // every other private entry gets instead of the big Cover-mode
    // note card below. This check has to come BEFORE the plain
    // "entry.type === 'Note'" branch right after it - that branch
    // used to run unconditionally for every note regardless of
    // displayMode, which was the actual bug: it always built the
    // full comic-sized Cover-mode card (see ".note-card" in
    // style.css), even in Private mode where every other entry type
    // was already switching to the small text-row layout. Checking
    // Private mode first, here, is what makes notes follow that same
    // switch instead of being stuck at Cover-mode size always.
    if (displayMode === 'private' && entry.type === 'Note') {
      listItem.classList.add('private-row');
      buildPrivateNoteRow(listItem, entry);
      manhwaList.appendChild(listItem);
      return;
    }

    // Quick Notes get their own card, built here as an early branch
    // before any of the comic-card code below even runs - a note has
    // no status/chapter/link/etc. for that code to read. But the card
    // is now built out of the SAME pieces a comic card uses (a cover-
    // shaped box, a bold title below it, then the shared edit/delete
    // icon row from buildEntryActions()), just with a text preview
    // standing in for the missing cover image - so a note card ends up
    // the same size/shape as a comic card instead of looking like a
    // completely different kind of box. "return" here skips straight
    // to the next entry, same as the Private-mode row branch just
    // below this one does. (This branch only runs in Cover mode now -
    // the Private-mode case is already handled and returned above.)
    if (entry.type === 'Note') {
      // Just a marker class now (see ".note-card" in style.css) - the
      // actual sizing/shape comes from the same "#manhwaList li" rule
      // every comic card uses, plus the child elements below.
      listItem.className = 'note-card';

      // Stands in for a comic's cover-placeholder: same box shape/size
      // (see ".note-preview" in style.css, sized to match
      // ".cover-placeholder"), but tinted its own distinct color and
      // filled with a preview of this note's own text instead of an
      // image - that's what keeps a note from ever being mistaken for
      // a cover-less comic at a glance.
      const notePreview = document.createElement('div');
      notePreview.className = 'note-preview detail-link-target';
      notePreview.addEventListener('click', function () {
        openQuickNoteModal(entry);
      });

      // Same corner ribbon badge every comic card gets (see
      // ".status-ribbon" further down, and the matching one built for
      // comic cards later in this function) - reusing that exact class
      // is what puts it in the same spot with the same shape/rotation.
      // Unlike a comic's ribbon, this one never reads entry.status (a
      // note doesn't have one) - it always just says the fixed word
      // "Note", and ".status-ribbon.status-note" in style.css always
      // colors it the same orange for every note, regardless of
      // anything the user typed.
      const noteRibbon = document.createElement('div');
      noteRibbon.className = 'status-ribbon status-note';
      noteRibbon.textContent = 'Note';
      notePreview.appendChild(noteRibbon);

      const notePreviewText = document.createElement('span');
      notePreviewText.className = 'note-preview-text';
      // Links in the preview open the Link popup (and stop the click
      // from also opening the note); anywhere else opens the note.
      renderNoteTextInto(notePreviewText, entry.noteText, { preview: true });
      notePreview.appendChild(notePreviewText);

      listItem.appendChild(notePreview);

      // Title below the preview box, bold - same spot and look as a
      // comic's ".entry-title" below its cover.
      const noteTitleElement = document.createElement('div');
      noteTitleElement.className = 'note-card-title detail-link-target';
      noteTitleElement.textContent = entry.title;
      noteTitleElement.addEventListener('click', function () {
        openQuickNoteModal(entry);
      });
      listItem.appendChild(noteTitleElement);

      // Same edit/delete icon row every comic card gets - Edit here
      // opens the Quick Note popup instead of the inline comic-editing
      // form (see the "onEditClick" comment on buildEntryActions()
      // above for why), since a note has no status/chapter/type fields
      // for that form to edit in the first place.
      listItem.appendChild(buildEntryActions(entry, function () {
        openQuickNoteModal(entry);
      }));

      manhwaList.appendChild(listItem);
      return;
    }

    // "entry === entryBeingEdited" checks whether THIS card is the one
    // the user clicked "Edit" on. Since entryBeingEdited holds the same
    // object reference (not a copy), this comparison works even though
    // entriesToShow was rebuilt fresh by .filter() above.
    const isEditing = entry === entryBeingEdited;

    // Private mode, and not currently being edited: draw the plain
    // text row instead of a card and skip straight to the next entry.
    // (Clicking "Edit" on a private row still opens the same full
    // card-style edit form as Cover mode does - that form isn't part
    // of what the privacy toggle controls, so it falls through to the
    // normal card code below instead of being duplicated here.)
    if (displayMode === 'private' && !isEditing) {
      listItem.classList.add('private-row');
      buildPrivateRow(listItem, entry);
      manhwaList.appendChild(listItem);
      return;
    }

    // Every entry gets this same placeholder box. The "No Cover" text
    // lives inside its own <span> (rather than being coverPlaceholder's
    // whole textContent) so that, for a comic that HAS a saved image,
    // applyCoverImageToElement() below can hide just the text and add
    // the photo as a background-image without disturbing the status
    // ribbon that also lives inside this same box (appended further
    // down).
    const coverPlaceholder = document.createElement('div');
    // dimmable-cover: opts this shelf box into Cover dimming (see
    // setCoverElementImage()). The detail page's box never gets it.
    coverPlaceholder.className = 'cover-placeholder dimmable-cover';
    // Videos get a wide/short thumbnail shape instead of the tall
    // portrait cover shape - see ".cover-placeholder.video-cover" in
    // style.css for the actual size change. Manhwa and Other Comics
    // don't get this class, so their cards are untouched.
    if (entry.type === 'Videos') {
      coverPlaceholder.classList.add('video-cover');
    }
    const coverPlaceholderText = document.createElement('span');
    coverPlaceholderText.className = 'cover-placeholder-text';
    coverPlaceholderText.textContent = 'No Cover';
    coverPlaceholder.appendChild(coverPlaceholderText);

    // Phone-width version of the same "no cover" state: the entry's own
    // title, shown big/bold/centered right on the cover box instead of
    // the plain "No Cover" text above. Both spans always exist - which
    // one is actually visible is decided purely by CSS (see
    // ".cover-placeholder-title" in style.css), so nothing here needs to
    // know the screen width or react to the window being resized.
    const coverPlaceholderTitle = document.createElement('span');
    coverPlaceholderTitle.className = 'cover-placeholder-title';
    coverPlaceholderTitle.textContent = entry.title;
    coverPlaceholder.appendChild(coverPlaceholderTitle);

    listItem.appendChild(coverPlaceholder);

    // Comics added before the cover-image feature existed (or that
    // just never had one picked) have hasImage: false - for those we
    // leave the box exactly as built above, showing the plain "No
    // Cover" placeholder. Nothing else changes for them.
    if (entry.hasImage) {
      applyCoverImageToElement(coverPlaceholder, entry.id);
    } else if (canHaveLinkCover(entry)) {
      // No own cover: show the automatic link cover (Videos, Manhwa,
      // Other Comics), if any.
      applyThumbnailToCoverElement(coverPlaceholder, entry);
    }

    if (isEditing) {
      // --- Edit mode: plain text swapped for editable inputs ---

      // Each input starts pre-filled with the entry's current value,
      // so the user is editing what's already there instead of
      // starting from a blank field.
      const titleField = document.createElement('input');
      titleField.type = 'text';
      titleField.className = 'edit-input';
      titleField.value = entry.title;
      listItem.appendChild(titleField);

      // Type dropdown: same three choices as the Add-entry form's
      // #typeInput, built from ENTRY_TYPES (see the "Type" section near
      // the top of this file) instead of retyping each <option>.
      // Changing this live-toggles which progress field(s) below are
      // shown, the same way the status dropdown further down
      // live-toggles the rating field.
      const typeField = document.createElement('select');
      typeField.className = 'edit-input';
      ENTRY_TYPES.forEach(function (type) {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = type;
        if (type === entry.type) {
          option.selected = true;
        }
        typeField.appendChild(option);
      });
      listItem.appendChild(typeField);

      // Author: same "Manhwa / Other Comics only" idea as #authorInput
      // in the Add-entry form - see updateAuthorFieldVisibility() near
      // the top of this file. "entry.author || ''" covers comics saved
      // before this feature existed (entry.author is undefined for
      // those), same fallback pattern used for entry.tags elsewhere.
      const authorField = document.createElement('input');
      authorField.type = 'text';
      authorField.className = 'edit-input';
      authorField.placeholder = 'Author';
      authorField.value = entry.author || '';
      listItem.appendChild(authorField);

      // Show/hide the Author field to match this entry's current type
      // to start with, and keep it in sync live if the type dropdown
      // is changed while editing - same idea as updateProgressFieldsVisibility()
      // just below for the four progress fields.
      updateAuthorFieldVisibility(entry.type, authorField);
      typeField.addEventListener('change', function () {
        updateAuthorFieldVisibility(typeField.value, authorField);
      });

      // The four progress fields - same idea as the Add-entry form's
      // chapterInput/volumeInput/pageInput/episodeInput, just built
      // fresh here since this whole edit-mode section only exists
      // while a card is being edited. All four are always created and
      // pre-filled with the entry's current value (even the ones not
      // shown right now) so switching the type dropdown back and forth
      // never loses whatever was already typed into any of them.
      const chapterField = document.createElement('input');
      chapterField.type = 'text';
      chapterField.className = 'edit-input';
      chapterField.placeholder = 'Chapter #';
      chapterField.value = entry.chapter;
      listItem.appendChild(chapterField);

      const volumeField = document.createElement('input');
      volumeField.type = 'text';
      volumeField.className = 'edit-input';
      volumeField.placeholder = 'Volume #';
      volumeField.value = entry.volume;
      listItem.appendChild(volumeField);

      const pageField = document.createElement('input');
      pageField.type = 'text';
      pageField.className = 'edit-input';
      pageField.placeholder = 'Page #';
      pageField.value = entry.page;
      listItem.appendChild(pageField);

      const episodeField = document.createElement('input');
      episodeField.type = 'text';
      episodeField.className = 'edit-input';
      episodeField.placeholder = 'Episode # (optional)';
      episodeField.value = entry.episode;
      listItem.appendChild(episodeField);

      // Bundle the four fields together so updateProgressFieldsVisibility()
      // (see the "Type" section near the top of this file) can be reused
      // here exactly like it is for the Add-entry form.
      const editProgressFields = {
        chapterField: chapterField,
        volumeField: volumeField,
        pageField: pageField,
        episodeField: episodeField
      };

      // Show only the field(s) that match this entry's current type to
      // start with...
      updateProgressFieldsVisibility(entry.type, editProgressFields);

      // ...and keep that in sync live if the type dropdown is changed
      // while editing, same as the status dropdown does for the rating
      // field just below.
      typeField.addEventListener('change', function () {
        updateProgressFieldsVisibility(typeField.value, editProgressFields);
      });

      // Same four choices as the "Add" form's dropdown, built from the
      // STATUS_OPTIONS list instead of retyping each <option>.
      const statusField = document.createElement('select');
      statusField.className = 'edit-input';
      STATUS_OPTIONS.forEach(function (status) {
        const option = document.createElement('option');
        option.value = status;
        option.textContent = status;
        if (status === entry.status) {
          option.selected = true;
        }
        statusField.appendChild(option);
      });
      listItem.appendChild(statusField);

      // Rating input: only relevant when the comic is Completed, so it
      // starts hidden (via style.display) unless entry.status already
      // is "Completed". A plain number input with step="0.5" already
      // gives the browser's own up/down arrows 0.5 increments for
      // free, so we don't need any custom star-clicking widget here.
      // If entry.rating is null (never rated, or rating was reset),
      // the field is left blank instead of showing "0".
      const ratingField = document.createElement('input');
      ratingField.type = 'number';
      ratingField.className = 'edit-input rating-edit-input';
      ratingField.min = '0';
      ratingField.max = '5';
      ratingField.step = '0.5';
      ratingField.placeholder = 'Rating (0-5)';
      ratingField.value = (entry.rating === null || entry.rating === undefined) ? '' : entry.rating;
      ratingField.style.display = (entry.status === 'Completed') ? '' : 'none';
      listItem.appendChild(ratingField);

      // Show/hide the rating field live as the user changes the status
      // dropdown, without needing to save first. This is what makes
      // "only show the rating when Completed" work while still editing,
      // not just after the card is redrawn.
      statusField.addEventListener('change', function () {
        ratingField.style.display = (statusField.value === 'Completed') ? '' : 'none';
      });

      const linkField = document.createElement('input');
      linkField.type = 'text';
      linkField.className = 'edit-input';
      linkField.placeholder = 'Link (URL)';
      linkField.value = entry.link;
      listItem.appendChild(linkField);

      // Tag editor: same idea as the Add-comic form's tag picker, just
      // built with document.createElement() instead of already being
      // in index.html, since this whole edit-mode section only exists
      // while a card is being edited.
      //
      // editingTags starts as a *copy* of entry.tags (via .slice()) -
      // not entry.tags itself. That matters: while the chips here are
      // being added to/removed from, we want entry.tags (the real
      // saved data) to stay untouched until "Save" is actually
      // clicked, exactly like titleField/chapterField/etc. below only
      // write back to "entry" inside the Save button's click handler.
      // If we skipped .slice() and pointed editingTags straight at
      // entry.tags, every add/remove would edit the real data
      // immediately, and clicking away without saving wouldn't cancel
      // anything.
      //
      // "entry.tags || []" covers comics saved before this tags
      // feature existed - their entry.tags is undefined, and
      // undefined has no .slice() method, so we fall back to a fresh
      // empty array instead.
      const editingTags = (entry.tags || []).slice();

      const tagEditor = document.createElement('div');
      tagEditor.className = 'tag-editor';

      const tagChipsContainer = document.createElement('div');
      tagChipsContainer.className = 'tags-preview';
      renderTagChips(tagChipsContainer, editingTags);

      const tagInputRow = document.createElement('div');
      tagInputRow.className = 'tag-input-row';

      const tagField = document.createElement('input');
      tagField.type = 'text';
      tagField.className = 'edit-input';
      tagField.placeholder = 'Add a tag';

      const tagAddButton = document.createElement('button');
      tagAddButton.type = 'button';
      tagAddButton.textContent = 'Add Tag';
      tagAddButton.addEventListener('click', function () {
        addTagFromInput(tagField, editingTags, tagChipsContainer);
      });

      // Let Enter add the tag too, so you don't have to reach for the
      // button every time. preventDefault() stops the Enter key's
      // default behavior (which, inside a <form>, would try to submit
      // it) - not strictly needed here since there's no <form>, but
      // it's the correct thing to do any time you're handling Enter
      // yourself inside a text input.
      tagField.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          addTagFromInput(tagField, editingTags, tagChipsContainer);
        }
      });

      tagInputRow.appendChild(tagField);
      tagInputRow.appendChild(tagAddButton);
      tagEditor.appendChild(tagChipsContainer);
      tagEditor.appendChild(tagInputRow);
      listItem.appendChild(tagEditor);

      // Button to confirm the changes and go back to normal display.
      const saveButton = document.createElement('button');
      saveButton.className = 'save-button';
      saveButton.textContent = 'Save';
      saveButton.addEventListener('click', function () {
        const linkBeforeEdit = entry.link;
        // Write the input values straight onto the entry object. Since
        // "entry" is the same object stored inside manhwaEntries (not
        // a copy), changing its properties here changes the real data
        // - there's no separate "save it back to the array" step needed.
        entry.title = titleField.value;
        entry.type = typeField.value;
        // Videos entries don't have an Author (see
        // updateAuthorFieldVisibility() above) - force it blank here
        // even if the type was just switched to Videos while some
        // text was still sitting in the now-hidden Author field.
        entry.author = (typeField.value === 'Videos') ? '' : authorField.value;
        entry.chapter = chapterField.value;
        entry.volume = volumeField.value;
        entry.page = pageField.value;
        entry.episode = episodeField.value;
        entry.status = statusField.value;
        entry.link = safeUrl(linkField.value);

        // editingTags already holds exactly the tags the user built up
        // via the chips above (adds/removes edited this array directly -
        // see renderTagChips/addTagFromInput). Assigning it here is what
        // finally commits those tag changes onto the real entry.
        entry.tags = editingTags;

        // Only keep a rating for Completed comics. If the status isn't
        // (or no longer is) Completed, reset rating to null so it
        // starts blank again the next time this comic is Completed. If
        // it is Completed but the rating field was left blank, that's
        // also null (not yet rated) rather than "0 stars".
        if (statusField.value === 'Completed') {
          entry.rating = ratingField.value === '' ? null : parseFloat(ratingField.value);
        } else {
          entry.rating = null;
        }

        // No card is being edited anymore.
        entryBeingEdited = null;

        // Mark this entry as just-modified so it moves back to the top
        // of the shelf - see touchEntry() and renderList()'s sort step.
        touchEntry(entry);

        // Save the updated entry to localStorage so the edit survives
        // a page refresh.
        saveToStorage();
        syncEntryToSupabase(entry);

        // Redraw the shelf. This re-runs the type-based folder filter
        // at the top of renderList() using the entry's new type, so if
        // the type just changed (e.g. Manhwa -> Videos), the card
        // automatically appears/disappears from the currently active
        // tab as needed. A status change alone (e.g. Reading ->
        // Completed) no longer moves the card between tabs - it just
        // updates the ribbon/star rating - since tabs filter by type,
        // not status.
        renderList();

        // Link changed: (re)look up the cover, or clear it. A type change
        // alone doesn't, so old entries are never looked up just by editing.
        if (entry.link !== linkBeforeEdit) {
          scheduleThumbnailResolve(entry);
        }
      });
      listItem.appendChild(saveButton);
    } else {
      // --- Normal display mode ---

      // The status used to be its own text line. Now it's a small
      // ribbon badge sitting in the corner of the cover placeholder
      // instead - so it gets appended onto coverPlaceholder, not
      // listItem. The status name (lowercased) becomes part of the
      // class name, e.g. "status-reading", which is how style.css
      // knows which color to give each ribbon.
      const statusRibbon = document.createElement('div');
      statusRibbon.className = 'status-ribbon status-' + String(entry.status || '').toLowerCase();
      statusRibbon.textContent = entry.status;
      coverPlaceholder.appendChild(statusRibbon);

      // Clicking the cover box or the title opens this comic's detail
      // page (see the "Detail view" section above renderList() for
      // what showDetailView() does). Both get the same click handler -
      // whichever one was clicked, "entry" is the same object either way.
      coverPlaceholder.classList.add('detail-link-target');
      coverPlaceholder.addEventListener('click', function () {
        showDetailView(entry);
      });

      const titleElement = document.createElement('div');
      titleElement.className = 'entry-title detail-link-target';
      titleElement.textContent = entry.title;
      titleElement.addEventListener('click', function () {
        showDetailView(entry);
      });
      listItem.appendChild(titleElement);

      // Star rating row: only for Completed comics, and only once a
      // rating has actually been set (entry.rating is null otherwise).
      // buildStarsHTML() does the actual full/half/empty math per star.
      if (entry.status === 'Completed' && entry.rating !== null && entry.rating !== undefined) {
        const ratingRow = document.createElement('div');
        ratingRow.className = 'entry-rating';
        ratingRow.innerHTML = buildStarsHTML(entry.rating);
        listItem.appendChild(ratingRow);
      }

      // Progress and link used to be two separate rows. Now they share
      // one compact row: the progress as a short text label ("Ch. #",
      // "Vol. #, Pg. #", or "Ep. #" depending on entry.type - see
      // formatProgressText() in the "Type" section near the top of
      // this file), the link as an icon + "Link" text.
      const infoRow = document.createElement('div');
      infoRow.className = 'entry-info-row';

      // formatProgressText() returns '' when this entry's progress
      // field(s) are blank (e.g. a Videos entry with no episode number
      // typed in) - in that case we skip adding the label at all,
      // rather than showing an empty span.
      const progressText = formatProgressWithTotal(entry);
      if (progressText) {
        const chapterElement = document.createElement('span');
        chapterElement.className = 'entry-chapter';
        // Plain text label instead of an icon. textContent is safe to
        // use here (unlike innerHTML) because progressText is built
        // from text the user typed in - textContent always treats it
        // as plain text, never as HTML/code, no matter what was typed.
        chapterElement.textContent = progressText;
        infoRow.appendChild(chapterElement);
      }

      // When the link is empty or unsafe, safeUrl() returns '' and we
      // skip the Link button entirely - same as the detail page, which
      // shows "No link added" instead of a link that does nothing.
      const cardUrl = safeUrl(entry.link);
      if (cardUrl) {
        const linkElement = document.createElement('a');
        linkElement.className = 'entry-link';
        linkElement.href = cardUrl;
        // "Link" here is a fixed word we typed ourselves (not user input),
        // so it's fine to include directly in the same HTML string as the icon.
        linkElement.innerHTML = ICON_LINK + ' Link';
        linkElement.target = '_blank';
        linkElement.rel = 'noopener noreferrer';
        // Clicking it pops open the Open/Copy popup instead of opening
        // in a new tab right away - see "Link popup" near the bottom of
        // this file for wireLinkPopup().
        wireLinkPopup(linkElement);
        infoRow.appendChild(linkElement);
      }

      listItem.appendChild(infoRow);

      // Edit and delete used to be full text buttons stacked on their
      // own lines. Now they're small icon buttons sharing one row at
      // the bottom of the card - built by buildEntryActions() above,
      // the same function the Private-mode row uses too.
      // Plus an "Add to list" button in the same row (comic cards only -
      // Quick Notes and Characters cards don't get one).
      const cardActions = buildEntryActions(entry);
      cardActions.appendChild(buildAddToListButton(entry));
      listItem.appendChild(cardActions);
    }

    manhwaList.appendChild(listItem);
  });
}

// Wire up the "Add Tag" button and Enter-in-the-tag-box for the
// Add-comic form, same as the pair built inside each edit-mode card.
addTagButton.addEventListener('click', function () {
  addTagFromInput(tagInput, newComicTags, tagsPreview);
});

tagInput.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    addTagFromInput(tagInput, newComicTags, tagsPreview);
  }
});

// The Add-entry form's own set of the four progress fields, bundled
// into one object so it can be handed straight to
// updateProgressFieldsVisibility() (see the "Type" section above).
const addFormProgressFields = {
  chapterField: chapterInput,
  volumeField: volumeInput,
  pageField: pageInput,
  episodeField: episodeInput
};

// Whenever a different Type is picked, show only the progress field(s)
// that type actually uses and hide the rest.
typeInput.addEventListener('change', function () {
  updateProgressFieldsVisibility(typeInput.value, addFormProgressFields);
  updateAuthorFieldVisibility(typeInput.value, authorInput);
});

// Type pills (phone widths only - see .type-pill-row in index.html):
// three buttons standing in for the #typeInput dropdown above. Gives
// each pill the "active" look (white background, dark text) if it
// matches whatever #typeInput's current value is, and the plain dark
// look otherwise - see .type-pill / .type-pill.active in style.css.
function updateTypePillActiveState() {
  typePillButtons.forEach(function (pill) {
    pill.classList.toggle('active', pill.dataset.type === typeInput.value);
  });
}

// Tapping a pill sets the real #typeInput select to that pill's type,
// then fires a "change" event on it - this makes the browser (and
// every other listener on #typeInput, like the one just above) treat
// it exactly the same as if that option had been picked from a normal
// dropdown, so no other code needs to know pills exist at all.
typePillButtons.forEach(function (pill) {
  pill.addEventListener('click', function () {
    typeInput.value = pill.dataset.type;
    typeInput.dispatchEvent(new Event('change'));
    updateTypePillActiveState();
  });
});

// Set the correct pill active on page load, matching #typeInput's
// starting value ("Manhwa" - see the <select> in index.html).
updateTypePillActiveState();

// --- Last-used entry type (per device) ---
// The only thing remembered: the Type of the last entry added with Add
// Entry. Cleared on logout/account switch and account deletion (see
// showAuthOrApp() and removeAppStorageKeys()) so it never carries over
// between accounts. A missing/invalid value falls back to 'Manhwa'.
const LAST_ENTRY_TYPE_STORAGE_KEY = 'lastEntryType';
const DEFAULT_ENTRY_TYPE = 'Manhwa';

function loadLastEntryType() {
  try {
    const saved = localStorage.getItem(LAST_ENTRY_TYPE_STORAGE_KEY);
    if (ENTRY_TYPES.includes(saved)) {
      return saved;
    }
  } catch (error) {
    // Storage unavailable: use the default.
  }
  return DEFAULT_ENTRY_TYPE;
}

function saveLastEntryType(type) {
  if (!ENTRY_TYPES.includes(type)) {
    return;
  }
  try {
    localStorage.setItem(LAST_ENTRY_TYPE_STORAGE_KEY, type);
  } catch (error) {
    // Storage unavailable: just not remembered.
  }
}

// Sets the Add Entry form's Type (select, pills, and which progress/
// Author fields show) without touching any other field.
function applyAddFormEntryType(type) {
  typeInput.value = type;
  updateProgressFieldsVisibility(type, addFormProgressFields);
  updateAuthorFieldVisibility(type, authorInput);
  updateTypePillActiveState();
}

// Forgets the saved type and puts the form back on the default.
function clearLastEntryType() {
  try {
    localStorage.removeItem(LAST_ENTRY_TYPE_STORAGE_KEY);
  } catch (error) {
    // Storage unavailable: nothing to remove.
  }
  applyAddFormEntryType(DEFAULT_ENTRY_TYPE);
  applyBulkAddEntryType(DEFAULT_ENTRY_TYPE);
}

applyAddFormEntryType(loadLastEntryType());

// --- Paste a link (Add Entry form) ---
// The form's main field. Pasting (or typing) a link looks it up through
// the polite queue (the same queueThumbnailLookup() thumbnails use, so
// the entry saved from it reuses that one request) and shows a small
// preview: cover, title, and the chapter count for MangaUpdates links.
// The lookup fills Title and Reading link (under "More details") only
// while they're empty or still hold what an earlier lookup put there -
// never over anything typed. A link that can't be read shows a plain
// message and opens "More details".
const linkPasteInput = document.getElementById('linkPasteInput');
const linkPreviewCard = document.getElementById('linkPreviewCard');
const linkPreviewImage = document.getElementById('linkPreviewImage');
const linkPreviewTitle = document.getElementById('linkPreviewTitle');
const linkPreviewMeta = document.getElementById('linkPreviewMeta');
const linkPreviewCredit = document.getElementById('linkPreviewCredit');
const linkPreviewCreditLink = document.getElementById('linkPreviewCreditLink');
const linkPreviewMessage = document.getElementById('linkPreviewMessage');
const moreDetails = document.getElementById('moreDetails');

const LINK_UNREADABLE_MESSAGE = "Couldn't read that link. Fill it in yourself.";
const LINK_TIMED_OUT_MESSAGE = 'That link timed out. Try again, or fill it in yourself.';
const LINK_HOST_PAUSED_MESSAGE = 'RedGifs covers are paused right now. You can add a cover yourself.';
const LINK_PASTE_TYPING_DELAY_MS = 700;

let pastedLookupLink = '';     // the https link being / been looked up ('' = none)
let pastedLookup = null;       // promise for its queue result
let autoFilledTitle = '';      // what a lookup put in titleInput
let autoFilledReadingLink = '';// what the paste put in linkInput
let linkPasteTimer = null;

// Where the "Details from MangaUpdates" credit points: the series page if
// the link is one, otherwise the MangaUpdates home page.
function getMangaUpdatesCreditUrl(link) {
  const cleaned = getValidVideoLink(link);
  try {
    const host = new URL(cleaned).hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
    if (host === 'mangaupdates.com' && isSafeThumbnailUrl(cleaned)) {
      return cleaned;
    }
  } catch (err) {
    // Not a usable link: fall through to the home page.
  }
  return 'https://www.mangaupdates.com/';
}

// A page title, tidied: no control characters, single spaces, max 200.
function cleanPreviewTitle(title) {
  return typeof title === 'string'
    ? title.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)
    : '';
}

// The paste box as { lookupLink, saveLink }:
//   lookupLink - an https link the function may look up ('' if none)
//   saveLink   - what to save as the entry's link: any http(s) link typed
//                in full, or a bare "example.com/..." that passes the
//                lookup checks. Plain words ("Tower of God") are never
//                turned into a link.
function readPasteBox() {
  const raw = linkPasteInput.value.trim();
  const cleaned = raw ? getValidVideoLink(raw) : '';
  const lookupLink = isSafeThumbnailUrl(cleaned) ? cleaned : '';
  const saveLink = (/^https?:\/\//i.test(raw) && cleaned) ? cleaned : lookupLink;
  return { raw: raw, lookupLink: lookupLink, saveLink: saveLink };
}

function hideLinkPreview() {
  linkPreviewCard.hidden = true;
  linkPreviewMessage.hidden = true;
  linkPreviewMessage.textContent = '';
  linkPreviewImage.hidden = true;
  linkPreviewImage.removeAttribute('src');
}

function showLinkPreviewMessage(text) {
  linkPreviewCard.hidden = true;
  linkPreviewMessage.textContent = text;
  linkPreviewMessage.hidden = false;
}

function showLinkUnreadable() {
  showLinkPreviewMessage(LINK_UNREADABLE_MESSAGE);
  moreDetails.open = true;
}

// True if a lookup result has anything worth showing for this link.
function isReadableLinkResult(result, link) {
  return !!result && result.definitive &&
    (isSafeThumbnailUrl(result.thumbnailUrl) || isUsablePageTitle(cleanPreviewTitle(result.title), link));
}

function showLinkPreview(result, link) {
  const title = cleanPreviewTitle(result.title);
  linkPreviewTitle.textContent = isUsablePageTitle(title, link) ? title : 'No title found';

  if (isSafeThumbnailUrl(result.thumbnailUrl)) {
    linkPreviewImage.onerror = function () {
      linkPreviewImage.hidden = true;
    };
    linkPreviewImage.src = result.thumbnailUrl;
    linkPreviewImage.hidden = false;
  } else {
    linkPreviewImage.hidden = true;
    linkPreviewImage.removeAttribute('src');
  }

  const count = result.source === 'mangaupdates' ? result.chapterCount : null;
  linkPreviewMeta.textContent = count ? pluralize(count, 'chapter') : '';
  linkPreviewMeta.hidden = !count;

  const fromMangaUpdates = result.source === 'mangaupdates';
  linkPreviewCredit.hidden = !fromMangaUpdates;
  if (fromMangaUpdates) {
    linkPreviewCreditLink.href = getMangaUpdatesCreditUrl(link);
  }

  linkPreviewMessage.hidden = true;
  linkPreviewCard.hidden = false;
}

// Puts the looked-up title into Title, unless something was typed there.
function fillTitleFromLookup(result, link) {
  const title = cleanPreviewTitle(result.title);
  if (!isUsablePageTitle(title, link)) {
    return;
  }
  if (titleInput.value.trim() === '' || titleInput.value === autoFilledTitle) {
    titleInput.value = title;
    autoFilledTitle = title;
  }
}

// Runs when the paste box's link changes (paste, or a pause in typing).
function handlePasteBoxChange() {
  clearTimeout(linkPasteTimer);
  linkPasteTimer = null;
  const box = readPasteBox();

  // Reading link follows the paste box while it's empty or untouched.
  if (linkInput.value.trim() === '' || linkInput.value === autoFilledReadingLink) {
    linkInput.value = box.saveLink;
    autoFilledReadingLink = box.saveLink;
  }

  // Same link as the lookup already running / done: nothing to redo.
  if (box.lookupLink && box.lookupLink === pastedLookupLink) {
    return;
  }
  // A different link: forget the previous lookup's title (only if it
  // wasn't typed over) and its preview.
  if (autoFilledTitle && titleInput.value === autoFilledTitle) {
    titleInput.value = '';
  }
  autoFilledTitle = '';
  pastedLookupLink = box.lookupLink;
  pastedLookup = null;

  if (box.raw === '') {
    hideLinkPreview();
    return;
  }
  if (!box.lookupLink) {
    showLinkUnreadable();
    return;
  }

  const link = box.lookupLink;
  showLinkPreviewMessage('Looking up that link…');
  // Pasted/typed by the user: may retry past a temporary-failure hold.
  const lookup = queueThumbnailLookup(link, { userInitiated: true });
  pastedLookup = lookup;
  lookup.then(function (result) {
    // A newer link was pasted (or the form was reset) meanwhile.
    if (pastedLookup !== lookup) {
      return;
    }
    if (isReadableLinkResult(result, link)) {
      showLinkPreview(result, link);
      fillTitleFromLookup(result, link);
    } else if (result && !result.definitive && result.hostPaused) {
      // "paused" / "host_unavailable" (the host pause is already set).
      showLinkPreviewMessage(LINK_HOST_PAUSED_MESSAGE);
      moreDetails.open = true;
    } else if (result && !result.definitive && result.reason === 'timeout') {
      showLinkPreviewMessage(LINK_TIMED_OUT_MESSAGE);
      moreDetails.open = true;
    } else {
      showLinkUnreadable();
    }
  }).catch(function (err) {
    console.warn('Could not look up pasted link:', err);
    if (pastedLookup === lookup) {
      showLinkUnreadable();
    }
  });
}

linkPasteInput.addEventListener('paste', function () {
  // The pasted text lands in the box right after this event.
  setTimeout(handlePasteBoxChange, 0);
});
linkPasteInput.addEventListener('input', function () {
  clearTimeout(linkPasteTimer);
  linkPasteTimer = setTimeout(handlePasteBoxChange, LINK_PASTE_TYPING_DELAY_MS);
});
linkPasteInput.addEventListener('change', handlePasteBoxChange);
linkPasteInput.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    handlePasteBoxChange();
  }
});

// Back to an empty paste box (after Add Entry). A lookup still running
// carries on for the saved entry; only the form forgets it.
function resetPasteBox() {
  clearTimeout(linkPasteTimer);
  linkPasteTimer = null;
  linkPasteInput.value = '';
  pastedLookupLink = '';
  pastedLookup = null;
  autoFilledTitle = '';
  autoFilledReadingLink = '';
  hideLinkPreview();
  moreDetails.open = false;
}

// An entry saved from the form while (or after) its pasted link was
// looked up: when the answer is in, save the cover, the MangaUpdates
// details and - if the title is still the temporary one - the real
// title. Only while the entry still has the link it was saved with.
// Never throws.
async function applyPastedLookupToEntry(entryId, savedLink, lookupLink, lookup, temporaryTitle) {
  try {
    const result = await lookup;
    const current = findEntryById(entryId);
    if (!current || accountDeletionInProgress || current.link !== savedLink ||
        !result || !result.definitive) {
      return;
    }
    // Marked against the saved link, so resolveThumbnailForEntry() doesn't
    // look it up again unless the link is edited.
    const coverLink = getValidVideoLink(savedLink);
    if (isSafeThumbnailUrl(result.thumbnailUrl)) {
      current.thumbnailUrl = result.thumbnailUrl;
      current.thumbnailForLink = coverLink;
      delete current.thumbnailTriedFor;
    } else {
      delete current.thumbnailUrl;
      delete current.thumbnailForLink;
      current.thumbnailTriedFor = coverLink;
    }
    applyLinkDetailsFields(current, result);

    const title = cleanPreviewTitle(result.title);
    const openForEditing = (entryBeingEdited && entryBeingEdited.id === entryId) ||
      (currentDetailEntry && currentDetailEntry.id === entryId && detailEditForm.style.display !== 'none');
    if (temporaryTitle && current.title === temporaryTitle && !openForEditing &&
        isUsablePageTitle(title, lookupLink)) {
      current.title = title;
      if (currentDetailEntry && currentDetailEntry.id === entryId) {
        detailTitle.textContent = title;
      }
    }

    // Like thumbnails, no touchEntry(): the shelf order stays put.
    saveToStorage();
    syncEntryToSupabase(current);
    refreshShownThumbnails(entryId);
    if (currentDetailEntry && currentDetailEntry.id === entryId) {
      updateDetailLinkDetails(current);
    }
    if (entryBeingEdited === null) {
      renderList();
    }
  } catch (err) {
    console.warn('Could not apply pasted link details:', err);
  }
}

// Run this function whenever the button is clicked
addButton.addEventListener('click', function () {
  const type = typeInput.value;
  // Videos entries don't have an Author (the field is hidden for them
  // - see updateAuthorFieldVisibility() above), so we force it blank
  // here even if something was typed in before switching the Type
  // dropdown to Videos, rather than trusting whatever's still sitting
  // in the now-hidden input.
  const author = (type === 'Videos') ? '' : authorInput.value;
  const chapter = chapterInput.value;
  const volume = volumeInput.value;
  const page = pageInput.value;
  const episode = episodeInput.value;
  const status = statusInput.value;

  // The link saved is the Reading link (under More details) if one is
  // there, otherwise the pasted link. A pending paste is read now, so
  // pressing Add right after pasting doesn't lose it.
  if (linkPasteTimer) {
    handlePasteBoxChange();
  }
  const box = readPasteBox();
  const link = safeUrl(linkInput.value) || box.saveLink;

  // No title: a link is enough - it gets a temporary title that the
  // lookup replaces later (same as Bulk Add). Neither: nothing to add,
  // so open More details and put the cursor in Title.
  let title = titleInput.value;
  let temporaryTitle = '';
  if (title.trim() === '') {
    if (!link) {
      moreDetails.open = true;
      titleInput.focus();
      return;
    }
    temporaryTitle = makeTemporaryTitle(link, type);
    title = temporaryTitle;
  }

  // Store all pieces of info together as one entry. rating starts as
  // null ("not rated yet") no matter what status is picked here - even
  // if someone adds a comic straight in as Completed, they set its
  // rating later through Edit, same as any other comic.
  //
  // Every entry gets all four progress fields (chapter/volume/page/
  // episode) no matter which type was picked - only the field(s) that
  // match "type" were ever visible for typing into, so the other(s)
  // just come through as whatever they started as: ''.
  //
  // newComicTags.slice() makes a *copy* of the tags built up so far,
  // since newComicTags is emptied below for the next entry.
  //
  // Same shape as before this form had a paste box: the cover and
  // MangaUpdates fields (thumbnailUrl, totalChapters, ...) are optional
  // and only added once a lookup answers.
  const newEntry = {
    id: generateComicId(),
    title: title,
    type: type,
    author: author,
    chapter: chapter,
    volume: volume,
    page: page,
    episode: episode,
    link: link,
    status: status,
    rating: null,
    tags: newComicTags.slice(),
    notes: '',
    scenes: [],
    characters: [],
    hasImage: false,
    // Stamped as "now" so this brand new entry sorts to the very top
    // of the shelf - see touchEntry() and renderList()'s sort step.
    updatedAt: Date.now()
  };
  manhwaEntries.push(newEntry);
  saveLastEntryType(type);

  // Save the new full list to localStorage so the new entry survives
  // a page refresh.
  saveToStorage();
  syncEntryToSupabase(newEntry);

  // Redraw the list so the new entry shows up
  renderList();

  // Cover, details and (for a temporary title) the real title follow in
  // the background. A pasted link that's being / been looked up is used
  // as is - the queue shares the one request. Otherwise the saved link
  // is looked up the normal way.
  if (newEntry.link) {
    if (pastedLookup && pastedLookupLink) {
      applyPastedLookupToEntry(newEntry.id, newEntry.link, pastedLookupLink, pastedLookup, temporaryTitle);
    } else {
      scheduleThumbnailResolve(newEntry);
      const lookupLink = getValidVideoLink(newEntry.link);
      if (temporaryTitle && lookupLink) {
        resolvePreviewTitleForEntry(newEntry.id, lookupLink, temporaryTitle);
      }
    }
  }

  // Clear the inputs so they're ready for the next entry
  titleInput.value = '';
  authorInput.value = '';
  chapterInput.value = '';
  volumeInput.value = '';
  pageInput.value = '';
  episodeInput.value = '';
  linkInput.value = '';
  statusInput.value = 'Reading';
  resetPasteBox();

  // Type stays on the type just used (remembered above), so the next
  // entry starts on it; this also re-syncs the pills and which
  // progress/Author fields show.
  applyAddFormEntryType(type);

  // Empty the tags array back out and redraw the (now empty) chip
  // preview, so the next comic starts with a blank tag list too.
  newComicTags.length = 0;
  renderTagChips(tagsPreview, newComicTags);
});

// --- Bulk Add ---
// Lets you paste a whole list of titles at once instead of typing them
// into the Add-comic form one at a time. One status is picked for the
// whole paste and applied to every comic created from it.

// Turns the raw text pasted into the textarea into an array of clean
// title strings. This is the trickiest part conceptually, so here's
// the idea in plain English before the code:
//
//   1. Treat the whole pasted block as a stack of "chunks", where a
//      chunk is separated from the next one by a BLANK line (a line
//      with nothing on it). Each chunk is meant to become one comic.
//   2. Inside one chunk, there might be more than one line of text -
//      that happens when a long title got wrapped onto a second line
//      when it was copied. Since there's no blank line between those
//      two lines, they belong to the SAME comic, so we glue them back
//      together into one line, with a single space where the line
//      break used to be.
//   3. Clean up extra whitespace everywhere (leading/trailing spaces
//      on each line, and blank chunks caused by extra blank lines).
//
// Example input (the empty line between titles is the separator):
//   "Solo Leveling\n\nOmniscient Reader's\nViewpoint\n\n\nTower of God"
// becomes 3 titles:
//   ["Solo Leveling", "Omniscient Reader's Viewpoint", "Tower of God"]
function parseBulkTitles(rawText) {
  // Different systems sometimes use "\r\n" instead of just "\n" for a
  // line break (Windows text editors, some copy/paste sources). This
  // normalizes both to plain "\n" so the rest of this function only
  // has to deal with one kind of line break.
  const normalizedText = rawText.replace(/\r\n/g, '\n');

  // .split() cuts a string into an array everywhere it finds a match
  // for the pattern given to it. The pattern here, /\n\s*\n+/, means
  // "a line break, then zero-or-more whitespace-only characters, then
  // one-or-more more line breaks" - in plain terms: one blank line, OR
  // several blank lines in a row, all count as a single "chunk
  // separator". Everything between separators becomes one chunk in
  // the resulting array - that's how one blank line ends up meaning
  // "this comic is done, the next chunk is a new comic".
  const chunks = normalizedText.split(/\n\s*\n+/);

  const titles = [];

  chunks.forEach(function (chunk) {
    // Inside one chunk there may be one line (a simple, single-line
    // title) or several (a title that wrapped across lines). Splitting
    // on '\n' gives us each of those lines separately so we can clean
    // and rejoin them:
    //   .map(line => line.trim())   - strips stray spaces off each line
    //   .filter(line => line !== '') - drops any now-empty lines
    //   .join(' ')                  - glues the surviving lines back
    //                                  into ONE line, with a single
    //                                  space where each line break was
    const joinedTitle = chunk
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(function (line) { return line !== ''; })
      .join(' ');

    // A chunk that was only blank lines/whitespace joins into ''  -
    // skip those instead of adding an empty title.
    if (joinedTitle !== '') {
      titles.push(joinedTitle);
    }
  });

  return titles;
}

// --- Bulk Add: links (any type) ---
// Videos always read links. Manhwa / Other Comics read links too when the
// paste has any link in it (see getBulkAddMode()); otherwise they keep
// using parseBulkTitles() above.
// Works through each blank-line-separated block a line at a time:
//   - a line with an https link becomes ONE entry. Text before the link
//     on that line ("My video - https://...") is its title; if there is
//     none, text lines just above it in the same block are used instead
//     ("My video" on one line, the link on the next).
//   - text that never gets a link (end of its block) is skipped.
// Returns { videos: [{ link, title }], noLinkLines: [string] }.
// title is '' when none was given (the caller makes a temporary one).
const BULK_VIDEO_LIMIT = 25;

function parseBulkVideoLinks(rawText) {
  const videos = [];
  const noLinkLines = [];
  rawText.replace(/\r\n/g, '\n').split(/\n\s*\n+/).forEach(function (block) {
    let pendingText = [];
    block.split('\n').forEach(function (rawLine) {
      const line = rawLine.trim();
      if (line === '') {
        return;
      }
      const match = /https:\/\/\S+/i.exec(line);
      // Trailing punctuation from a sentence/bracket isn't part of the link.
      const candidate = match ? match[0].replace(/[.,;:!?)\]}>'"]+$/, '') : '';
      // Same check thumbnails use: https, a real host name, no
      // localhost/IP addresses. Then saved exactly as a single video
      // saves its link (getValidVideoLink() is safeUrl() + "it parses").
      const link = isSafeThumbnailUrl(candidate) ? getValidVideoLink(candidate) : '';
      if (!link) {
        pendingText.push(line);
        return;
      }
      // Text before the link, minus a trailing "-", ":" or "|" separator.
      let title = line.slice(0, match.index).replace(/[\s\-–—:|]+$/, '').trim();
      if (title === '' && pendingText.length > 0) {
        title = pendingText.join(' ');
      }
      pendingText = [];
      videos.push({ link: link, title: title });
    });
    // Text with no link after it in this block: listed line by line.
    pendingText.forEach(function (line) {
      noLinkLines.push(line);
    });
  });
  return { videos: videos, noLinkLines: noLinkLines };
}

// A temporary title for a link saved without one, replaced by the page's
// real title once the lookup answers: "Video from example.com",
// "Manhwa from example.com", "Comic from example.com" (site name without
// "www."), or "YouTube video".
function makeTemporaryTitle(link, type) {
  if (isYouTubeLink(link)) {
    return 'YouTube video';
  }
  const noun = type === 'Videos' ? 'Video' : (type === 'Manhwa' ? 'Manhwa' : 'Comic');
  try {
    return noun + ' from ' + new URL(link).hostname.replace(/^www\./i, '');
  } catch (err) {
    return noun;
  }
}

// How a Bulk Add paste will be read: 'links' (one link per line) or
// 'titles' (blank line between each). Videos are always links; comics
// are links as soon as the paste contains any link.
function getBulkAddMode(type, rawText) {
  if (type === 'Videos') {
    return 'links';
  }
  return /https?:\/\//i.test(rawText) ? 'links' : 'titles';
}

function pluralize(count, word) {
  return count + ' ' + word + (count === 1 ? '' : 's');
}

// The links version of "Add All" (any type). Same entry shape, save, sync
// and reset as the titles version below; only the parsing, duplicate
// rule (same link, not same title), 25-per-batch cap and finish message
// differ.
function addBulkLinks(chosenType, chosenStatus) {
  const parsed = parseBulkVideoLinks(bulkAddTextarea.value);
  const itemWord = chosenType === 'Videos' ? 'video' : 'comic';

  if (parsed.videos.length === 0 && parsed.noLinkLines.length === 0) {
    alert('Paste at least one link before clicking "Add All".');
    return;
  }

  // Duplicate = same link once normalized (no #fragment, any case host,
  // no trailing slash) - the same "same page" rule the thumbnail code uses.
  const existingLinkKeys = new Set();
  manhwaEntries.forEach(function (entry) {
    const key = normalizeThumbnailLookupUrl(getValidVideoLink(entry.link));
    if (key) {
      existingLinkKeys.add(key);
    }
  });

  const skippedDuplicates = [];
  const toAdd = [];
  let leftOut = 0;
  parsed.videos.forEach(function (video) {
    const key = normalizeThumbnailLookupUrl(video.link);
    if (existingLinkKeys.has(key)) {
      skippedDuplicates.push(video.link);
      return;
    }
    // Also catches a link pasted twice in this same batch.
    existingLinkKeys.add(key);
    if (toAdd.length >= BULK_VIDEO_LIMIT) {
      leftOut++;
      return;
    }
    toAdd.push(video);
  });

  const addedEntries = [];
  const temporaryTitles = [];
  toAdd.forEach(function (video) {
    const temporaryTitle = video.title ? '' : makeTemporaryTitle(video.link, chosenType);
    const newEntry = {
      id: generateComicId(),
      title: video.title || temporaryTitle,
      type: chosenType,
      author: '',
      chapter: '',
      volume: '',
      page: '',
      episode: '',
      link: video.link,
      status: chosenStatus,
      rating: null,
      tags: [],
      notes: '',
      scenes: [],
      characters: [],
      hasImage: false,
      updatedAt: Date.now()
    };
    manhwaEntries.push(newEntry);
    addedEntries.push(newEntry);
    temporaryTitles.push(temporaryTitle);
  });

  if (addedEntries.length > 0) {
    saveLastEntryType(chosenType);
    // Saved and shown straight away (normal placeholder covers); the
    // thumbnails and any real titles follow in the background through
    // the polite queue.
    saveToStorage();
    addedEntries.forEach(syncEntryToSupabase);
    renderList();
    addedEntries.forEach(function (entry, i) {
      scheduleThumbnailResolve(entry);
      if (temporaryTitles[i]) {
        resolvePreviewTitleForEntry(entry.id, entry.link, temporaryTitles[i]);
      }
    });
  }

  let summaryMessage = 'Read as one link per line.\n\nAdded ' + pluralize(addedEntries.length, itemWord) + '.';
  if (skippedDuplicates.length > 0) {
    summaryMessage += ' Skipped ' + pluralize(skippedDuplicates.length, 'duplicate') + '.';
  }
  if (parsed.noLinkLines.length > 0) {
    summaryMessage += ' Skipped ' + pluralize(parsed.noLinkLines.length, 'line') + ' with no link.';
  }
  if (leftOut > 0) {
    summaryMessage += '\n\n' + pluralize(leftOut, 'link') + ' left out - only ' +
      BULK_VIDEO_LIMIT + ' can be added at once. Paste the rest again to add them.';
  }
  if (skippedDuplicates.length > 0) {
    summaryMessage += '\n\nAlready in your library:\n' + skippedDuplicates.join('\n');
  }
  if (parsed.noLinkLines.length > 0) {
    summaryMessage += '\n\nNo link found:\n' + parsed.noLinkLines.join('\n');
  }
  alert(summaryMessage);
  resetBulkAddPanel();
}

// --- Bulk Add type (whole batch) ---
// Sets the batch Type select + highlights the matching pill.
// The textarea's placeholder is the only explanation of what to paste,
// so Videos (links) gets its own; the comics one is whatever index.html
// has (it already mentions links, one per line).
const BULK_TITLES_PLACEHOLDER = bulkAddTextarea.placeholder;
const bulkAddModeHint = document.getElementById('bulkAddModeHint');

// Says how the paste will be read, as it's typed (see getBulkAddMode()).
function updateBulkAddModeHint() {
  const type = ENTRY_TYPES.includes(bulkAddTypeInput.value) ? bulkAddTypeInput.value : DEFAULT_ENTRY_TYPE;
  const text = bulkAddTextarea.value;
  if (getBulkAddMode(type, text) === 'links') {
    bulkAddModeHint.textContent = 'Reading as: one link per line (up to ' + BULK_VIDEO_LIMIT +
      '). Text before a link becomes its title.';
  } else if (text.trim() !== '') {
    bulkAddModeHint.textContent = 'Reading as: titles, one blank line between each.';
  } else {
    bulkAddModeHint.textContent = 'Paste titles (one blank line between each) or links (one per line).';
  }
}

bulkAddTextarea.addEventListener('input', updateBulkAddModeHint);
const BULK_VIDEOS_PLACEHOLDER = 'Paste video links here - one per line (up to ' +
  BULK_VIDEO_LIMIT + ' at a time). Put a title before a link to use it; ' +
  'otherwise the page\'s own title is filled in when it loads.\n\n' +
  'Example:\n' +
  'https://www.youtube.com/watch?v=...\n' +
  'My favourite video - https://example.com/video';

function applyBulkAddEntryType(type) {
  bulkAddTypeInput.value = ENTRY_TYPES.includes(type) ? type : DEFAULT_ENTRY_TYPE;
  bulkTypePillButtons.forEach(function (pill) {
    pill.classList.toggle('active', pill.dataset.type === bulkAddTypeInput.value);
  });
  bulkAddTextarea.placeholder = bulkAddTypeInput.value === 'Videos'
    ? BULK_VIDEOS_PLACEHOLDER
    : BULK_TITLES_PLACEHOLDER;
  updateBulkAddModeHint();
}

// Picking a type here is remembered as the last-used type (same
// "lastEntryType" value Add Entry uses - see saveLastEntryType()).
bulkAddTypeInput.addEventListener('change', function () {
  applyBulkAddEntryType(bulkAddTypeInput.value);
  saveLastEntryType(bulkAddTypeInput.value);
});

// Phone pills: set the real select and fire "change", exactly like the
// Add Entry form's pills do for #typeInput.
bulkTypePillButtons.forEach(function (pill) {
  pill.addEventListener('click', function () {
    bulkAddTypeInput.value = pill.dataset.type;
    bulkAddTypeInput.dispatchEvent(new Event('change'));
  });
});

// Every time the panel opens, start on the remembered type.
function openBulkAddPanel() {
  applyBulkAddEntryType(loadLastEntryType());
  bulkAddPanel.style.display = 'flex';
  bulkAddTextarea.focus();
}

applyBulkAddEntryType(loadLastEntryType());

// Show the panel, empty and ready, when "Bulk Add" is clicked.
bulkAddButton.addEventListener('click', openBulkAddPanel);

// Hides the panel and throws away whatever was pasted, without adding
// anything. Shared by "Cancel", the sheet's own "X" (see
// bulkAddSheetCloseButton below), and by closeAddEntrySheet() in the
// "Add Entry sheet" section further down this file, so there's only
// ONE place that resets this panel back to empty/hidden no matter how
// you back out of it.
//
// Removing "showing-bulk-add" here is what switches the phone sheet
// back to showing the normal Add Entry fields instead of this panel
// (see .add-entry-sheet-overlay.showing-bulk-add in style.css) - it's
// simply a no-op on laptop/tablet, where that class is never added in
// the first place.
function resetBulkAddPanel() {
  bulkAddTextarea.value = '';
  updateBulkAddModeHint();
  bulkAddPanel.style.display = 'none';
  addEntrySheetOverlay.classList.remove('showing-bulk-add');
}

bulkAddCancelButton.addEventListener('click', resetBulkAddPanel);

// The sheet-mode "X" (only ever visible on phone widths, once "Bulk
// add" has swapped this panel in as the sheet's content - see
// .bulk-add-sheet-header in style.css) does the exact same thing as
// "Cancel" above - it's just a second, familiar way back that matches
// how every other popup in this app closes.
bulkAddSheetCloseButton.addEventListener('click', resetBulkAddPanel);

bulkAddSubmitButton.addEventListener('click', function () {
  const titles = parseBulkTitles(bulkAddTextarea.value);
  const chosenStatus = bulkAddStatusInput.value;
  // One type for the whole batch (see #bulkAddTypeInput).
  const chosenType = ENTRY_TYPES.includes(bulkAddTypeInput.value) ? bulkAddTypeInput.value : DEFAULT_ENTRY_TYPE;

  // Links (always for Videos; for comics when the paste has any link) -
  // see "Bulk Add: links" above. Otherwise titles, as before.
  if (getBulkAddMode(chosenType, bulkAddTextarea.value) === 'links') {
    addBulkLinks(chosenType, chosenStatus);
    return;
  }

  if (titles.length === 0) {
    alert('Paste at least one title or link before clicking "Add All".');
    return;
  }

  // A Set is a list that automatically ignores repeat values and can
  // check "have I seen this before?" with .has(). We seed it with the
  // lowercased title of every comic already in the library, so
  // "Solo Leveling" and "solo leveling" count as the same title - the
  // duplicate check is meant to be case-insensitive.
  const existingTitlesLower = new Set(
    manhwaEntries.map(function (entry) { return entry.title.toLowerCase(); })
  );

  const addedTitles = [];
  const skippedTitles = [];
  // The actual entry objects added this batch, so each one can be
  // pushed up to Supabase once the whole batch has been saved locally.
  const addedEntries = [];

  titles.forEach(function (title) {
    const titleLower = title.toLowerCase();

    if (existingTitlesLower.has(titleLower)) {
      skippedTitles.push(title);
      return;
    }

    // New entry: same shape as a manually-added comic, just with
    // chapter/link left blank (nothing was typed for those here) and
    // an empty tags array. hasImage starts false the same as any new
    // comic - a cover photo can be added later from its detail page.
    // Type comes from the batch Type selector (chosenType above), and
    // author is '' - exactly what Add Entry gives an entry with no
    // author typed (and always for Videos).
    const newEntry = {
      id: generateComicId(),
      title: title,
      type: chosenType,
      author: '',
      chapter: '',
      volume: '',
      page: '',
      episode: '',
      link: '',
      status: chosenStatus,
      rating: null,
      tags: [],
      notes: '',
      scenes: [],
      characters: [],
      hasImage: false,
      // Same "now" stamp a normal Add gets - see touchEntry() near the
      // top of this file. Every title pasted in this same batch gets
      // its own Date.now() call, so if two happen in the exact same
      // millisecond they'll tie and just keep the order they were
      // typed in (see the sort step in renderList()) - either way,
      // the whole freshly-added batch lands above older entries.
      updatedAt: Date.now()
    };
    manhwaEntries.push(newEntry);
    addedEntries.push(newEntry);

    addedTitles.push(title);

    // Remember this title too, so if it appears a SECOND time further
    // down in the same paste, that later copy gets skipped as a
    // duplicate instead of being added twice.
    existingTitlesLower.add(titleLower);
  });

  if (addedTitles.length > 0) {
    // Remembered as the last-used type, same as after an Add Entry.
    saveLastEntryType(chosenType);
    // Save and redraw once, after the whole batch is processed -
    // there's no need to save/redraw after every single title.
    saveToStorage();
    addedEntries.forEach(syncEntryToSupabase);
    renderList();
    // Any Videos with links (Bulk Add only reads titles, so links are
    // blank and this is normally a no-op - a link added later via Edit
    // gets its thumbnail the normal way): entries are already saved
    // above; thumbnails follow in the background through the polite queue.
    addedEntries.forEach(function (entry) {
      if (entry.type === 'Videos' && entry.link) {
        scheduleThumbnailResolve(entry);
      }
    });
  }

  // Build the one summary popup: always says how many were added, and
  // only mentions the skipped section at all if something was actually
  // skipped. "\n" inside a string typed by us (not user input) is a
  // real line break - alert() displays it as a new line, same as
  // pressing Enter would.
  const itemWord = chosenType === 'Videos' ? 'video' : 'comic';
  let summaryMessage = 'Read as titles (one blank line between each).\n\nAdded ' +
    addedTitles.length + ' ' + itemWord + (addedTitles.length === 1 ? '.' : 's.');

  if (skippedTitles.length > 0) {
    summaryMessage += '\n\nSkipped (already in your library):\n' +
      skippedTitles.join('\n');
  }

  alert(summaryMessage);

  // Reset the panel so it's empty and ready next time it's opened (and,
  // on phone widths, switch the sheet back to the normal Add Entry
  // fields - see resetBulkAddPanel() above).
  resetBulkAddPanel();
});

// --- Quick Notes ---
// A Quick Note is a completely separate, much simpler kind of entry
// than a Manhwa/Other Comics/Videos comic: just a title and a block of
// freeform text - no status, no chapter/volume/page/episode, no cover
// image, no link, no tags. Despite being so much simpler, a Quick Note
// is still just one more object living inside the SAME manhwaEntries
// array as every comic (see "const manhwaEntries = []" near the top of
// this file) - it's given its own entry.type: 'Note', the same way a
// comic gets entry.type: 'Manhwa' (etc.) - rather than a second,
// separate array off on its own.
//
// That one shared array is really the whole trick behind "notes show up
// in All, AND also have their own dedicated Notes tab (phone width
// only - see TYPE_FILTER_OPTIONS above), but never show up under
// Manhwa/Other Comics/Videos": look back at the "matchesFolder" check
// inside renderList() -
//   const matchesFolder = (currentFilter === 'All')
//     || (currentFilter === 'Notes' ? entry.type === 'Note' : entry.type === currentFilter);
// - "All" always lets every entry through no matter its type, so a note
// shows up there right alongside every comic. "Notes" has its own
// explicit "entry.type === 'Note'" branch, since the tab itself is
// named "Notes" (plural) while entry.type is 'Note' (singular) - so
// only Quick Notes make it through that tab. And none of the three real
// type tabs' data-filter values ("Manhwa", "Other Comics", "Videos")
// ever equal "Note" either, so that same check quietly filters every
// note back out on any of those - with no extra checks needed there. A
// Quick Note simply doesn't fit any of those three tabs, the same way a
// Manhwa never shows up under the Videos tab.
//
// A note's card (built inside renderList() below) is handled as its own
// early, separate branch though - reusing the comic-card code as-is
// would mean constantly checking "does this field even apply to a
// note?" (a note has no entry.status - its ribbon always just says the
// fixed word "Note" instead, see below - no entry.chapter to format,
// etc.) - simpler to keep the "this is a note" and "this is a comic"
// rendering code as two clearly separate paths.
// And unlike a comic, a note doesn't open a detail PAGE at all when its
// card is clicked - see the "Quick Note popup/modal" section further
// down this file for why it gets a small popup instead, and how that's
// built differently from showDetailView()/showLibraryView() above.

// Builds the preview shown inside a note's card (never the full text -
// that's only shown once you open the note's own detail page/popup).
// "(noteText || '').trim()" covers a brand new note that was saved
// with no text typed in at all.
//
// The preview box itself (".note-preview-text" in style.css) uses
// "-webkit-line-clamp" to visually clip the text to a few lines and
// add its own "..." right where it clips - so most of the time, this
// function doesn't need to do any truncating itself, it just hands
// over the text. NOTE_SNIPPET_LENGTH is only a safety net for
// unusually long notes: without SOME cap, a note with thousands of
// characters would still get its entire text stuffed into the page
// for every single card, even though only the first few lines are
// ever visible.
const NOTE_SNIPPET_LENGTH = 280;

// --- Links inside Quick Notes ---
// A note's links are stored as plain text inside noteText (nothing about
// the data changes). These helpers find them at display time so they can
// be drawn as tappable links that open the shared Link popup.

// Only text starting with http://, https:// or www. is ever a link -
// bare domains ("example.com"), javascript:, data:, etc. stay plain text.
const NOTE_LINK_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const NOTE_LINK_TRAILING_PUNCTUATION = '.,;:!?)]}\'"';
const NOTE_LINK_MAX = 200;

// Pure helper: splits text into [{type:'text'|'link', text, url, start}]
// segments. "start" is the segment's offset in the original string (used
// to select a link in the textarea on long-press). Joining every
// segment's text always gives back the original string exactly.
function tokenizeNoteText(text) {
  const source = String(text || '');
  const segments = [];
  let cursor = 0;
  let linkCount = 0;

  function pushText(start, end) {
    if (end <= start) {
      return;
    }
    const last = segments[segments.length - 1];
    if (last && last.type === 'text') {
      last.text += source.slice(start, end);
    } else {
      segments.push({ type: 'text', text: source.slice(start, end), url: '', start: start });
    }
  }

  const pattern = new RegExp(NOTE_LINK_PATTERN.source, 'gi');
  let match;
  while ((match = pattern.exec(source)) !== null) {
    if (linkCount >= NOTE_LINK_MAX) {
      break;
    }

    let linkText = match[0];
    while (linkText.length > 0 &&
           NOTE_LINK_TRAILING_PUNCTUATION.indexOf(linkText.charAt(linkText.length - 1)) !== -1) {
      linkText = linkText.slice(0, -1);
    }

    // Nothing left after the prefix (e.g. "https://." or "www.") - not a link.
    const hasBody = /^(?:https?:\/\/|www\.)./i.test(linkText);
    const url = hasBody ? safeUrl(linkText) : '';
    if (!url) {
      continue; // left as plain text by the pushText() calls around it
    }

    const linkStart = match.index;
    pushText(cursor, linkStart);
    segments.push({ type: 'link', text: linkText, url: url, start: linkStart });
    cursor = linkStart + linkText.length;
    linkCount += 1;
  }

  pushText(cursor, source.length);
  return segments;
}

// Segments for a shelf card's preview: built from the FULL (trimmed)
// note so a link is never cut in half before it's detected, then cut at
// NOTE_SNIPPET_LENGTH visible characters. A cut-off link keeps its full
// url. Same "No content yet" / trailing "..." behavior as before.
function buildNotePreviewSegments(noteText) {
  const trimmedText = (noteText || '').trim();

  if (trimmedText === '') {
    return [{ type: 'text', text: 'No content yet', url: '', start: 0 }];
  }

  const segments = tokenizeNoteText(trimmedText);
  if (trimmedText.length <= NOTE_SNIPPET_LENGTH) {
    return segments;
  }

  const preview = [];
  let remaining = NOTE_SNIPPET_LENGTH;
  for (let i = 0; i < segments.length && remaining > 0; i++) {
    const segment = segments[i];
    if (segment.text.length <= remaining) {
      preview.push(segment);
      remaining -= segment.text.length;
    } else {
      preview.push({ type: segment.type, text: segment.text.slice(0, remaining), url: segment.url, start: segment.start });
      remaining = 0;
    }
  }

  // Matches the old ".slice(...).trim() + '...'".
  const last = preview[preview.length - 1];
  last.text = last.text.replace(/\s+$/, '');
  if (last.text === '') {
    preview.pop();
  }
  preview.push({ type: 'text', text: '...', url: '', start: -1 });
  return preview;
}

// Draws note text into container using DOM APIs only (text nodes for all
// note text - never innerHTML), so "<", "&" etc. always show literally.
// Each link becomes <span class="note-link" role="link" tabindex="0">.
// Clicking it (or Enter/Space) opens the shared Link popup above it and
// stops the click from reaching the card/note underneath.
// options:
//   preview: true   -> use buildNotePreviewSegments() (shelf cards)
//   onLinkLongPress -> function(segment); enables long-press on links
function renderNoteTextInto(container, text, options) {
  const settings = options || {};
  const segments = settings.preview ? buildNotePreviewSegments(text) : tokenizeNoteText(text);

  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }

  segments.forEach(function (segment) {
    if (segment.type !== 'link') {
      container.appendChild(document.createTextNode(segment.text));
      return;
    }

    const linkElement = document.createElement('span');
    linkElement.className = 'note-link';
    linkElement.setAttribute('role', 'link');
    linkElement.setAttribute('tabindex', '0');
    linkElement.textContent = segment.text;

    linkElement.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (isNoteLinkClickSuppressed()) {
        return;
      }
      openLinkPopupFor(linkElement, segment.url);
    });

    linkElement.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        openLinkPopupFor(linkElement, segment.url);
      }
    });

    if (typeof settings.onLinkLongPress === 'function') {
      wireNoteLinkLongPress(linkElement, segment, settings.onLinkLongPress);
    }

    container.appendChild(linkElement);
  });
}

// Long-press on a note link: hold ~500ms without moving more than 10px.
// Uses pointer events; the click that follows a long-press is swallowed
// (a short time window, so a stale flag can never eat a later tap) so
// it never opens the popup, and the native context menu is suppressed
// only while a press is active.
const NOTE_LINK_LONG_PRESS_MS = 500;
const NOTE_LINK_LONG_PRESS_MOVE_PX = 10;
const NOTE_LINK_SUPPRESS_CLICK_MS = 700;
let noteLinkSuppressClicksUntil = 0;
let noteLinkActivePress = null;

function isNoteLinkClickSuppressed() {
  return Date.now() < noteLinkSuppressClicksUntil;
}

function wireNoteLinkLongPress(linkElement, segment, onLongPress) {
  linkElement.addEventListener('pointerdown', function (event) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    // Stops compatibility mouse events (so the textarea that replaces
    // this text can't grab focus/caret from the same touch) and text
    // selection starting on the link. The click event still fires.
    event.preventDefault();
    cancelNoteLinkPress();

    const press = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      fired: false,
      onLongPress: onLongPress,
      segment: segment,
      timer: null
    };
    press.timer = setTimeout(function () {
      press.fired = true;
      noteLinkSuppressClicksUntil = Date.now() + NOTE_LINK_SUPPRESS_CLICK_MS;
      press.onLongPress(press.segment);
    }, NOTE_LINK_LONG_PRESS_MS);
    noteLinkActivePress = press;
  });

  linkElement.addEventListener('contextmenu', function (event) {
    if (noteLinkActivePress || isNoteLinkClickSuppressed()) {
      event.preventDefault();
    }
  });
}

function cancelNoteLinkPress() {
  if (noteLinkActivePress) {
    clearTimeout(noteLinkActivePress.timer);
    noteLinkActivePress = null;
  }
}

// Listened for on the document (not the link) because a long-press
// hides the reading view - and the link with it - mid-press.
document.addEventListener('pointermove', function (event) {
  const press = noteLinkActivePress;
  if (!press || press.fired || event.pointerId !== press.pointerId) {
    return;
  }
  const dx = event.clientX - press.startX;
  const dy = event.clientY - press.startY;
  if (Math.sqrt(dx * dx + dy * dy) > NOTE_LINK_LONG_PRESS_MOVE_PX) {
    cancelNoteLinkPress();
  }
});

document.addEventListener('pointerup', function (event) {
  const press = noteLinkActivePress;
  if (!press || event.pointerId !== press.pointerId) {
    return;
  }
  cancelNoteLinkPress();
  if (press.fired) {
    noteLinkSuppressClicksUntil = Date.now() + NOTE_LINK_SUPPRESS_CLICK_MS;
    // pointerup counts as a user gesture, which iOS requires before
    // it will focus a textarea / show the keyboard - so apply the
    // focus + selection once more here.
    press.onLongPress(press.segment);
  }
});

document.addEventListener('pointercancel', function (event) {
  const press = noteLinkActivePress;
  if (press && event.pointerId === press.pointerId) {
    cancelNoteLinkPress();
  }
});

// --- Add Entry sheet (phone widths only) ---
// On laptop/tablet, .form (the Add Entry fields) just sits on the page
// like it always has - none of this code changes that. On phone widths,
// style.css turns #addEntrySheetOverlay into a dimmed backdrop and
// .form into a popup "bottom sheet" sitting on top of it (see the
// "Phone-width layout: Add-entry sheet" comment in style.css for the
// full explanation), and the "+" button below is what opens it.
//
// This works by adding/removing one CSS class ("sheet-open") - it never
// sets addEntrySheetOverlay.style.display directly the way the Quick
// Note modal does. That distinction matters here: a JS-set inline style
// would apply at EVERY screen width, but this feature must only ever do
// anything on phone widths. Toggling a class instead lets style.css's
// @media (max-width: 600px) rule stay in full control - on wider
// screens, no CSS rule even looks at "sheet-open", so adding/removing
// it has no effect at all.

// "+" button: opens the sheet.
openAddEntrySheetButton.addEventListener('click', function () {
  addEntrySheetOverlay.classList.add('sheet-open');
});

// "Add my first title" (empty-library card): brings the Add Entry form
// into view and puts the cursor in the "Paste a link" box. On phone widths the
// form lives in the bottom sheet, so open that (adding "sheet-open" has
// no effect on wider screens - see above); on laptop/tablet the form is
// already on the page, so just scroll up to it.
libraryEmptyStateAddButton.addEventListener('click', function () {
  addEntrySheetOverlay.classList.add('sheet-open');
  if (!window.matchMedia('(max-width: 600px)').matches) {
    linkPasteInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  linkPasteInput.focus({ preventScroll: true });
});

// Closes the sheet completely and, via resetBulkAddPanel() (see the
// "Bulk Add" section above), makes sure it's showing the normal Add
// Entry fields again next time it's opened - rather than the Bulk Add
// view someone may have swapped to. Without that reset, #bulkAddPanel
// would also be left sitting there fixed on screen (it has its own,
// separate display: flex/none - see resetBulkAddPanel()) even after
// the dimmed backdrop behind it was gone.
function closeAddEntrySheet() {
  addEntrySheetOverlay.classList.remove('sheet-open');
  resetBulkAddPanel();
}

// "X" button inside the sheet: closes it again. Doesn't touch any of
// the typed-in field values - closing the sheet this way is exactly
// like collapsing the always-visible form back down would be, nothing
// gets cleared or saved.
addEntrySheetCloseButton.addEventListener('click', closeAddEntrySheet);

// Clicking the dimmed backdrop itself (anywhere OUTSIDE .form) also
// closes the sheet - same "event.target === the overlay itself" check
// used by the Quick Note modal below, so clicks inside the form fields
// don't accidentally close it.
addEntrySheetOverlay.addEventListener('click', function (event) {
  if (event.target === addEntrySheetOverlay) {
    closeAddEntrySheet();
  }
});

// Pressing Escape closes the sheet too, but only while it's actually
// open.
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && addEntrySheetOverlay.classList.contains('sheet-open')) {
    closeAddEntrySheet();
  }
});

// "Bulk add" link: instead of opening a whole new screen, this swaps
// the sheet's CONTENT over to the existing #bulkAddPanel (the exact
// same fields/logic the standalone "Bulk Add" button already uses on
// laptop/tablet - see the "Bulk Add" section above) by adding the
// "showing-bulk-add" class, which style.css uses to hide .form and
// style #bulkAddPanel to look like the sheet in its place (see
// .add-entry-sheet-overlay.showing-bulk-add in style.css). The sheet
// itself stays open ("sheet-open" is untouched) - only what's showing
// INSIDE it changes.
sheetBulkAddLink.addEventListener('click', function () {
  addEntrySheetOverlay.classList.add('showing-bulk-add');
  openBulkAddPanel();
});

// "Quick note" link: closes the Add Entry sheet first, then opens the
// existing Quick Note popup exactly the way #quickNotesButton already
// does (see openQuickNoteModal() in the "Quick Note popup/modal"
// section below) - reused completely as-is, nothing about it changes
// here.
sheetQuickNoteLink.addEventListener('click', function () {
  closeAddEntrySheet();
  openQuickNoteModal(null);
});

// --- Quick Note popup/modal ---
// Everywhere else in this app, "opening" something (a comic's detail
// page) means hiding #libraryView and showing #detailView in its place
// - see showDetailView()/showLibraryView() above. That works great for
// a comic, which has a LOT to show (cover, status, tags, scenes,
// characters...), but it's overkill for a Quick Note, which is just two
// fields. So instead, a Quick Note opens in a MODAL: a small popup box
// (#quickNoteModal) that floats on top of the page inside a dimmed,
// full-screen backdrop (#quickNoteModalOverlay) - see the big comment
// above that div in index.html for exactly how "float on top" is done
// with plain CSS (position: fixed + z-index), and why that means
// whatever page was showing underneath (the shelf, or even a comic's
// own detail page) is still sitting there untouched the whole time.
// Opening/closing this modal NEVER touches #libraryView or #detailView
// at all - it's a layer that sits above both, not a third "page".
//
// null while the modal is being used to CREATE a brand new note.
// Holds that note's own entry object (the real one from manhwaEntries,
// not a copy - same pattern as currentDetailEntry above) while the
// modal is instead open to EDIT an existing one. Save/Delete below both
// check this variable to know which of the two jobs they're doing.
let editingQuickNoteEntry = null;

// --- Quick Note window: size, page lock, on-screen keyboard ---
// Matches the phone breakpoint in style.css. On phones the text area
// just fills the window (CSS), so none of the auto-grow below applies.
const quickNotePhoneQuery = window.matchMedia('(max-width: 600px)');

// One height (e.g. "512px") shared by the textarea AND the reading
// view, so both modes are always exactly the same size.
let quickNoteBodyHeight = '';
// True once the user drags the textarea's resize handle: from then on
// their height wins over auto-grow until the popup is opened again.
let quickNoteUserResized = false;
let quickNoteHeightAtPointerDown = '';

function isQuickNoteOpen() {
  return quickNoteModalOverlay.style.display !== 'none';
}

function applyQuickNoteBodyHeight(height) {
  quickNoteModalTextInput.style.height = height;
  quickNoteModalReadView.style.height = height;
}

// Desktop/tablet: grow with the note's content, never below 55vh and
// never above 80vh (after that it scrolls inside). The visible box is
// measured by briefly setting its height to 0 - scrollHeight then
// reports the full content height. overflow is hidden while measuring
// so a temporary scrollbar can't change the line wrapping. All of
// this happens in one go, so nothing flickers on screen.
function sizeQuickNoteBody() {
  if (quickNotePhoneQuery.matches) {
    quickNoteBodyHeight = '';
    applyQuickNoteBodyHeight('');
    return;
  }
  if (quickNoteUserResized) {
    applyQuickNoteBodyHeight(quickNoteBodyHeight);
    return;
  }
  const box = isQuickNoteReading() ? quickNoteModalReadView : quickNoteModalTextInput;
  const scrollTop = box.scrollTop;
  box.style.overflowY = 'hidden';
  box.style.height = '0px';
  const contentHeight = box.scrollHeight;
  box.style.overflowY = '';
  const vh = window.innerHeight / 100;
  const clamped = Math.min(Math.max(contentHeight, 55 * vh), 80 * vh);
  quickNoteBodyHeight = Math.round(clamped) + 'px';
  applyQuickNoteBodyHeight(quickNoteBodyHeight);
  box.scrollTop = scrollTop;
}

quickNoteModalTextInput.addEventListener('input', sizeQuickNoteBody);

// Spotting a manual resize: the browser's drag handle writes a new
// inline height on the textarea, so compare it before/after a press.
quickNoteModalTextInput.addEventListener('pointerdown', function () {
  quickNoteHeightAtPointerDown = quickNoteModalTextInput.style.height;
});
window.addEventListener('pointerup', function () {
  if (!isQuickNoteOpen() || quickNotePhoneQuery.matches) {
    return;
  }
  const height = quickNoteModalTextInput.style.height;
  if (height && height !== quickNoteHeightAtPointerDown && height !== quickNoteBodyHeight) {
    quickNoteUserResized = true;
    quickNoteBodyHeight = height;
    applyQuickNoteBodyHeight(height);
  }
});

// Window resized or crossed the phone breakpoint: re-fit.
window.addEventListener('resize', function () {
  if (isQuickNoteOpen()) {
    sizeQuickNoteBody();
  }
});
quickNotePhoneQuery.addEventListener('change', function () {
  if (isQuickNoteOpen()) {
    updateQuickNoteViewport();
    sizeQuickNoteBody();
  }
});

// Page lock. position: fixed on body (class in style.css) is what
// actually stops scrolling on iOS Safari too; "top: -scrollY" keeps
// the page visually where it was. Two small corrections:
//  - "right" leaves room for the desktop scrollbar that disappears,
//    so the centered page doesn't slide sideways;
//  - an in-flow element is measured before/after, and any vertical
//    shift (e.g. a first child's margin no longer collapsing through
//    body) is cancelled out, so nothing moves behind the dim backdrop.
// Calling it twice is harmless; closing scrolls back to the saved spot.
let quickNoteSavedScrollY = null;

function lockPageScrollForQuickNote() {
  if (quickNoteSavedScrollY !== null) {
    return;
  }
  const body = document.body;
  const scrollY = window.scrollY;
  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
  const reference = Array.prototype.find.call(body.children, function (element) {
    return element !== quickNoteModalOverlay &&
      element.getClientRects().length > 0 &&
      getComputedStyle(element).position !== 'fixed';
  });
  const topBefore = reference ? reference.getBoundingClientRect().top : 0;

  quickNoteSavedScrollY = scrollY;
  body.style.top = -scrollY + 'px';
  body.style.right = scrollbarWidth > 0 ? scrollbarWidth + 'px' : '';
  body.classList.add('quick-note-scroll-lock');

  if (reference) {
    const shift = reference.getBoundingClientRect().top - topBefore;
    if (shift !== 0) {
      body.style.top = (-scrollY - shift) + 'px';
    }
  }
}

function unlockPageScrollForQuickNote() {
  if (quickNoteSavedScrollY === null) {
    return;
  }
  const scrollY = quickNoteSavedScrollY;
  quickNoteSavedScrollY = null;
  document.body.classList.remove('quick-note-scroll-lock');
  document.body.style.top = '';
  document.body.style.right = '';
  window.scrollTo(0, scrollY);
}

// On-screen keyboard (phones). The keyboard covers the bottom of the
// screen without shrinking position: fixed elements on iOS, so the
// overlay is pinned to the VISUAL viewport (the part still showing)
// through two CSS variables - the window then shrinks to sit above
// the keyboard, the text area takes the smaller height, and Save stays
// reachable. Cleared when closed or on wider screens, where the CSS
// falls back to the full screen.
function updateQuickNoteViewport() {
  const viewport = window.visualViewport;
  const style = quickNoteModalOverlay.style;
  if (!viewport || !isQuickNoteOpen() || !quickNotePhoneQuery.matches) {
    style.removeProperty('--qn-viewport-top');
    style.removeProperty('--qn-viewport-height');
    return;
  }
  style.setProperty('--qn-viewport-top', viewport.offsetTop + 'px');
  style.setProperty('--qn-viewport-height', viewport.height + 'px');
  // Only when the visible height actually changed (keyboard opened or
  // closed), so this never fights the user scrolling the note.
  if (viewport.height !== quickNoteLastViewportHeight) {
    quickNoteLastViewportHeight = viewport.height;
    keepQuickNoteCaretVisible();
  }
}
let quickNoteLastViewportHeight = 0;

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateQuickNoteViewport);
  window.visualViewport.addEventListener('scroll', updateQuickNoteViewport);
}

// After the text area shrinks (keyboard opening) the caret can end up
// below its visible part. Browsers don't expose the caret's position,
// so an invisible copy of the text up to the caret (same width and
// text metrics, see .quick-note-caret-mirror in style.css) tells us
// how far down it is; then the textarea is scrolled just enough to
// show that line. textContent only - never innerHTML.
let quickNoteCaretMirror = null;

function keepQuickNoteCaretVisible() {
  const textarea = quickNoteModalTextInput;
  if (document.activeElement !== textarea || isQuickNoteReading()) {
    return;
  }
  if (!quickNoteCaretMirror) {
    quickNoteCaretMirror = document.createElement('div');
    quickNoteCaretMirror.className = 'quick-note-caret-mirror';
    quickNoteCaretMirror.setAttribute('aria-hidden', 'true');
    quickNoteModalOverlay.appendChild(quickNoteCaretMirror);
  }
  const computed = getComputedStyle(textarea);
  const paddingTop = parseFloat(computed.paddingTop) || 0;
  const paddingBottom = parseFloat(computed.paddingBottom) || 0;
  const lineHeight = parseFloat(computed.lineHeight) || 24;

  quickNoteCaretMirror.style.width = textarea.clientWidth + 'px';
  // The zero-width space gives a trailing newline a line of its own.
  quickNoteCaretMirror.textContent = textarea.value.slice(0, textarea.selectionEnd) + '​';

  const caretBottom = quickNoteCaretMirror.offsetHeight - paddingBottom;
  const caretTop = caretBottom - lineHeight;
  if (caretTop - paddingTop < textarea.scrollTop) {
    textarea.scrollTop = Math.max(0, caretTop - paddingTop);
  } else if (caretBottom + paddingBottom > textarea.scrollTop + textarea.clientHeight) {
    textarea.scrollTop = caretBottom + paddingBottom - textarea.clientHeight;
  }
}

// Phones only: the keyboard is still sliding in at focus time. The
// visualViewport resize above handles most browsers; this covers ones
// that don't fire it. (Not on desktop, where there's no keyboard to
// hide the caret and scrolling on focus would just make the text jump.)
quickNoteModalTextInput.addEventListener('focus', function () {
  if (quickNotePhoneQuery.matches) {
    setTimeout(keepQuickNoteCaretVisible, 300);
  }
});

// Shows the popup. Pass an existing note's entry object to edit it
// (its title/text get loaded into the fields, and the Delete button
// appears); pass null (or nothing) to open the popup empty, ready to
// create a brand new note instead.
function openQuickNoteModal(entry) {
  editingQuickNoteEntry = entry || null;

  quickNoteModalTitleInput.value = entry ? entry.title : '';
  quickNoteModalTextInput.value = entry ? entry.noteText : '';

  // There's nothing to delete yet when creating a brand new note, so
  // the button is only shown once we're editing a note that already
  // exists.
  quickNoteModalDeleteButton.style.display = entry ? '' : 'none';

  // New notes start in editing mode. An existing note opens in reading
  // mode only if it has at least one link - otherwise editing, as before.
  const hasLink = !!entry && tokenizeNoteText(entry.noteText).some(function (segment) {
    return segment.type === 'link';
  });
  setQuickNoteMode(hasLink ? 'read' : 'edit');

  // Freeze the page behind first (remembers its scroll position), then
  // show the popup and size it - sizing has to wait until it's visible,
  // since a hidden element has no height to measure. Each note starts
  // with the auto-grow height and scrolled to the top.
  lockPageScrollForQuickNote();
  quickNoteModalOverlay.style.display = 'flex';
  quickNoteUserResized = false;
  updateQuickNoteViewport();
  sizeQuickNoteBody();
  quickNoteModalTextInput.scrollTop = 0;
  quickNoteModalReadView.scrollTop = 0;
  if (hasLink) {
    // Focus stays inside the dialog without popping up a phone keyboard.
    quickNoteModalEditButton.focus({ preventScroll: true });
  } else {
    quickNoteModalTitleInput.focus();
  }
}

// --- Quick Note reading/editing modes ---
// The textarea is ALWAYS the one source of truth for the note's text
// (Save reads it exactly as before). Reading mode just hides it and
// shows #quickNoteModalReadView, freshly drawn from the textarea's
// current value - so switching modes can never lose unsaved typing.
function setQuickNoteMode(mode) {
  // Both boxes share one height and identical text metrics (see
  // "Quick Note window size" in style.css), so carrying the scroll
  // offset across keeps the same lines in the same place - switching
  // modes doesn't move the text or resize the window.
  const outgoing = isQuickNoteReading() ? quickNoteModalReadView : quickNoteModalTextInput;
  const scrollTop = outgoing.scrollTop;
  if (mode === 'read') {
    renderNoteTextInto(quickNoteModalReadView, quickNoteModalTextInput.value, {
      onLinkLongPress: selectNoteLinkInEditor
    });
    quickNoteModalTextInput.style.display = 'none';
    quickNoteModalReadView.style.display = '';
    quickNoteModalEditButton.style.display = '';
    quickNoteModalReadView.scrollTop = scrollTop;
  } else {
    quickNoteModalTextInput.style.display = '';
    quickNoteModalReadView.style.display = 'none';
    quickNoteModalEditButton.style.display = 'none';
    quickNoteModalTextInput.scrollTop = scrollTop;
  }
}

function isQuickNoteReading() {
  return quickNoteModalReadView.style.display !== 'none';
}

// Switches to editing mode, focuses the textarea, and selects
// [start, end) - offsets in the full text, taken from the tokenizer.
// Re-applied in a frame and a short timeout because some mobile
// browsers reset the selection right after focusing.
function editQuickNoteWithSelection(start, end) {
  if (isQuickNoteReading()) {
    setQuickNoteMode('edit');
  }
  function applySelection() {
    quickNoteModalTextInput.focus({ preventScroll: true });
    quickNoteModalTextInput.setSelectionRange(start, end);
  }
  applySelection();
  requestAnimationFrame(applySelection);
  setTimeout(applySelection, 80);
}

// Long-press on a link in reading mode: edit with exactly that link
// selected, so Backspace/Delete removes it.
function selectNoteLinkInEditor(segment) {
  editQuickNoteWithSelection(segment.start, segment.start + segment.text.length);
}

function editQuickNoteAtEnd() {
  const end = quickNoteModalTextInput.value.length;
  editQuickNoteWithSelection(end, end);
}

// Tapping non-link text in reading mode switches to editing (links stop
// their own clicks, so this only sees taps elsewhere in the text).
quickNoteModalReadView.addEventListener('click', function () {
  if (isNoteLinkClickSuppressed()) {
    return;
  }
  editQuickNoteAtEnd();
});

quickNoteModalEditButton.addEventListener('click', editQuickNoteAtEnd);

// Hides the popup again without saving anything - used by the "X"
// button, clicking the dimmed backdrop, and pressing Escape below, plus
// after a successful Save/Delete. Clearing editingQuickNoteEntry isn't
// strictly required (openQuickNoteModal() always sets it fresh before
// the popup is shown again), but doing it here means there's no stray
// reference to an old note left sitting around while the popup is
// closed.
function closeQuickNoteModal() {
  quickNoteModalOverlay.style.display = 'none';
  updateQuickNoteViewport();
  unlockPageScrollForQuickNote();
  editingQuickNoteEntry = null;
  // A link popup opened from this note's text shouldn't outlive it
  // (e.g. closing with Escape, which isn't a click).
  closeLinkPopup();
  cancelNoteLinkPress();
}

// "Quick Notes" button in the Add-entry row: opens the popup empty, for
// creating a brand new note.
quickNotesButton.addEventListener('click', function () {
  openQuickNoteModal(null);
});

// The "X" button inside the popup just closes it - same as Cancel ever
// did, nothing typed gets saved unless "Save Note" below was clicked.
quickNoteModalCloseButton.addEventListener('click', closeQuickNoteModal);

// Clicking the dimmed backdrop itself (anywhere OUTSIDE the small white
// box) also closes the popup - a common modal convention. The "event.
// target === quickNoteModalOverlay" check is what makes this only fire
// for the backdrop: a click that started inside #quickNoteModal (the
// title input, the textarea, a button) still counts as a click "on"
// the overlay because of how clicks bubble up through the page, but
// its event.target is whichever inner element was actually clicked,
// not the overlay itself - so clicking inside the box never accidentally
// closes it.
quickNoteModalOverlay.addEventListener('click', function (event) {
  if (event.target === quickNoteModalOverlay) {
    closeQuickNoteModal();
  }
});

// Pressing Escape closes the popup too, but only while it's actually
// open - without the display check, this would also fire (harmlessly,
// but pointlessly) on every Escape press anywhere else in the app.
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && quickNoteModalOverlay.style.display !== 'none') {
    closeQuickNoteModal();
  }
});

// "Save Note" button: does one of two different things depending on
// editingQuickNoteEntry, which is exactly what openQuickNoteModal() set
// a moment ago -
//   - null: this is a brand new note, so ADD a new entry to
//     manhwaEntries (the same shared array every comic lives in too -
//     see the big comment further up this section for why that's what
//     makes a note show up in the All tab for free, with no separate
//     "Notes" tab needed).
//   - an existing entry: UPDATE that entry's own title/noteText in
//     place instead of creating a second one.
// Either way, a title is the only required field - the text itself is
// allowed to be blank (e.g. a note you're planning to fill in later).
quickNoteModalSaveButton.addEventListener('click', function () {
  const title = quickNoteModalTitleInput.value.trim();

  if (title === '') {
    alert('Please enter a title before saving this note.');
    return;
  }

  let savedNote;
  if (editingQuickNoteEntry === null) {
    savedNote = {
      id: generateComicId(),
      title: title,
      type: 'Note',
      noteText: quickNoteModalTextInput.value,
      // Stamped as "now" so this note sorts to the top of "All" -
      // see touchEntry() and renderList()'s sort step.
      updatedAt: Date.now()
    };
    manhwaEntries.push(savedNote);
  } else {
    savedNote = editingQuickNoteEntry;
    savedNote.title = title;
    savedNote.noteText = quickNoteModalTextInput.value;
    touchEntry(savedNote);
  }

  saveToStorage();
  syncEntryToSupabase(savedNote);
  renderList();
  closeQuickNoteModal();
});

// "Delete Note" button: only ever visible while editing an existing
// note (see openQuickNoteModal() above), so editingQuickNoteEntry is
// guaranteed to be a real entry here, never null. Removes it from
// manhwaEntries entirely (same .indexOf() + .splice() pattern
// buildEntryActions() uses to delete a whole comic). The shared
// "Delete this note?" popup guards this since - unlike deleting a comic from the shelf, which is
// one click away either way - there's no separate "Edit" step here that
// could have warned you first; Delete is the very first button in this
// popup that changes anything.
quickNoteModalDeleteButton.addEventListener('click', function () {
  // Shared "Delete this note?" popup (see openDeleteNoteConfirm()); it
  // sits above this one. The delete below runs only on its Delete.
  openDeleteNoteConfirm(editingQuickNoteEntry, quickNoteModalDeleteButton, function () {
    // The note popup may have been closed, or the note swapped/removed
    // by a sync, while the confirmation was up.
    if (!editingQuickNoteEntry || manhwaEntries.indexOf(editingQuickNoteEntry) === -1) {
      return;
    }
    const indexToRemove = manhwaEntries.indexOf(editingQuickNoteEntry);
    manhwaEntries.splice(indexToRemove, 1);
    saveToStorage();
    deleteEntryFromSupabase(editingQuickNoteEntry.id);
    removeEntryFromAllLists(editingQuickNoteEntry.id);
    renderList();
    closeQuickNoteModal();
  });
});

// Switches the active Type tab to filterValue (e.g. "Videos" or
// "Characters"), updates every bit of UI that depends on it, and
// re-renders the shelf. Pulled out into its own function so both the
// real filter tabs AND the phone Type pill's menu options (see
// buildTypeFilterDropdownMenu() below) can share this one copy of the
// logic instead of repeating it.
function selectTypeFilter(filterValue) {
  saveDetailNotes(false);
  currentFilter = filterValue;

  // Move the "active" highlight: strip it from every tab, then add it
  // back only to whichever one matches filterValue. This still works
  // correctly even when filterValue came from a phone pill option
  // instead of a real tab click, since it just compares data-filter
  // values - it doesn't care who triggered the change.
  filterTabs.forEach(function (t) {
    t.classList.toggle('active', t.dataset.filter === filterValue);
  });

  // "characters-tab-active" on <body> is what style.css's
  // "body.characters-tab-active .zoom-controls, .search-bar" rule
  // keys off of, to hide the Card Size slider AND the search bar
  // whenever this tab is the one selected (neither one applies to a
  // combined list of characters) - same idea as "private-mode"
  // further down this file hiding the zoom slider for Private mode.
  document.body.classList.toggle('characters-tab-active', currentFilter === 'Characters');

  // Same idea for the Lists tab (see "body.lists-tab-active" in
  // style.css). Also always start the Lists tab on its overview.
  document.body.classList.toggle('lists-tab-active', currentFilter === 'Lists');
  currentOpenListId = null;
  listBeingRenamedId = null;

  // Close both status dropdowns (if either happened to be open) and
  // redraw #statusFilterRow/#phoneStatusDropdown so they show/hide
  // themselves correctly and reflect THIS newly-active tab's own
  // remembered status filter, not whichever tab was active a moment
  // ago - see the big comment above typeStatusFilters for why every
  // type tab keeps its own separate filter instead of sharing one.
  closeStatusDropdown();
  closePhoneStatusDropdown();
  updateStatusFilterRowUI();

  // Keep the phone Type pill's own label in sync too.
  updateTypeFilterDropdownUI();

  // Redraw the shelf using the new filter
  renderList();
}

// Wire up each filter tab. forEach loops over the NodeList of
// buttons and gives each one its own click listener.
filterTabs.forEach(function (tab) {
  tab.addEventListener('click', function () {
    // The button's data-filter attribute (e.g. data-filter="Videos")
    // tells us which type to filter by. tab.dataset.filter reads it.
    selectTypeFilter(tab.dataset.filter);
  });
});

// Updates the phone Type pill's label to match currentFilter. Only
// updates it for the four real TYPE_FILTER_OPTIONS values though -
// while "Characters" is active (reached via the star button, not this
// pill - see buildTypeFilterDropdownMenu() below), the pill just keeps
// showing whichever real type was last selected, the same way the
// phone status pill keeps remembering its last status while "All" is
// active (see typeStatusFilters above for that same idea).
function updateTypeFilterDropdownUI() {
  if (TYPE_FILTER_OPTIONS.includes(currentFilter)) {
    typeFilterDropdownLabel.textContent = currentFilter;
  }
}

// Closes the phone Type pill's own menu (if it's open). Same idea as
// closeStatusDropdown()/closePhoneStatusDropdown() above.
function closeTypeFilterDropdown() {
  typeFilterDropdownMenu.style.display = 'none';
  typeFilterDropdownButton.setAttribute('aria-expanded', 'false');
}

// Builds the list of choices inside the phone Type pill's menu, one
// button per entry in TYPE_FILTER_OPTIONS (All/Manhwa/Other Comics/
// Videos/Notes) - the same choices the real tabs offer, plus the
// phone-only "Notes" option tacked onto the end. Picking one just
// calls selectTypeFilter(), exactly like clicking the real tab would.
function buildTypeFilterDropdownMenu() {
  TYPE_FILTER_OPTIONS.forEach(function (type) {
    const optionButton = document.createElement('button');
    optionButton.type = 'button';
    optionButton.className = 'status-dropdown-option';
    optionButton.textContent = type;
    optionButton.addEventListener('click', function () {
      selectTypeFilter(type);
      closeTypeFilterDropdown();
    });
    typeFilterDropdownMenu.appendChild(optionButton);
  });
}

// Clicking "All" switches the active type tab's own filter state to
// 'All' (see typeStatusFilters above) - it only ever touches
// typeStatusFilters[currentFilter], so it can never affect any other
// type tab's own filter.
statusAllButton.addEventListener('click', selectStatusAll);

// Clicking the dropdown button just toggles the menu open/closed - it
// doesn't change the filter itself. Picking one of the options inside
// the menu (built in buildStatusDropdownMenu() above) is what actually
// changes the filter.
statusDropdownButton.addEventListener('click', function () {
  const isCurrentlyOpen = statusDropdownMenu.style.display !== 'none';

  if (isCurrentlyOpen) {
    closeStatusDropdown();
  } else {
    statusDropdownMenu.style.display = 'flex';
    statusDropdownButton.setAttribute('aria-expanded', 'true');
  }
});

// The phone status pill and phone Type pill work exactly the same way
// as statusDropdownButton just above - toggle their own menu open/
// closed, without changing any filter themselves.
phoneStatusDropdownButton.addEventListener('click', function () {
  const isCurrentlyOpen = phoneStatusDropdownMenu.style.display !== 'none';

  if (isCurrentlyOpen) {
    closePhoneStatusDropdown();
  } else {
    phoneStatusDropdownMenu.style.display = 'flex';
    phoneStatusDropdownButton.setAttribute('aria-expanded', 'true');
  }
});

typeFilterDropdownButton.addEventListener('click', function () {
  const isCurrentlyOpen = typeFilterDropdownMenu.style.display !== 'none';

  if (isCurrentlyOpen) {
    closeTypeFilterDropdown();
  } else {
    typeFilterDropdownMenu.style.display = 'flex';
    typeFilterDropdownButton.setAttribute('aria-expanded', 'true');
  }
});

// Clicking anywhere outside a dropdown (its button or its menu) closes
// that menu if it's open - the standard "click elsewhere to dismiss"
// behavior expected of any dropdown. Each *Dropdown.contains() check
// covers clicks on EITHER the button or the menu inside it, since both
// live inside that one wrapping div (see index.html).
document.addEventListener('click', function (event) {
  if (!statusDropdown.contains(event.target)) {
    closeStatusDropdown();
  }
  if (!phoneStatusDropdown.contains(event.target)) {
    closePhoneStatusDropdown();
  }
  if (!typeFilterDropdown.contains(event.target)) {
    closeTypeFilterDropdown();
  }
});

buildStatusDropdownMenu();
buildPhoneStatusDropdownMenu();
buildTypeFilterDropdownMenu();

// --- Search bar ---
// One text input filters the shelf live, combined with whichever
// folder tab is active (see the "matchesFolder"/"titleMatches"/
// "tagsMatch" checks inside renderList() above for the actual
// matching logic - this section is just wiring up the box itself).

// Fires on every keystroke (not just when you press Enter), which is
// what makes the shelf filter live as you type instead of waiting for
// a submit action.
searchInput.addEventListener('input', function () {
  // .trim() drops accidental leading/trailing spaces (so " isekai "
  // still matches), .toLowerCase() is what makes the search
  // case-insensitive - both sides of every comparison in renderList()
  // are lowercased, so "Isekai" typed here still matches a tag saved
  // as "isekai".
  currentSearchTerm = searchInput.value.trim().toLowerCase();

  // Only show the (x) clear button once there's actually something to
  // clear. 'flex' matches the display value .clear-search-button uses
  // once visible (see style.css) - it has to be a real value here,
  // not '', since '' would just fall back to the CSS default of "none".
  clearSearchButton.style.display = (currentSearchTerm === '') ? 'none' : 'flex';

  // Redraw the shelf so it reflects the new search term immediately.
  renderList();
});

// Clicking the (x) resets the box back to showing everything, without
// having to select-all-and-delete by hand.
clearSearchButton.addEventListener('click', function () {
  searchInput.value = '';
  currentSearchTerm = '';
  clearSearchButton.style.display = 'none';
  renderList();

  // Send focus back to the box so you can immediately start typing a
  // new search instead of having to click into it again.
  searchInput.focus();
});

// --- Privacy toggle ---
// One checkbox (styled as a slider switch in style.css) controls the
// whole shelf's display mode. Unchecked = Cover mode, checked =
// Private mode. On every change we: (1) update displayMode so
// renderList() knows which way to draw each entry, (2) add/remove
// the "private-mode" class on <body>, which is what the CSS rules for
// hiding the zoom controls and switching #manhwaList to a single
// column of rows key off of, and (3) redraw the shelf.
privacyToggleInput.addEventListener('change', function () {
  displayMode = privacyToggleInput.checked ? 'private' : 'cover';
  document.body.classList.toggle('private-mode', displayMode === 'private');
  renderList();
  if (detailView.style.display === 'block' && currentDetailEntry) {
    applyDetailThumbnail(currentDetailEntry);
  }
});

// --- Zoom controls ---
// The slider and the +/- buttons all do the exact same thing under the
// hood: change one CSS custom property, --card-scale, that lives on
// #manhwaList. Every card size in style.css (font sizes, padding, gaps,
// icon widths, the status ribbon, all of it) is written as
// "calc(<original size> * var(--card-scale))" instead of a plain
// number - so setting --card-scale to, say, 0.6 shrinks EVERY one of
// those sizes to 60% of normal, all at once, in the same proportion.
// That's the whole trick: nothing on the card is hidden, removed, or
// swapped for a simpler version at small sizes - it's the exact same
// card, just drawn smaller (or bigger).

// Starting Card Size when this device has no saved choice yet. Phone
// = the same "(max-width: 600px)" breakpoint used below and in
// style.css. A saved value (localStorage, per device) always wins.
const CARD_SIZE_DEFAULT_DESKTOP = 1;
const CARD_SIZE_DEFAULT_PHONE = 0.6;
const CARD_SIZE_STORAGE_KEY = 'cardSizePercent';

// How far the slider (and the +/- buttons) are allowed to go, and how
// much one +/- click changes the zoom by. These match the min/max/step
// already set on the <input type="range"> in index.html. They're "let"
// instead of "const" because the phone-width block further down
// overrides them with a narrower range.
let ZOOM_MIN = 0.6;
let ZOOM_MAX = 1.8;
let ZOOM_STEP = 0.1;

// Applies a new zoom level: clamps it to the allowed range, writes it
// onto the --card-scale CSS variable (which is what actually resizes
// the cards, purely through CSS - no re-rendering needed), and keeps
// the slider position and the "100%" text in sync with it.
function setCardScale(scale) {
  const clampedScale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale));

  manhwaList.style.setProperty('--card-scale', clampedScale);
  zoomSlider.value = clampedScale;
  zoomValueLabel.textContent = Math.round(clampedScale * 100) + '%';
  return clampedScale;
}

// Saves the user's choice as a whole percent (e.g. "60") so float
// noise from repeated +/- steps never ends up in storage. Only called
// from user actions, never from the startup default, so an untouched
// device keeps following the default.
function saveCardScale(scale) {
  try {
    localStorage.setItem(CARD_SIZE_STORAGE_KEY, String(Math.round(scale * 100)));
  } catch (error) {
    // Storage unavailable (private browsing, etc.): the setting still
    // works for this visit, it just won't be remembered.
  }
}

// Returns the saved scale clamped to the current slider range, or the
// default for this screen size if nothing valid is saved.
function loadSavedCardScale(defaultScale) {
  try {
    const saved = localStorage.getItem(CARD_SIZE_STORAGE_KEY);
    const percent = saved === null || saved.trim() === '' ? NaN : Number(saved);
    if (!Number.isFinite(percent)) return defaultScale;
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, percent / 100));
  } catch (error) {
    return defaultScale;
  }
}

// Dragging the slider fires "input" continuously as it moves (not just
// once when released), which is what makes the cards resize live.
zoomSlider.addEventListener('input', function () {
  saveCardScale(setCardScale(parseFloat(zoomSlider.value)));
});

zoomInButton.addEventListener('click', function () {
  saveCardScale(setCardScale(parseFloat(zoomSlider.value) + ZOOM_STEP));
});

zoomOutButton.addEventListener('click', function () {
  saveCardScale(setCardScale(parseFloat(zoomSlider.value) - ZOOM_STEP));
});

// Starting zoom: the saved value if this device has one, otherwise
// CARD_SIZE_DEFAULT_DESKTOP (100%) or, on phone widths,
// CARD_SIZE_DEFAULT_PHONE (60%). This runs before the first
// renderList(), so cards never flash at one size and then jump.
// "(max-width: 600px)" is the same phone-width breakpoint used by the
// @media rule in style.css, so this switches at the same screen size
// as the rest of the phone layout.
const isPhoneWidth = window.matchMedia('(max-width: 600px)').matches;

// On phone widths, the slider gets its own, narrower range: 60%-100%
// in 5% steps (instead of the desktop range of 60%-180% in 10% steps).
// Cards can't usefully get bigger than 100% on a narrow phone screen,
// and smaller steps make fine-tuning easier on a small slider. This
// updates both the JS constants (used by the +/- buttons and the
// clamp in setCardScale) and the <input> attributes (used by the
// browser when you drag the slider itself), so they stay in sync.
if (isPhoneWidth) {
  ZOOM_MIN = 0.6;
  ZOOM_MAX = 1;
  ZOOM_STEP = 0.05;
  zoomSlider.min = ZOOM_MIN;
  zoomSlider.max = ZOOM_MAX;
  zoomSlider.step = ZOOM_STEP;
}

// Runs after the phone-range override above so a saved value is
// clamped to the range this screen actually uses.
setCardScale(loadSavedCardScale(isPhoneWidth ? CARD_SIZE_DEFAULT_PHONE : CARD_SIZE_DEFAULT_DESKTOP));

// --- Cover dimming ---
// Lowers the brightness and saturation of cover pictures (shelf and
// open-list card covers, their video thumbnails, and Lists collage
// covers - never the detail page). It only sets two CSS variables plus
// a "cover-dimming" class on <html>; style.css applies the filter to
// the picture layers only. 0% removes the class, so no filter at all.
// Saved per device in localStorage. This runs before the first
// renderList() below, so covers never appear at full brightness first.
const COVER_DIMMING_STORAGE_KEY = 'coverDimming';
const COVER_DIMMING_DEFAULT = 25;
const COVER_DIMMING_MAX = 60;
const coverDimmingSlider = document.getElementById('coverDimmingSlider');
const coverDimmingValueLabel = document.getElementById('coverDimmingValueLabel');

// percent: 0-60. brightness = 1 - value, saturation = 1 - value * 0.5.
function setCoverDimming(percent) {
  const clamped = Math.min(COVER_DIMMING_MAX, Math.max(0, Math.round(percent)));
  const value = clamped / 100;
  const root = document.documentElement;
  root.style.setProperty('--cover-brightness', String(1 - value));
  root.style.setProperty('--cover-saturation', String(1 - value * 0.5));
  root.classList.toggle('cover-dimming', clamped > 0);
  coverDimmingSlider.value = clamped;
  coverDimmingValueLabel.textContent = clamped + '%';
  return clamped;
}

function loadSavedCoverDimming() {
  try {
    const saved = localStorage.getItem(COVER_DIMMING_STORAGE_KEY);
    const parsed = saved === null ? NaN : Number(saved);
    return Number.isFinite(parsed) ? parsed : COVER_DIMMING_DEFAULT;
  } catch (error) {
    return COVER_DIMMING_DEFAULT;
  }
}

coverDimmingSlider.addEventListener('input', function () {
  const applied = setCoverDimming(parseFloat(coverDimmingSlider.value));
  try {
    localStorage.setItem(COVER_DIMMING_STORAGE_KEY, String(applied));
  } catch (error) {
    // Storage unavailable (private browsing, etc.): the setting still
    // works for this visit, it just won't be remembered.
  }
});

setCoverDimming(loadSavedCoverDimming());

// --- Link popup ---
// Every link in the app (the compact card view, the Private list view,
// and the full URL on the detail page) used to be a plain <a href="...">
// that opened the moment you clicked it. Now clicking one of those
// links instead pops open #linkPopup (see index.html) right above it,
// with two buttons: "Open" (does what clicking used to do) and "Copy"
// (copies the link's URL to the clipboard).
//
// All three places share ONE small function, wireLinkPopup(), instead
// of each one having to build its own popup logic. That function
// doesn't need to be told the URL directly - it just reads it straight
// off the link's own href attribute at the moment you click, using
// linkElement.getAttribute('href'). That's the same string
// showDetailView(), buildPrivateRow(), etc. already put there, so
// there's nothing to keep in sync - wire the link once, and whatever
// URL it happens to be pointing at NOW is what the popup will use.

// Remembers which link the popup is currently open for, so the "Open"
// and "Copy" buttons (wired up once, below) know which URL to act on.
// '' means "the popup is closed" - see closeLinkPopup().
let linkPopupUrl = '';

// The Copy button briefly shows "Copied!" after a successful copy (see
// linkPopupCopyButton's click handler below), then changes back. This
// remembers that pending "change it back" timer so a second Copy click
// (or the popup closing) can cancel a leftover one instead of two
// timers stepping on each other.
let linkPopupCopyResetTimeout = null;

// Moves #linkPopup above linkElement and shows it, remembering url as
// the one "Open"/"Copy" should act on. getBoundingClientRect() gives
// linkElement's position relative to the browser window itself (NOT
// the page - it already accounts for scrolling), which lines up with
// "position: fixed" on .link-popup in style.css - that's why fixed
// (not absolute) positioning was chosen for this popup. We only need
// its top-left corner: the CSS's transform: translateY(...) is what
// actually shifts the box upward so it appears ABOVE that corner
// instead of below it, without us needing to know the popup's own
// height ahead of time.
function openLinkPopupFor(linkElement, url) {
  const linkRect = linkElement.getBoundingClientRect();
  linkPopup.style.left = linkRect.left + 'px';
  linkPopup.style.top = linkRect.top + 'px';

  linkPopupUrl = url;

  // In case a previous popup was closed mid "Copied!" flash, make sure
  // the button always starts fresh as plain "Copy" text.
  clearTimeout(linkPopupCopyResetTimeout);
  linkPopupCopyButton.textContent = 'Copy';

  linkPopup.style.display = 'flex';
}

// Hides the popup and forgets which link it was for. Shared by: the
// "Open" button (once it's done its job), the "Copy" button (once the
// "Copied!" flash finishes), and the document-wide click listener
// below that closes it when you click anywhere else on the page.
function closeLinkPopup() {
  linkPopup.style.display = 'none';
  linkPopupUrl = '';
  clearTimeout(linkPopupCopyResetTimeout);
}

// Wires up ONE link element so clicking it opens the popup above it
// instead of navigating straight away. Called once for every link the
// popup should apply to - see buildPrivateRow(), the card-view link in
// renderList(), and the one-time call for #detailLink near the bottom
// of this section.
function wireLinkPopup(linkElement) {
  linkElement.addEventListener('click', function (event) {
    // Stops the browser from following the link immediately...
    event.preventDefault();
    // ...and stops this same click from also reaching the document
    // click listener below (the one that closes the popup when you
    // click "anywhere else"). Without this, that listener would see
    // this very click and instantly close the popup we're about to
    // open, since the link itself isn't inside #linkPopup.
    event.stopPropagation();

    // A link with nothing typed in has no href attribute at all (see
    // showDetailView()'s "No link added" case) - nothing to open or
    // copy, so do nothing rather than popping up an empty box.
    const url = linkElement.getAttribute('href');
    if (!url) {
      return;
    }

    openLinkPopupFor(linkElement, url);
  });
}

// "Open": exactly what clicking the link used to do - open the URL in
// a new tab. window.open()'s third argument ('noopener,noreferrer') is
// the same protection every link in this app already had via its
// rel="noopener noreferrer" attribute: it stops that new tab from
// getting a JavaScript handle back to this page.
linkPopupOpenButton.addEventListener('click', function () {
  const urlToOpen = safeUrl(linkPopupUrl);
  if (urlToOpen) {
    window.open(urlToOpen, '_blank', 'noopener,noreferrer');
  }
  closeLinkPopup();
});

// "Copy": writes the link's URL onto the system clipboard using the
// Clipboard API (navigator.clipboard.writeText). This is the modern,
// built-in way browsers let a page copy text FOR you, without needing
// any hidden textarea + document.execCommand('copy') trick like older
// code often uses. It's asynchronous (it returns a Promise) because
// the browser may need to ask the user for clipboard permission first
// - so the "Copied!" text only appears inside .then(), once the copy
// has actually finished successfully, never before.
linkPopupCopyButton.addEventListener('click', function () {
  if (!linkPopupUrl) {
    return;
  }

  navigator.clipboard.writeText(linkPopupUrl).then(function () {
    linkPopupCopyButton.textContent = 'Copied!';

    // Give the person a moment to see the "Copied!" confirmation, then
    // close the popup automatically - same as if they'd clicked
    // "Open". clearTimeout() first (also done in openLinkPopupFor())
    // guards against two overlapping timers if Copy is somehow clicked
    // twice in a row.
    clearTimeout(linkPopupCopyResetTimeout);
    linkPopupCopyResetTimeout = setTimeout(function () {
      closeLinkPopup();
    }, 1200);
  });
  // No .catch() fallback here: navigator.clipboard.writeText() only
  // fails in situations this app doesn't run in (very old browsers, or
  // a page loaded over plain http:// instead of https:///localhost) -
  // this app is a PWA (see manifest.json), always served securely.
});

// Closes the popup on a click ANYWHERE else on the page - the same
// "click outside to dismiss" pattern the status dropdown menu uses
// further up this file (see the document click listener right after
// buildStatusDropdownMenu()). linkPopup.contains(event.target) is true
// for clicks on the popup itself (its Open/Copy buttons), which is
// exactly what we want to NOT close for - those have their own click
// handlers above that close the popup once they're done.
document.addEventListener('click', function (event) {
  if (!linkPopup.contains(event.target)) {
    closeLinkPopup();
  }
});

// #detailLink (unlike the card-view and Private-row links above) is
// one fixed element that already exists in index.html - showDetailView()
// just changes its href/text each time a different comic is opened,
// it never gets recreated. So it only needs to be wired up ONCE, here,
// rather than every time a card is built.
wireLinkPopup(detailLink);

// --- Page load ---
// Check localStorage for comics saved from a previous visit. If any
// are found, loadFromStorage() fills manhwaEntries with them before
// we draw anything, so renderList() here shows every loaded comic
// under the "All" tab (a full page reload always resets the tabs
// back to "All", same as it always did before). Because
// manhwaEntries is now correctly filled in from localStorage before
// any clicks happen, clicking over to "Manhwa" (or any other tab)
// right after a reload filters that same loaded data correctly too.
loadFromStorage();
updateStatusFilterRowUI();
renderList();

// --- Auth ---
const authScreen = document.getElementById('authScreen');
const appScreen = document.getElementById('appScreen');
const authEmail = document.getElementById('authEmail');
const authPassword = document.getElementById('authPassword');
const signUpBtn = document.getElementById('signUpBtn');
const signInBtn = document.getElementById('signInBtn');
const logoutBtn = document.getElementById('logoutBtn');
const authError = document.getElementById('authError');

const signUpSent = document.getElementById('signUpSent');
const signUpSentEmail = document.getElementById('signUpSentEmail');
const signUpSentBackBtn = document.getElementById('signUpSentBackBtn');

// "Check your email" after a sign-up Supabase accepted. Shown the same
// way for new and existing emails (Supabase answers both alike on
// purpose). textContent keeps the email as plain text.
function showSignUpSent(email) {
  signUpSentEmail.textContent = email;
  signUpSent.hidden = false;
  authScreen.classList.add('is-signup-sent');
  signUpSent.querySelector('.signup-sent-title').focus();
}

function hideSignUpSent() {
  if (signUpSent.hidden) {
    return;
  }
  signUpSent.hidden = true;
  signUpSentEmail.textContent = '';
  authScreen.classList.remove('is-signup-sent');
}

async function signUp() {
  // Ignore extra clicks while a sign-up request is already running.
  if (signUpBtn.disabled) {
    return;
  }
  authError.textContent = '';
  const email = authEmail.value;
  signUpBtn.disabled = true;
  let error;
  try {
    ({ error } = await supabaseClient.auth.signUp({
      email: email,
      password: authPassword.value,
      options: {
        emailRedirectTo: window.location.origin + window.location.pathname
      }
    }));
  } finally {
    signUpBtn.disabled = false;
  }
  if (error) {
    authError.textContent = error.message;
    return;
  }
  authPassword.value = '';
  showSignUpSent(email.trim());
}

signUpSentBackBtn.addEventListener('click', () => {
  hideSignUpSent();
  authPassword.focus();
});

async function signIn() {
  authError.textContent = '';
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: authEmail.value,
    password: authPassword.value
  });
  if (error) {
    authError.textContent = error.message;
    return;
  }
  console.log('Signed in successfully');
}

async function signOut() {
  // Save unsaved notes while still signed in as their owner.
  saveDetailNotes(false);
  await supabaseClient.auth.signOut();
}

async function checkSession() {
  const { data } = await supabaseClient.auth.getSession();
  // getSession() waits for Supabase to finish reading the URL, so the
  // token can be cleaned out of the address bar now.
  cleanAuthParamsFromUrl();
  if (passwordRecoveryPending) {
    if (data.session) {
      showNewPasswordPanel();
      return;
    }
    // The link didn't produce a session (expired/used): normal login.
    clearPasswordRecoveryPending();
  }
  showAuthOrApp(data.session);
  if (!data.session && startupAuthLink.hasError) {
    authError.textContent = 'That email link is invalid or has expired. If you were resetting your password, tap "Forgot password?" to get a new link.';
  }
}

async function showAuthOrApp(session) {
  if (session) {
    // Already loaded (or loading) the app for this user: checkSession()
    // and the INITIAL_SESSION event both land here at startup, and only
    // the first one may load. Set before any await so the second sees it.
    if (session.user.id === appSessionUserId) {
      return;
    }
    // Switching straight from another account: forget its last-used
    // entry type (logout already clears it in the branch below).
    if (appSessionUserId !== null) {
      clearLastEntryType();
      // ...and its thumbnail lookup queue and failure records.
      resetThumbnailQueue();
      removeThumbnailLookupStorage();
    }
    appSessionUserId = session.user.id;
    // A different account than the one these lists belong to - drop
    // them right away instead of showing them until the reload below.
    if (userListsOwnerId !== null && userListsOwnerId !== session.user.id) {
      clearUserLists();
    }
    // A different user (or first login) resets the cover-download
    // failure memory and discards downloads started for anyone else.
    setCoverSyncUser(session.user.id);
    authScreen.style.display = 'none';
    appScreen.style.display = '';
    // Show the queued-changes count right away; retryPendingWrites()
    // below refreshes it again once it finishes.
    updatePendingIndicator();
    // Push any edits queued while offline BEFORE loading, so the shelf
    // loads the synced versions instead of the older ones still in
    // Supabase. If we're still offline this fails quickly and the
    // records stay queued.
    await retryPendingWrites();
    // Image tasks need this user's library loaded (reconcile re-reads
    // live entries), so this call returns at once here...
    retryPendingImageTasks();
    await loadFromSupabase();
    // Entries were reset for a different user: don't leave the old
    // user's detail page open.
    if (detailView.style.display === 'block' &&
        (!currentDetailEntry || manhwaEntries.indexOf(currentDetailEntry) === -1)) {
      // The notes box belongs to the previous account's entry: never
      // save it into this account's data.
      detailNotesEntryId = null;
      showLibraryView();
    }
    // Fetch covers chosen on other devices in the background - not
    // awaited, so the library shows immediately.
    if (libraryLoadState === 'loaded') {
      // ...and runs for real here, once the library is loaded.
      retryPendingImageTasks();
      syncCoversFromCloud();
      syncCharacterImagesFromCloud();
      // Automatic video thumbnails for existing entries (once per session).
      backfillVideoThumbnails();
    }
    await loadListsFromSupabase();
    // Lists arrive after the first render; redraw if they're on screen.
    if (currentFilter === 'Lists') {
      renderList();
    }
  } else {
    appSessionUserId = null;
    // Per-account device setting: never carry it into the next login.
    clearLastEntryType();
    // Thumbnail lookup queue + failure records: same.
    resetThumbnailQueue();
    removeThumbnailLookupStorage();
    clearUserLists();
    setCoverSyncUser(null);
    libraryLoadState = 'idle';
    hideSignUpSent();
    hideForgotPasswordPanel();
    authScreen.style.display = '';
    appScreen.style.display = 'none';
  }
}

// One-time migration: copies any comics that were saved to
// localStorage (back before Supabase existed) into this user's
// "Entries" table. No longer called automatically - the original
// migration is done, and running it on every login copied this
// browser's leftover localStorage data into brand-new accounts. Kept
// so it can be triggered manually (e.g. from the console) if needed.
// It checks Supabase first and bails out if this user already has rows.
async function migrateLocalDataToSupabase() {
  if (accountDeletionInProgress) {
    return;
  }
  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) {
    console.error('Could not get current user for migration:', userError && userError.message);
    return;
  }

  const { data: existingRows, error: fetchError } = await supabaseClient
    .from('Entries')
    .select('id')
    .eq('user_id', user.id);

  if (fetchError) {
    console.error('Could not check existing Supabase entries:', fetchError.message);
    return;
  }

  if (existingRows.length > 0) {
    return;
  }

  // manhwaEntries was already filled in from localStorage by
  // loadFromStorage() at page load (see near the bottom of the
  // "Page load" section above) - no need to load it again here.
  if (manhwaEntries.length === 0) {
    console.log('No local data to migrate');
    return;
  }

  const rowsToInsert = manhwaEntries.map(function (entry) {
    return {
      user_id: user.id,
      updated_at: new Date(entry.updatedAt || Date.now()).toISOString(),
      data: entry
    };
  });

  const { error: insertError } = await supabaseClient
    .from('Entries')
    .insert(rowsToInsert);

  if (insertError) {
    console.error('Migration to Supabase failed:', insertError.message);
    return;
  }

  console.log(`Migrated ${rowsToInsert.length} entries to Supabase`);
}

// Only events that change WHO is signed in do a full load. Supabase
// also fires TOKEN_REFRESHED, USER_UPDATED, and repeat SIGNED_IN /
// INITIAL_SESSION events for the same user (e.g. on tab focus); those
// leave the loaded library alone - reloading there is what used to
// swap entry objects out from under the detail page.
supabaseClient.auth.onAuthStateChange((event, session) => {
  // TEMP: auth event debugging.
  console.debug('[auth] onAuthStateChange:', event);

  // Opened a password-reset link: Supabase signed in with a temporary
  // recovery session. Ask for a new password before loading anything.
  if (event === 'PASSWORD_RECOVERY') {
    setPasswordRecoveryPending();
    cleanAuthParamsFromUrl();
    showNewPasswordPanel();
    return;
  }
  if (event === 'SIGNED_OUT') {
    clearPasswordRecoveryPending();
    hideNewPasswordPanel();
    showAuthOrApp(null);
    return;
  }
  // Until the new password is saved, no event may open the library.
  if (passwordRecoveryPending) {
    return;
  }
  if (event === 'SIGNED_IN') {
    if (session && session.user.id !== appSessionUserId) {
      showAuthOrApp(session);
    }
    return;
  }
  if (event === 'INITIAL_SESSION') {
    // checkSession() may already have started the startup load; if so,
    // showAuthOrApp() returns right away for the same user.
    if (appSessionUserId === null) {
      showAuthOrApp(session);
    }
    return;
  }
  // TOKEN_REFRESHED, USER_UPDATED, ...: nothing to load.
});

signUpBtn.addEventListener('click', signUp);
signInBtn.addEventListener('click', signIn);

// --- Forgot password ---
// Step 1 (login screen): ask Supabase to email a reset link. The reply
// is the same whether or not the email has an account.
// Step 2 (after opening the link): PASSWORD_RECOVERY / checkSession()
// show #newPasswordPanel; the app stays hidden until updateUser()
// succeeds, then showAuthOrApp() loads it like any other login (which
// includes the account-switch cleanup).
const PASSWORD_RESET_REDIRECT_URL = 'https://getdamda.com/';
const forgotPasswordLink = document.getElementById('forgotPasswordLink');
const forgotPasswordPanel = document.getElementById('forgotPasswordPanel');
const forgotPasswordEmail = document.getElementById('forgotPasswordEmail');
const forgotPasswordSendBtn = document.getElementById('forgotPasswordSendBtn');
const forgotPasswordMessage = document.getElementById('forgotPasswordMessage');
const forgotPasswordBackBtn = document.getElementById('forgotPasswordBackBtn');
const newPasswordPanel = document.getElementById('newPasswordPanel');
const newPasswordInput = document.getElementById('newPasswordInput');
const newPasswordConfirmInput = document.getElementById('newPasswordConfirmInput');
const newPasswordSaveBtn = document.getElementById('newPasswordSaveBtn');
const newPasswordMessage = document.getElementById('newPasswordMessage');
const newPasswordBackBtn = document.getElementById('newPasswordBackBtn');

let passwordRecoveryPending = startupAuthLink.isRecovery || (function () {
  try {
    return sessionStorage.getItem(PASSWORD_RECOVERY_STORAGE_KEY) === '1';
  } catch (err) {
    return false;
  }
})();
let newPasswordBusy = false;

function setPasswordRecoveryPending() {
  passwordRecoveryPending = true;
  try {
    sessionStorage.setItem(PASSWORD_RECOVERY_STORAGE_KEY, '1');
  } catch (err) {
    // In-memory flag still applies.
  }
}

function clearPasswordRecoveryPending() {
  passwordRecoveryPending = false;
  try {
    sessionStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
  } catch (err) {
    // Nothing to clear.
  }
}

// Removes the reset token (or link error) from the address bar once
// Supabase has read it. Keeps the path and any unrelated query params.
function cleanAuthParamsFromUrl() {
  if (!startupAuthLink.hasAuthParams) {
    return;
  }
  const url = new URL(window.location.href);
  ['code', 'error', 'error_code', 'error_description'].forEach(function (key) {
    url.searchParams.delete(key);
  });
  url.hash = '';
  history.replaceState(history.state, '', url.pathname + url.search);
}

// Messages are plain text only (textContent), so an email address can
// never be read as HTML.
function setAuthPanelMessage(element, text, isSuccess) {
  element.textContent = text;
  element.classList.toggle('is-success', !!isSuccess);
}

function isAuthRateLimitError(error) {
  return !!error && (error.status === 429 || error.code === 'over_email_send_rate_limit');
}

function showForgotPasswordPanel() {
  hideSignUpSent();
  authError.textContent = '';
  forgotPasswordEmail.value = authEmail.value.trim();
  setAuthPanelMessage(forgotPasswordMessage, '', false);
  forgotPasswordPanel.hidden = false;
  authScreen.classList.add('is-forgot-password');
  forgotPasswordEmail.focus();
}

function hideForgotPasswordPanel() {
  if (forgotPasswordPanel.hidden) {
    return;
  }
  forgotPasswordPanel.hidden = true;
  setAuthPanelMessage(forgotPasswordMessage, '', false);
  authScreen.classList.remove('is-forgot-password');
}

async function sendPasswordResetEmail() {
  if (forgotPasswordSendBtn.disabled) {
    return;
  }
  const email = forgotPasswordEmail.value.trim();
  if (!email) {
    setAuthPanelMessage(forgotPasswordMessage, 'Please enter your email.', false);
    forgotPasswordEmail.focus();
    return;
  }
  setAuthPanelMessage(forgotPasswordMessage, '', false);
  forgotPasswordSendBtn.disabled = true;
  forgotPasswordSendBtn.textContent = 'Sending…';
  let error = null;
  try {
    ({ error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: PASSWORD_RESET_REDIRECT_URL
    }));
  } catch (err) {
    error = err;
  } finally {
    forgotPasswordSendBtn.disabled = false;
    forgotPasswordSendBtn.textContent = 'Send reset link';
  }
  if (error) {
    if (isAuthRateLimitError(error)) {
      setAuthPanelMessage(forgotPasswordMessage, 'Please wait a minute before asking for another email.', false);
    } else if (isAuthNetworkError(error)) {
      setAuthPanelMessage(forgotPasswordMessage, 'You need to be online to reset your password.', false);
    } else {
      setAuthPanelMessage(forgotPasswordMessage, error.message || 'Couldn’t send the email. Please try again.', false);
    }
    return;
  }
  // Same wording for every email, so it never reveals which have accounts.
  setAuthPanelMessage(forgotPasswordMessage,
    'If an account exists for ' + email + ', we sent a reset link. It may take a minute and can land in spam or junk.', true);
}

forgotPasswordLink.addEventListener('click', showForgotPasswordPanel);
forgotPasswordSendBtn.addEventListener('click', sendPasswordResetEmail);
forgotPasswordEmail.addEventListener('keydown', function (event) {
  if (event.key === 'Enter') {
    sendPasswordResetEmail();
  }
});
forgotPasswordBackBtn.addEventListener('click', function () {
  authEmail.value = forgotPasswordEmail.value.trim() || authEmail.value;
  hideForgotPasswordPanel();
  forgotPasswordLink.focus();
});

function showNewPasswordPanel() {
  hideSignUpSent();
  hideForgotPasswordPanel();
  authError.textContent = '';
  // Hide the library even if it was already open in this tab.
  appScreen.style.display = 'none';
  authScreen.style.display = '';
  newPasswordInput.value = '';
  newPasswordConfirmInput.value = '';
  setAuthPanelMessage(newPasswordMessage, '', false);
  setNewPasswordBusy(false);
  newPasswordPanel.hidden = false;
  authScreen.classList.add('is-new-password');
  newPasswordInput.focus();
}

function hideNewPasswordPanel() {
  newPasswordInput.value = '';
  newPasswordConfirmInput.value = '';
  setAuthPanelMessage(newPasswordMessage, '', false);
  newPasswordPanel.hidden = true;
  authScreen.classList.remove('is-new-password');
}

function setNewPasswordBusy(busy) {
  newPasswordBusy = busy;
  newPasswordSaveBtn.disabled = busy;
  newPasswordInput.disabled = busy;
  newPasswordConfirmInput.disabled = busy;
  newPasswordSaveBtn.textContent = busy ? 'Saving…' : 'Save new password';
}

function showNewPasswordError(text, focusInput) {
  setAuthPanelMessage(newPasswordMessage, text, false);
  if (focusInput) {
    focusInput.focus();
  }
}

async function submitNewPassword() {
  if (newPasswordBusy) {
    return;
  }
  const password = newPasswordInput.value;
  if (!password) {
    showNewPasswordError('Please enter a new password.', newPasswordInput);
    return;
  }
  if (password !== newPasswordConfirmInput.value) {
    showNewPasswordError('The two passwords don’t match.', newPasswordConfirmInput);
    return;
  }
  setAuthPanelMessage(newPasswordMessage, '', false);
  setNewPasswordBusy(true);
  let error = null;
  try {
    // Strength/length rules are Supabase's, exactly as at sign-up.
    ({ error } = await supabaseClient.auth.updateUser({ password: password }));
  } catch (err) {
    error = err;
  }
  if (error) {
    setNewPasswordBusy(false);
    if (isAuthNetworkError(error)) {
      showNewPasswordError('You need to be online to set a new password.', null);
    } else if (error.name === 'AuthSessionMissingError' || error.status === 401 || error.status === 403) {
      showNewPasswordError('This reset link has expired or was already used. Go back to log in and tap "Forgot password?" to get a new link.', null);
      newPasswordBackBtn.focus();
    } else {
      showNewPasswordError(error.message || 'Couldn’t save your new password. Please try again.', newPasswordInput);
    }
    return;
  }

  // Saved. Keep the form locked, confirm, then open the app.
  newPasswordInput.value = '';
  newPasswordConfirmInput.value = '';
  setAuthPanelMessage(newPasswordMessage, 'Password updated.', true);
  newPasswordBackBtn.hidden = true;
  const { data } = await supabaseClient.auth.getSession();
  setTimeout(function () {
    clearPasswordRecoveryPending();
    hideNewPasswordPanel();
    setNewPasswordBusy(false);
    newPasswordBackBtn.hidden = false;
    const session = data && data.session;
    if (session && session.user.id === appSessionUserId) {
      // This tab already had this same account's library loaded.
      authScreen.style.display = 'none';
      appScreen.style.display = '';
    } else {
      // The normal login path, with its account-switch cleanup.
      showAuthOrApp(session || null);
    }
  }, 1200);
}

newPasswordSaveBtn.addEventListener('click', submitNewPassword);
[newPasswordInput, newPasswordConfirmInput].forEach(function (input) {
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      submitNewPassword();
    }
  });
});

// Leave without setting a password: end the temporary recovery session
// on this device only (scope 'local' leaves other devices signed in).
newPasswordBackBtn.addEventListener('click', async function () {
  clearPasswordRecoveryPending();
  hideNewPasswordPanel();
  try {
    await supabaseClient.auth.signOut({ scope: 'local' });
  } catch (err) {
    // SIGNED_OUT normally resets the screen; make sure it's the login.
  }
  if (appSessionUserId === null) {
    showAuthOrApp(null);
  }
  authPassword.focus();
});

// --- Log out ---
// #logoutBtn sits at the top of Settings. It asks "Log out?" first and
// only calls the existing signOut() above once confirmed.
const logoutConfirmOverlay = document.getElementById('logoutConfirmOverlay');
const logoutCancelButton = document.getElementById('logoutCancelButton');
const logoutConfirmButton = document.getElementById('logoutConfirmButton');

function openLogoutConfirm() {
  logoutConfirmOverlay.style.display = 'flex';
  logoutCancelButton.focus();
}

function closeLogoutConfirm() {
  logoutConfirmOverlay.style.display = 'none';
}

logoutBtn.addEventListener('click', openLogoutConfirm);
logoutCancelButton.addEventListener('click', function () {
  closeLogoutConfirm();
  logoutBtn.focus();
});
logoutConfirmButton.addEventListener('click', function () {
  closeLogoutConfirm();
  signOut();
});
// Tapping the dimmed backdrop or pressing Escape counts as Cancel.
logoutConfirmOverlay.addEventListener('click', function (event) {
  if (event.target === logoutConfirmOverlay) {
    closeLogoutConfirm();
  }
});
document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && logoutConfirmOverlay.style.display !== 'none') {
    closeLogoutConfirm();
  }
});

// --- Privacy & Contact ---
// Opened from the footer link, which shows on both the login screen and
// the app. Purely informational: it reads and writes no data. Closes the
// same three ways as the other popups - Close/X, tapping the dimmed
// backdrop, or Escape.
const privacyLinkButton = document.getElementById('privacyLinkButton');
const privacyModalOverlay = document.getElementById('privacyModalOverlay');
const privacyModalCloseButton = document.getElementById('privacyModalCloseButton');
const privacyModalCloseX = document.getElementById('privacyModalCloseX');
const privacyContactEmailLink = document.getElementById('privacyContactEmailLink');

privacyContactEmailLink.href = 'mailto:' + CONTACT_EMAIL;
privacyContactEmailLink.textContent = CONTACT_EMAIL;

// Whichever link opened the popup (footer, login screen or Settings),
// so closing it returns focus there instead of jumping to the footer.
let privacyModalOpener = null;

function openPrivacyModal() {
  privacyModalOpener = document.activeElement;
  privacyModalOverlay.style.display = 'flex';
  privacyModalCloseButton.focus();
}

function closePrivacyModal() {
  if (privacyModalOverlay.style.display === 'none') {
    return;
  }
  privacyModalOverlay.style.display = 'none';
  const opener = privacyModalOpener && document.contains(privacyModalOpener)
    ? privacyModalOpener
    : privacyLinkButton;
  privacyModalOpener = null;
  opener.focus();
}

privacyLinkButton.addEventListener('click', openPrivacyModal);
document.getElementById('authPrivacyLink').addEventListener('click', openPrivacyModal);
privacyModalCloseButton.addEventListener('click', closePrivacyModal);
privacyModalCloseX.addEventListener('click', closePrivacyModal);

privacyModalOverlay.addEventListener('click', function (event) {
  if (event.target === privacyModalOverlay) {
    closePrivacyModal();
  }
});

document.addEventListener('keydown', function (event) {
  if (event.key === 'Escape' && privacyModalOverlay.style.display !== 'none') {
    closePrivacyModal();
  }
});

// --- Foreground refresh ---
// Reloads entries and lists when the app comes back to the foreground
// (or reconnects), so changes made on another device show up without a
// restart. It never replaces local work:
//   - queued writes are retried first. While any are still queued for
//     this user, that kind of data (entries or lists) isn't reloaded.
//   - nothing reloads while a form, picker, modal or typed-in text
//     field is open. It tries again the next time the page is shown.
//   - if anything changes locally while the fetch is in flight, the
//     fetched rows are thrown away (see canApply below).
// It's silent: no loading state, no empty-library card, no error
// banner. On failure the current data is left as it is. It doesn't
// touch the sync/queue/upload code, it only calls into it.

const FOREGROUND_REFRESH_MIN_INTERVAL_MS = 60 * 1000;
let foregroundRefreshRunning = false;
// true when a refresh was wanted but couldn't run (a form was open, or
// we came back online while hidden). The next visible event then runs
// it even if a minute hasn't passed yet.
let foregroundRefreshOwed = false;

// Same "updatedAt + coverVersion + thumbnailUrl + totalChapters + title"
// comparison for every entry. The last three are included because link
// lookups don't change updatedAt (so the shelf order stays put).
function getEntryRefreshKey(entry) {
  return (entry.updatedAt || 0) + '|' + (entry.coverVersion || 0) + '|' +
    (entry.thumbnailUrl || '') + '|' + (entry.totalChapters || '') + '|' + (entry.title || '');
}

// One string describing every entry or list as it is right now. If it
// changes during a fetch, the user (or this device) changed something.
function getEntriesSignature() {
  return manhwaEntries.map(function (entry) {
    return entry.id + ':' + getEntryRefreshKey(entry);
  }).join(',');
}
function getListsSignature() {
  return userLists.map(function (list) {
    return list.listId + ':' + (list.updatedAt || 0);
  }).join(',');
}

function isElementShown(element) {
  return !!element && element.getClientRects().length > 0;
}

// true if anything is open whose contents a re-render could wipe out or
// whose entry object a reload would swap out from under it.
function isForegroundRefreshBlocked() {
  if (entryBeingEdited !== null || listBeingRenamedId !== null) {
    return true;
  }
  if (detailEditForm.style.display !== 'none' ||
      addSceneForm.style.display !== 'none' ||
      addCharacterForm.style.display !== 'none') {
    return true;
  }
  if (listPickerOverlay.style.display !== 'none' ||
      quickNoteModalOverlay.style.display !== 'none' ||
      privacyModalOverlay.style.display !== 'none' ||
      addEntrySheetOverlay.classList.contains('sheet-open')) {
    return true;
  }
  // Notes typed on the detail page but not saved with "Save Notes" yet.
  if (detailView.style.display === 'block' && currentDetailEntry &&
      detailNotesTextarea.value !== (currentDetailEntry.notes || '')) {
    return true;
  }
  // Any other visible text field with something typed in it (the Add
  // Entry form, "New list name", etc). The search box is excluded: it's
  // kept across a refresh on purpose.
  const fields = document.querySelectorAll(
    'textarea, input:not([type]), input[type="text"], input[type="url"], ' +
    'input[type="number"], input[type="search"], input[type="email"]'
  );
  return Array.prototype.some.call(fields, function (field) {
    if (field === searchInput || field === detailNotesTextarea) {
      return false;
    }
    return isElementShown(field) &&
      field.value.trim() !== '' &&
      field.value !== field.defaultValue;
  });
}

// Which kinds of queued writes this user still has ('entry' / 'list').
async function getPendingWriteKinds(userId) {
  const records = await getPendingWrites();
  const kinds = { entry: false, list: false };
  records.forEach(function (record) {
    if (record.user_id === userId) {
      kinds[record.kind === 'list' ? 'list' : 'entry'] = true;
    }
  });
  return kinds;
}

async function runForegroundRefresh() {
  if (foregroundRefreshRunning || accountDeletionInProgress) {
    return;
  }
  foregroundRefreshRunning = true;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    // Not logged in, or the login screen's own load is still running.
    if (!session || appScreen.style.display === 'none' || libraryLoadState === 'loading') {
      return;
    }
    const userId = session.user.id;

    if (isForegroundRefreshBlocked()) {
      foregroundRefreshOwed = true;
      return;
    }

    await retryPendingWrites();
    // Background; never holds up the refresh.
    retryPendingImageTasks();
    const pending = await getPendingWriteKinds(userId);
    if (pending.entry && pending.list) {
      foregroundRefreshOwed = true;
      return;
    }

    // Snapshot what's on screen now, so we can tell what changed and
    // keep the existing objects for anything that didn't. (Entries need
    // no snapshot: loadFromSupabase() merges into the same objects and
    // reports which ids changed.)
    const listsBefore = new Map();
    userLists.forEach(function (list) {
      listsBefore.set(list.listId, list);
    });
    const entriesSignatureAtStart = getEntriesSignature();
    const listsSignatureAtStart = getListsSignature();
    const loadStateBefore = libraryLoadState;
    const scrollYBefore = window.scrollY;

    // Re-checked right before each reload replaces local data, since
    // the user may have started editing while it was fetching.
    async function stillSafe(kind, signatureAtStart, loaderUserId) {
      const { data: { session: nowSession } } = await supabaseClient.auth.getSession();
      if (!nowSession || nowSession.user.id !== userId || loaderUserId !== userId) {
        return false;
      }
      if (libraryLoadState === 'loading' || isForegroundRefreshBlocked()) {
        return false;
      }
      const signatureNow = kind === 'list' ? getListsSignature() : getEntriesSignature();
      if (signatureNow !== signatureAtStart) {
        return false;
      }
      const pendingNow = await getPendingWriteKinds(userId);
      return !pendingNow[kind];
    }

    let entriesLoaded = false;
    if (!pending.entry) {
      entriesLoaded = await loadFromSupabase({
        background: true,
        canApply: function (loaderUserId) {
          return stillSafe('entry', entriesSignatureAtStart, loaderUserId);
        }
      });
    }

    let listsLoaded = false;
    if (!pending.list) {
      listsLoaded = await loadListsFromSupabase({
        canApply: function (loaderUserId) {
          return stillSafe('list', listsSignatureAtStart, loaderUserId);
        }
      });
    }

    // Entries were merged in place by id (see applyLoadedRowsToEntries()),
    // so cards, the detail page and anything else holding them stay valid.
    const entriesChanged = !!entriesLoaded &&
      (entriesLoaded.changedIds.size > 0 || entriesLoaded.removedIds.size > 0);

    // Lists: same idea, compared by updatedAt.
    let listsChanged = false;
    if (listsLoaded) {
      const idsNow = new Set();
      for (let i = 0; i < userLists.length; i++) {
        const fresh = userLists[i];
        idsNow.add(fresh.listId);
        const old = listsBefore.get(fresh.listId);
        if (old && (old.updatedAt || 0) === (fresh.updatedAt || 0)) {
          userLists[i] = old;
        } else {
          listsChanged = true;
        }
      }
      listsBefore.forEach(function (_list, id) {
        if (!idsNow.has(id)) {
          listsChanged = true;
        }
      });
    }

    // Detail page: redraw it only if its entry changed, and go back to
    // the shelf if it was deleted on another device. Never redrawn while
    // the notes box has unsaved text (the refresh is blocked then, and
    // the merge skips that entry anyway), so the box is never replaced.
    let leftDetailView = false;
    if (entriesChanged && detailView.style.display === 'block' && currentDetailEntry) {
      const freshDetailEntry = findEntryById(currentDetailEntry.id);
      if (!freshDetailEntry) {
        showLibraryView();
        leftDetailView = true;
      } else if (entriesLoaded.changedIds.has(freshDetailEntry.id) &&
                 !detailNotesHaveUnsavedChanges()) {
        showDetailView(freshDetailEntry);
      }
    }

    // Shelf / Characters / Lists tab: renderList() keeps the current tab
    // and search (they live in currentFilter / currentSearchTerm). Only
    // redrawn when something it shows actually changed.
    const shelfNeedsRedraw = entriesChanged ||
      (listsChanged && currentFilter === 'Lists') ||
      libraryLoadState !== loadStateBefore;
    if (shelfNeedsRedraw && !leftDetailView) {
      renderList();
    }
    if (!leftDetailView) {
      window.scrollTo(0, scrollYBefore);
    }

    if (entriesLoaded) {
      syncCoversFromCloud();
      syncCharacterImagesFromCloud();
      // Only does anything if the first attempt was skipped (offline,
      // queued writes); it never runs twice in one session.
      backfillVideoThumbnails();
    }
    // Something was skipped (writes still queued, the user started
    // editing mid-fetch, or a load failed): try again next time the
    // page is shown instead of waiting a minute.
    foregroundRefreshOwed = pending.entry || pending.list ||
      (!pending.entry && !entriesLoaded) || (!pending.list && !listsLoaded);
  } catch (err) {
    // Offline or any other failure: leave everything as it is.
    console.error('Foreground refresh failed:', err);
  } finally {
    foregroundRefreshRunning = false;
  }
}

document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') {
    return;
  }
  const minuteHasPassed = Date.now() - lastDataRefreshAt >= FOREGROUND_REFRESH_MIN_INTERVAL_MS;
  if (minuteHasPassed || foregroundRefreshOwed) {
    runForegroundRefresh();
  }
});

// Back online after being offline. This runs alongside the existing
// 'online' listeners (queue retry, cover sync). runForegroundRefresh()
// awaits the same in-flight retryPendingWrites() run, so nothing is
// sent twice. If the page is hidden, the refresh waits until it's shown.
window.addEventListener('online', function () {
  if (document.visibilityState === 'visible') {
    runForegroundRefresh();
  } else {
    foregroundRefreshOwed = true;
  }
});

checkSession();

// --- Settings view ---
// Opened from the gear button (#settingsGearLaptop next to the Add Entry
// buttons on laptop/tablet, #settingsGearPhone at the end of the filter
// row on phone - only one of the two is ever visible, see style.css).
//
// Same view swap as the detail page (see "Detail view" above): hide
// #libraryView, show #settingsView, and swap back on the way out. The
// library's DOM, currentFilter, currentSearchTerm and displayMode are
// never touched, so the tab, search text and filters come back as they
// were; the scroll position is saved on the way in and restored on the
// way out. Nothing here loads, renders or saves entries or lists.
//
// Unlike the detail page, Settings also adds browser history entries,
// so phone/browser Back returns to the library (and, on phone, from a
// section's page to the section list first). Each open gets its own
// openId; a history entry left over from an earlier open is never
// treated as "still in Settings".
//
// SETTINGS_SECTIONS drives both the sidebar (laptop) and the section
// list (phone). To add a section later: add { id, label, build } here
// (build returns the page element, called once), plus optional onShow
// (each time the page is shown) and onLeave (each time it's left).
const settingsView = document.getElementById('settingsView');
const settingsBackButton = document.getElementById('settingsBackButton');
const settingsHeading = document.getElementById('settingsHeading');
const settingsSectionList = document.getElementById('settingsSectionList');
const settingsContent = document.getElementById('settingsContent');
const settingsGearLaptop = document.getElementById('settingsGearLaptop');
const settingsGearPhone = document.getElementById('settingsGearPhone');

// Same phone breakpoint as style.css and the rest of this file.
const settingsPhoneQuery = window.matchMedia('(max-width: 600px)');

const SETTINGS_HISTORY_KEY = 'manhwaNotesSettings';

const SETTINGS_SECTIONS = [
  {
    id: 'account',
    label: 'Account',
    build: buildAccountSettingsPage,
    onShow: function () {
      refreshAccountSettingsEmail();
      deleteAccountUi.refreshZone();
    },
    onLeave: function () {
      resetAccountPasswordForm();
      deleteAccountUi.onLeave();
    }
  }
];

// The section shown in the laptop content pane / opened on phone.
let settingsSelectedSectionId = SETTINGS_SECTIONS[0].id;
// Phone only: true while a section's page is open instead of the list.
let settingsPhonePageOpen = false;
// The section page currently on screen (for onLeave), or null.
let settingsShownSectionId = null;
// Library scroll position when Settings was opened.
let settingsLibraryScrollY = 0;
// Identifies the current open in history.state (see the comment above).
let settingsOpenId = 0;
// Built once, on first use.
const settingsSectionButtons = {};
const settingsSectionPages = {};

function isSettingsViewOpen() {
  return settingsView.style.display === 'block';
}

function findSettingsSection(id) {
  return SETTINGS_SECTIONS.find(function (section) {
    return section.id === id;
  }) || null;
}

function getSettingsHistoryState() {
  const state = history.state;
  return state && state[SETTINGS_HISTORY_KEY] ? state[SETTINGS_HISTORY_KEY] : null;
}

function pushSettingsHistoryState(section, depth) {
  const state = {};
  state[SETTINGS_HISTORY_KEY] = { openId: settingsOpenId, section: section, depth: depth };
  history.pushState(state, '');
}

function buildSettingsSectionList() {
  if (settingsSectionList.firstChild) {
    return;
  }
  SETTINGS_SECTIONS.forEach(function (section) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'settings-section-button';

    const label = document.createElement('span');
    label.textContent = section.label;
    button.appendChild(label);

    const chevron = document.createElement('span');
    chevron.className = 'settings-section-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '›';
    button.appendChild(chevron);

    button.addEventListener('click', function () {
      selectSettingsSection(section.id);
    });

    item.appendChild(button);
    settingsSectionList.appendChild(item);
    settingsSectionButtons[section.id] = button;
  });
}

function getSettingsSectionPage(section) {
  if (!settingsSectionPages[section.id]) {
    const page = section.build();
    page.hidden = true;
    settingsContent.appendChild(page);
    settingsSectionPages[section.id] = page;
  }
  return settingsSectionPages[section.id];
}

// Runs the outgoing section's onLeave (e.g. clearing password fields).
function leaveShownSettingsSection() {
  if (settingsShownSectionId === null) {
    return;
  }
  const section = findSettingsSection(settingsShownSectionId);
  const page = settingsSectionPages[settingsShownSectionId];
  settingsShownSectionId = null;
  if (page) {
    page.hidden = true;
  }
  if (section && section.onLeave) {
    section.onLeave();
  }
}

// Draws the list/sidebar and the content pane for the current width.
function renderSettingsView() {
  buildSettingsSectionList();
  const isPhone = settingsPhoneQuery.matches;
  const showPage = !isPhone || settingsPhonePageOpen;
  settingsView.classList.toggle('settings-phone-page-open', isPhone && settingsPhonePageOpen);

  SETTINGS_SECTIONS.forEach(function (section) {
    const button = settingsSectionButtons[section.id];
    // Highlight = laptop sidebar only; on phone the list is just a menu.
    if (!isPhone && section.id === settingsSelectedSectionId) {
      button.setAttribute('aria-current', 'true');
    } else {
      button.removeAttribute('aria-current');
    }
  });

  const wantedId = showPage ? settingsSelectedSectionId : null;
  if (settingsShownSectionId !== wantedId) {
    leaveShownSettingsSection();
    if (wantedId !== null) {
      const section = findSettingsSection(wantedId);
      getSettingsSectionPage(section).hidden = false;
      settingsShownSectionId = wantedId;
      if (section.onShow) {
        section.onShow();
      }
    }
  }
}

function selectSettingsSection(id) {
  if (settingsPhoneQuery.matches) {
    // Phone: open this section's page on top of the list.
    settingsSelectedSectionId = id;
    settingsPhonePageOpen = true;
    pushSettingsHistoryState(id, 2);
    renderSettingsView();
    window.scrollTo(0, 0);
    const heading = settingsSectionPages[id] &&
      settingsSectionPages[id].querySelector('.settings-page-heading');
    if (heading) {
      heading.focus({ preventScroll: true });
    }
    return;
  }
  // Laptop: just switch the content pane.
  if (id !== settingsSelectedSectionId) {
    settingsSelectedSectionId = id;
    renderSettingsView();
  }
}

function showSettingsView() {
  if (isSettingsViewOpen() || detailView.style.display === 'block') {
    return;
  }
  settingsLibraryScrollY = window.scrollY;
  settingsOpenId++;
  settingsPhonePageOpen = false;

  libraryView.style.display = 'none';
  settingsView.style.display = 'block';
  renderSettingsView();
  pushSettingsHistoryState(null, 1);

  window.scrollTo(0, 0);
  settingsHeading.focus({ preventScroll: true });
}

// Back to the library exactly as it was left. Does no history change
// itself - callers that came from a Back press have already moved it.
function closeSettingsView() {
  if (!isSettingsViewOpen()) {
    return;
  }
  leaveShownSettingsSection();
  settingsPhonePageOpen = false;
  settingsView.classList.remove('settings-phone-page-open');
  settingsView.style.display = 'none';
  libraryView.style.display = 'block';

  window.scrollTo(0, settingsLibraryScrollY);
  // Back to whichever gear is visible at this width.
  const gear = settingsPhoneQuery.matches ? settingsGearPhone : settingsGearLaptop;
  gear.focus({ preventScroll: true });
}

// Phone: from a section's page back to the section list.
function closeSettingsPhonePage() {
  settingsPhonePageOpen = false;
  renderSettingsView();
  window.scrollTo(0, 0);
  const button = settingsSectionButtons[settingsSelectedSectionId];
  if (button) {
    button.focus({ preventScroll: true });
  }
}

// The on-page Back button goes through history when our entries are on
// top, so it and the browser/phone Back button always agree.
settingsBackButton.addEventListener('click', function () {
  const state = getSettingsHistoryState();
  const ours = state && state.openId === settingsOpenId;
  if (settingsPhoneQuery.matches && settingsPhonePageOpen) {
    if (ours && state.depth === 2) {
      history.back();
    } else {
      closeSettingsPhonePage();
    }
    return;
  }
  if (ours) {
    history.go(-state.depth);
  } else {
    closeSettingsView();
  }
});

window.addEventListener('popstate', function () {
  if (!isSettingsViewOpen()) {
    // Forward into an old Settings entry: ignored, the library stays.
    return;
  }
  const state = getSettingsHistoryState();
  if (!state || state.openId !== settingsOpenId) {
    closeSettingsView();
    return;
  }
  if (state.section === null && settingsPhonePageOpen) {
    closeSettingsPhonePage();
  } else if (state.section !== null && !settingsPhonePageOpen) {
    settingsSelectedSectionId = state.section;
    settingsPhonePageOpen = true;
    renderSettingsView();
  }
});

// Crossing the phone breakpoint while open: redraw for the new layout.
settingsPhoneQuery.addEventListener('change', function () {
  if (isSettingsViewOpen()) {
    renderSettingsView();
  }
});

// A refresh while in Settings reloads onto the library; drop the
// now-meaningless Settings marker from the current history entry.
if (getSettingsHistoryState()) {
  history.replaceState(null, '');
}

settingsGearLaptop.addEventListener('click', showSettingsView);
settingsGearPhone.addEventListener('click', showSettingsView);

// Logging out (here or in another tab) while Settings is open: leave it
// so the next login starts on the library, and clear the password form.
// Separate from the main auth listener above, which is unchanged.
supabaseClient.auth.onAuthStateChange(function (event) {
  if (event === 'SIGNED_OUT') {
    closeLogoutConfirm();
    closeSettingsView();
  }
});

// --- Settings: Account page ---
// All text is set with textContent. Passwords are only ever read out of
// the inputs inside submitPasswordChange(), sent to Supabase, and
// cleared from the inputs afterwards - never logged or stored.
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_OFFLINE_MESSAGE = 'You need to be online to change your password.';

let accountEmailValue = null;
let accountUsernameInput = null;
let changePasswordButton = null;
let passwordOuterMessage = null;
let passwordForm = null;
let passwordFormMessage = null;
let passwordSubmitButton = null;
let passwordCancelButton = null;
let passwordFields = [];
let passwordChangeBusy = false;
// Bumped on every reset, so a request that finishes after the form was
// closed doesn't write messages into it.
let passwordAttemptToken = 0;

function makeSettingsElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function setSettingsMessage(element, text, kind) {
  element.textContent = text;
  element.classList.toggle('settings-message-error', kind === 'error');
  element.classList.toggle('settings-message-success', kind === 'success');
}

// One labelled password input with a Show/Hide toggle.
function buildPasswordField(id, labelText, autocomplete) {
  const wrapper = makeSettingsElement('div');
  const label = makeSettingsElement('label', 'settings-input-label', labelText);
  label.htmlFor = id;

  const row = makeSettingsElement('div', 'settings-input-row');
  const input = makeSettingsElement('input', 'settings-input');
  input.type = 'password';
  input.id = id;
  input.name = id;
  input.autocomplete = autocomplete;
  input.setAttribute('autocapitalize', 'none');
  input.spellcheck = false;

  const reveal = makeSettingsElement('button', 'settings-reveal-button', 'Show');
  reveal.type = 'button';
  reveal.setAttribute('aria-pressed', 'false');
  reveal.setAttribute('aria-controls', id);
  reveal.setAttribute('aria-label', 'Show ' + labelText.toLowerCase());
  reveal.addEventListener('click', function () {
    setPasswordVisible(field, input.type === 'password');
  });

  row.appendChild(input);
  row.appendChild(reveal);
  wrapper.appendChild(label);
  wrapper.appendChild(row);

  const field = { wrapper: wrapper, input: input, reveal: reveal, labelText: labelText };
  return field;
}

function setPasswordVisible(field, visible) {
  field.input.type = visible ? 'text' : 'password';
  field.reveal.textContent = visible ? 'Hide' : 'Show';
  field.reveal.setAttribute('aria-pressed', visible ? 'true' : 'false');
  field.reveal.setAttribute('aria-label', (visible ? 'Hide ' : 'Show ') + field.labelText.toLowerCase());
}

function buildAccountSettingsPage() {
  const page = makeSettingsElement('section', 'settings-page');
  page.setAttribute('aria-labelledby', 'settingsAccountHeading');

  const heading = makeSettingsElement('h3', 'settings-page-heading', 'Account');
  heading.id = 'settingsAccountHeading';
  heading.tabIndex = -1;
  page.appendChild(heading);

  // Email (read only)
  const emailField = makeSettingsElement('div', 'settings-field');
  const emailLabel = makeSettingsElement('p', 'settings-field-label', 'Email');
  emailLabel.id = 'settingsEmailLabel';
  accountEmailValue = makeSettingsElement('p', 'settings-field-value', '');
  accountEmailValue.setAttribute('aria-labelledby', 'settingsEmailLabel');
  emailField.appendChild(emailLabel);
  emailField.appendChild(accountEmailValue);
  emailField.appendChild(makeSettingsElement('p', 'settings-field-note', 'To change your email, contact support.'));
  page.appendChild(emailField);

  // Password
  const passwordField = makeSettingsElement('div', 'settings-field');
  passwordField.appendChild(makeSettingsElement('p', 'settings-field-label', 'Password'));
  const dots = makeSettingsElement('p', 'settings-field-value');
  const dotsText = makeSettingsElement('span', '', '••••••••');
  dotsText.setAttribute('aria-hidden', 'true');
  dots.appendChild(dotsText);
  dots.appendChild(makeSettingsElement('span', 'visually-hidden', 'Hidden'));
  passwordField.appendChild(dots);

  changePasswordButton = makeSettingsElement('button', 'settings-button', 'Change password');
  changePasswordButton.type = 'button';
  changePasswordButton.setAttribute('aria-expanded', 'false');
  changePasswordButton.setAttribute('aria-controls', 'settingsPasswordForm');
  changePasswordButton.addEventListener('click', openPasswordForm);
  passwordField.appendChild(changePasswordButton);

  passwordOuterMessage = makeSettingsElement('p', 'settings-message');
  passwordOuterMessage.setAttribute('role', 'status');
  passwordOuterMessage.setAttribute('aria-live', 'polite');
  passwordField.appendChild(passwordOuterMessage);

  // The inline form. A real <form> so Enter submits and password
  // managers recognise it; novalidate because the checks below give
  // clearer messages than the browser's.
  passwordForm = makeSettingsElement('form', 'settings-password-form');
  passwordForm.id = 'settingsPasswordForm';
  passwordForm.noValidate = true;
  passwordForm.hidden = true;
  passwordForm.setAttribute('aria-label', 'Change password');

  // Lets password managers tie the new password to this account. Its
  // value is set through defaultValue (see refreshAccountSettingsEmail),
  // so it never counts as "typed text" anywhere else in this file.
  accountUsernameInput = makeSettingsElement('input', 'visually-hidden');
  accountUsernameInput.type = 'email';
  accountUsernameInput.name = 'username';
  accountUsernameInput.autocomplete = 'username';
  accountUsernameInput.readOnly = true;
  accountUsernameInput.tabIndex = -1;
  accountUsernameInput.setAttribute('aria-hidden', 'true');
  passwordForm.appendChild(accountUsernameInput);

  passwordFields = [
    buildPasswordField('settingsCurrentPassword', 'Current password', 'current-password'),
    buildPasswordField('settingsNewPassword', 'New password', 'new-password'),
    buildPasswordField('settingsConfirmPassword', 'Confirm new password', 'new-password')
  ];
  passwordFields.forEach(function (field) {
    passwordForm.appendChild(field.wrapper);
  });
  const hint = makeSettingsElement('p', 'settings-hint',
    'At least ' + PASSWORD_MIN_LENGTH + ' characters, and different from your current password.');
  hint.id = 'settingsPasswordHint';
  passwordFields[1].input.setAttribute('aria-describedby', 'settingsPasswordHint');
  passwordForm.appendChild(hint);

  passwordFormMessage = makeSettingsElement('p', 'settings-message');
  passwordFormMessage.setAttribute('role', 'status');
  passwordFormMessage.setAttribute('aria-live', 'polite');
  passwordForm.appendChild(passwordFormMessage);

  const actions = makeSettingsElement('div', 'settings-form-actions');
  passwordSubmitButton = makeSettingsElement('button', 'settings-button', 'Save new password');
  passwordSubmitButton.type = 'submit';
  passwordCancelButton = makeSettingsElement('button', 'settings-button', 'Cancel');
  passwordCancelButton.type = 'button';
  passwordCancelButton.addEventListener('click', function () {
    resetAccountPasswordForm();
    changePasswordButton.focus();
  });
  actions.appendChild(passwordSubmitButton);
  actions.appendChild(passwordCancelButton);
  passwordForm.appendChild(actions);

  passwordForm.addEventListener('submit', function (event) {
    event.preventDefault();
    submitPasswordChange();
  });
  passwordField.appendChild(passwordForm);
  page.appendChild(passwordField);

  // Privacy & Contact: opens the same popup as the footer link (see
  // "Privacy & Contact" near the end of this file).
  const privacyField = makeSettingsElement('div', 'settings-field');
  privacyField.appendChild(makeSettingsElement('p', 'settings-field-label', 'Privacy & Contact'));
  const privacyButton = makeSettingsElement('button', 'settings-button', 'Read the privacy policy');
  privacyButton.type = 'button';
  privacyButton.addEventListener('click', openPrivacyModal);
  privacyField.appendChild(privacyButton);
  page.appendChild(privacyField);

  // "Delete my account", below a divider (see "Settings: Delete my
  // account" at the end of this file).
  const dangerZone = makeSettingsElement('div', 'settings-danger-zone');
  dangerZone.id = 'settingsAccountDangerZone';
  deleteAccountUi.buildZone(dangerZone);
  page.appendChild(dangerZone);

  return page;
}

// Reads the email from the locally stored session, so it works offline.
async function refreshAccountSettingsEmail() {
  let email = '';
  try {
    const { data } = await supabaseClient.auth.getSession();
    email = (data && data.session && data.session.user && data.session.user.email) || '';
  } catch (err) {
    email = '';
  }
  accountEmailValue.textContent = email || 'Not available';
  accountUsernameInput.defaultValue = email;
}

function openPasswordForm() {
  if (passwordChangeBusy) {
    return;
  }
  if (!navigator.onLine) {
    setSettingsMessage(passwordOuterMessage, PASSWORD_OFFLINE_MESSAGE, 'error');
    return;
  }
  setSettingsMessage(passwordOuterMessage, '', null);
  passwordForm.hidden = false;
  changePasswordButton.setAttribute('aria-expanded', 'true');
  passwordFields[0].input.focus();
}

// Clears and hides the form. Also runs whenever the Account page is
// left or Settings is closed (see SETTINGS_SECTIONS' onLeave).
function resetAccountPasswordForm() {
  if (!passwordForm) {
    return;
  }
  passwordAttemptToken++;
  passwordFields.forEach(function (field) {
    field.input.value = '';
    setPasswordVisible(field, false);
  });
  setSettingsMessage(passwordFormMessage, '', null);
  setSettingsMessage(passwordOuterMessage, '', null);
  passwordForm.hidden = true;
  changePasswordButton.setAttribute('aria-expanded', 'false');
  setPasswordFormBusy(false);
}

function setPasswordFormBusy(busy) {
  passwordChangeBusy = busy;
  passwordSubmitButton.disabled = busy;
  passwordCancelButton.disabled = busy;
  changePasswordButton.disabled = busy;
  passwordSubmitButton.textContent = busy ? 'Saving…' : 'Save new password';
}

// Supabase reports "couldn't reach the server" as AuthRetryableFetchError
// (status 0) rather than a normal auth error.
function isAuthNetworkError(error) {
  return !navigator.onLine || !!(error && (error.name === 'AuthRetryableFetchError' || error.status === 0));
}

function showPasswordFormError(text, focusField) {
  setSettingsMessage(passwordFormMessage, text, 'error');
  if (focusField) {
    focusField.input.focus();
  }
}

async function submitPasswordChange() {
  if (passwordChangeBusy) {
    return;
  }
  const currentField = passwordFields[0];
  const newField = passwordFields[1];
  const confirmField = passwordFields[2];

  if (!navigator.onLine) {
    showPasswordFormError(PASSWORD_OFFLINE_MESSAGE, null);
    return;
  }
  if (currentField.input.value === '') {
    showPasswordFormError('Enter your current password.', currentField);
    return;
  }
  if (newField.input.value.length < PASSWORD_MIN_LENGTH) {
    showPasswordFormError('Your new password must be at least ' + PASSWORD_MIN_LENGTH + ' characters.', newField);
    return;
  }
  if (newField.input.value !== confirmField.input.value) {
    showPasswordFormError('The new passwords don’t match.', confirmField);
    return;
  }
  if (newField.input.value === currentField.input.value) {
    showPasswordFormError('Your new password must be different from your current password.', newField);
    return;
  }

  const token = passwordAttemptToken;
  setPasswordFormBusy(true);
  setSettingsMessage(passwordFormMessage, 'Changing your password…', null);

  try {
    const { data } = await supabaseClient.auth.getSession();
    const email = data && data.session && data.session.user && data.session.user.email;
    if (token !== passwordAttemptToken) {
      return;
    }
    if (!email) {
      showPasswordFormError('You’re not signed in. Please log in again.', null);
      return;
    }

    // Re-authenticate first. For the same user this fires SIGNED_IN,
    // which the main auth listener ignores (session.user.id ===
    // appSessionUserId), so nothing reloads.
    const { error: reauthError } = await supabaseClient.auth.signInWithPassword({
      email: email,
      password: currentField.input.value
    });
    if (token !== passwordAttemptToken) {
      return;
    }
    if (reauthError) {
      if (isAuthNetworkError(reauthError)) {
        showPasswordFormError(PASSWORD_OFFLINE_MESSAGE, null);
      } else if (reauthError.status === 429) {
        showPasswordFormError('Too many attempts. Please wait a moment and try again.', null);
      } else {
        showPasswordFormError('Current password is incorrect.', currentField);
      }
      return;
    }

    const { error: updateError } = await supabaseClient.auth.updateUser({
      password: newField.input.value
    });
    if (token !== passwordAttemptToken) {
      return;
    }
    if (updateError) {
      if (isAuthNetworkError(updateError)) {
        showPasswordFormError(PASSWORD_OFFLINE_MESSAGE, null);
      } else {
        showPasswordFormError('Couldn’t change your password: ' + updateError.message, null);
      }
      return;
    }

    // Success: clear and close the form, then confirm outside it.
    resetAccountPasswordForm();
    setSettingsMessage(passwordOuterMessage, 'Your password has been changed.', 'success');
    changePasswordButton.focus();
  } catch (err) {
    // Deliberately not logged: keep anything near the passwords out of
    // the console.
    if (token === passwordAttemptToken) {
      showPasswordFormError(navigator.onLine
        ? 'Couldn’t change your password. Please try again.'
        : PASSWORD_OFFLINE_MESSAGE, null);
    }
  } finally {
    if (token === passwordAttemptToken) {
      setPasswordFormBusy(false);
    }
  }
}

// --- Settings: Delete my account ---
// A muted "Delete my account…" control at the bottom of the Account
// page opens a confirmation dialog. Only that dialog's confirm button
// (password entered AND "DELETE" typed) can start a deletion; nothing
// here runs on load, on a timer, or from the console. All text is set
// with textContent. The password is only read out of its input inside
// runAccountDeletion(), sent to Supabase for re-authentication, and
// cleared afterwards - never logged, stored or shown.
//
// Order on confirm:
//   a. accountDeletionInProgress = true, so every background process
//      (sync, queue, retries, foreground refresh, backfills, uploads,
//      downloads) stands down. Reset if anything fails.
//   b. Re-authenticate with signInWithPassword(). For the same user the
//      main auth listener ignores this SIGNED_IN (session.user.id ===
//      appSessionUserId, and showAuthOrApp() checks the same thing), so
//      nothing reloads and the UI doesn't change.
//   c. Invoke the "delete-account" Edge Function (no body). The server
//      deletes images, then the login, then any leftover rows.
//   d/e. Success -> clean up this device. Failure -> message, dialog
//      re-enabled, and NOTHING local is deleted.
// The returned object only builds/refreshes the Account page area; it
// doesn't expose the deletion itself.
const deleteAccountUi = (function () {
  const CONFIRM_WORD = 'DELETE';
  const OFFLINE_MESSAGE = 'You need to be online to delete your account.';
  const DELETED_NOTICE = 'Your account has been deleted.';
  // Longest we wait for in-flight syncs to settle before cleaning up
  // (an entry sync gives up on its own after ENTRY_SYNC_TIMEOUT_MS).
  const DRAIN_TIMEOUT_MS = ENTRY_SYNC_TIMEOUT_MS + 2000;

  let zone = null;
  let openButton = null;

  let overlay = null;
  let dialog = null;
  let emailText = null;
  let usernameInput = null;
  let passwordField = null;
  let confirmInput = null;
  let messageArea = null;
  let cancelButton = null;
  let deleteButton = null;
  let busy = false;

  function getSessionEmail() {
    return supabaseClient.auth.getSession().then(function (result) {
      const session = result && result.data && result.data.session;
      return (session && session.user && session.user.email) || '';
    }).catch(function () {
      return '';
    });
  }

  // --- The control on the Account page ---
  function buildZone(container) {
    zone = container;
    const caption = makeSettingsElement('p', 'delete-account-caption',
      'Permanently delete your account and all of its data.');
    openButton = makeSettingsElement('button', 'delete-account-open-button', 'Delete my account…');
    openButton.type = 'button';
    openButton.setAttribute('aria-haspopup', 'dialog');
    openButton.addEventListener('click', openDialog);
    zone.appendChild(caption);
    zone.appendChild(openButton);
    zone.hidden = true; // shown by refreshZone() once a session is confirmed
  }

  // Hidden whenever nobody is signed in.
  function refreshZone() {
    if (!zone) {
      return;
    }
    getSessionEmail().then(function (email) {
      zone.hidden = !email;
    });
  }

  // --- The dialog ---
  function buildDialog() {
    if (overlay) {
      return;
    }
    overlay = makeSettingsElement('div', 'modal-overlay delete-account-overlay');
    overlay.style.display = 'none';

    dialog = makeSettingsElement('div', 'modal-box delete-account-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'deleteAccountTitle');
    dialog.setAttribute('aria-describedby', 'deleteAccountWho');

    const title = makeSettingsElement('h3', 'delete-account-title', 'Delete your account?');
    title.id = 'deleteAccountTitle';
    dialog.appendChild(title);

    const who = makeSettingsElement('p', 'delete-account-text');
    who.id = 'deleteAccountWho';
    who.appendChild(document.createTextNode('This will permanently delete the account for '));
    emailText = makeSettingsElement('strong', 'delete-account-email', '');
    who.appendChild(emailText);
    who.appendChild(document.createTextNode('.'));
    dialog.appendChild(who);

    dialog.appendChild(makeSettingsElement('p', 'delete-account-text', 'This will delete:'));
    const list = makeSettingsElement('ul', 'delete-account-list');
    ['Your entries, notes and tags', 'Your lists', 'Your cover and character images', 'Your login']
      .forEach(function (text) {
        list.appendChild(makeSettingsElement('li', '', text));
      });
    dialog.appendChild(list);
    dialog.appendChild(makeSettingsElement('p', 'delete-account-text delete-account-warning',
      'This can’t be undone.'));

    // A real <form> so Enter works and password managers recognise the
    // field; novalidate, the checks below decide.
    const form = makeSettingsElement('form', 'delete-account-form');
    form.noValidate = true;
    form.setAttribute('aria-label', 'Confirm account deletion');

    // Same hidden username field as the change-password form, so a
    // password manager offers the right saved password. Set through
    // defaultValue only.
    usernameInput = makeSettingsElement('input', 'visually-hidden');
    usernameInput.type = 'email';
    usernameInput.name = 'username';
    usernameInput.autocomplete = 'username';
    usernameInput.readOnly = true;
    usernameInput.tabIndex = -1;
    usernameInput.setAttribute('aria-hidden', 'true');
    form.appendChild(usernameInput);

    // Same field + Show/Hide toggle as the change-password form.
    passwordField = buildPasswordField('deleteAccountPassword', 'Your password', 'current-password');
    form.appendChild(passwordField.wrapper);

    const confirmWrapper = makeSettingsElement('div');
    const confirmLabel = makeSettingsElement('label', 'settings-input-label', 'Type DELETE to confirm');
    confirmLabel.htmlFor = 'deleteAccountConfirm';
    confirmInput = makeSettingsElement('input', 'settings-input delete-account-confirm-input');
    confirmInput.type = 'text';
    confirmInput.id = 'deleteAccountConfirm';
    confirmInput.name = 'deleteAccountConfirm';
    confirmInput.autocomplete = 'off';
    confirmInput.setAttribute('autocapitalize', 'off');
    confirmInput.setAttribute('autocorrect', 'off');
    confirmInput.spellcheck = false;
    confirmWrapper.appendChild(confirmLabel);
    confirmWrapper.appendChild(confirmInput);
    form.appendChild(confirmWrapper);

    messageArea = makeSettingsElement('p', 'settings-message delete-account-message');
    messageArea.setAttribute('role', 'status');
    messageArea.setAttribute('aria-live', 'polite');
    form.appendChild(messageArea);

    const actions = makeSettingsElement('div', 'delete-account-actions');
    cancelButton = makeSettingsElement('button', 'delete-account-cancel-button', 'Cancel');
    cancelButton.type = 'button';
    cancelButton.addEventListener('click', function () {
      closeDialog();
    });
    deleteButton = makeSettingsElement('button', 'delete-account-confirm-button', 'Delete my account');
    deleteButton.type = 'submit';
    deleteButton.disabled = true;
    actions.appendChild(deleteButton);
    actions.appendChild(cancelButton);
    form.appendChild(actions);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (canConfirm()) {
        runAccountDeletion();
      }
    });
    passwordField.input.addEventListener('input', updateDeleteButton);
    confirmInput.addEventListener('input', updateDeleteButton);

    dialog.appendChild(form);
    overlay.appendChild(dialog);

    // Outside click closes (not while deleting).
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) {
        closeDialog();
      }
    });
    // Escape closes (not while deleting); Tab stays inside the dialog.
    overlay.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeDialog();
        return;
      }
      if (event.key === 'Tab') {
        trapFocus(event);
      }
    });

    document.body.appendChild(overlay);
  }

  function isDialogOpen() {
    return !!overlay && overlay.style.display !== 'none';
  }

  function getFocusable() {
    return Array.prototype.filter.call(
      dialog.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])'),
      function (element) {
        return !element.disabled && element.tabIndex !== -1 && isElementShown(element);
      }
    );
  }

  function trapFocus(event) {
    const focusable = getFocusable();
    if (focusable.length === 0) {
      // Everything is disabled while deleting: keep focus on the dialog.
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  // Focus that wanders outside (e.g. a click on the page behind on some
  // browsers) is pulled back in.
  document.addEventListener('focusin', function (event) {
    if (isDialogOpen() && !dialog.contains(event.target)) {
      const focusable = getFocusable();
      (focusable[0] || dialog).focus();
    }
  });

  function canConfirm() {
    return !busy && navigator.onLine &&
      passwordField.input.value !== '' &&
      confirmInput.value === CONFIRM_WORD; // exact, case-sensitive
  }

  function setMessage(text, isError) {
    setSettingsMessage(messageArea, text, isError ? 'error' : null);
  }

  // Enables Delete only when allowed; shows/clears the offline line.
  function updateDeleteButton() {
    if (!overlay) {
      return;
    }
    if (!busy) {
      if (!navigator.onLine) {
        setMessage(OFFLINE_MESSAGE, true);
      } else if (messageArea.textContent === OFFLINE_MESSAGE) {
        setMessage('', false);
      }
    }
    deleteButton.disabled = !canConfirm();
  }
  window.addEventListener('online', updateDeleteButton);
  window.addEventListener('offline', updateDeleteButton);

  function setBusy(isBusy) {
    busy = isBusy;
    passwordField.input.disabled = isBusy;
    passwordField.reveal.disabled = isBusy;
    confirmInput.disabled = isBusy;
    cancelButton.disabled = isBusy;
    deleteButton.textContent = isBusy ? 'Deleting…' : 'Delete my account';
    dialog.setAttribute('aria-busy', isBusy ? 'true' : 'false');
    if (isBusy) {
      deleteButton.disabled = true;
      // Every control is disabled now: keep focus inside the dialog.
      dialog.focus();
    } else {
      updateDeleteButton();
    }
  }

  function clearPassword() {
    passwordField.input.value = '';
    setPasswordVisible(passwordField, false);
  }

  function openDialog() {
    if (busy) {
      return;
    }
    buildDialog();
    getSessionEmail().then(function (email) {
      if (!email) {
        refreshZone();
        return;
      }
      emailText.textContent = email;
      usernameInput.defaultValue = email;
      clearPassword();
      confirmInput.value = '';
      setMessage('', false);
      setBusy(false);
      dialog.tabIndex = -1;
      overlay.style.display = 'flex';
      updateDeleteButton();
      passwordField.input.focus();
    });
  }

  // Closes and clears the dialog. Refused while a deletion is running,
  // unless force is true (only used after a successful deletion).
  function closeDialog(force) {
    if (!overlay || (busy && !force)) {
      return;
    }
    const wasOpen = isDialogOpen();
    clearPassword();
    confirmInput.value = '';
    setMessage('', false);
    overlay.style.display = 'none';
    if (force) {
      setBusy(false);
    }
    deleteButton.disabled = true;
    if (wasOpen && !force && openButton && isElementShown(openButton)) {
      openButton.focus();
    }
  }

  // The Account page was left / Settings closed (e.g. phone Back).
  function onLeave() {
    closeDialog();
  }

  // Logged out (here or in another tab): hide the control and close the
  // dialog, unless a deletion is running (it finishes on its own).
  supabaseClient.auth.onAuthStateChange(function (event) {
    if (event === 'SIGNED_OUT') {
      if (zone) {
        zone.hidden = true;
      }
      closeDialog();
    }
  });

  // --- Error helpers ---
  async function readFunctionErrorBody(error) {
    const context = error && error.context;
    if (!context || typeof context.json !== 'function') {
      return null;
    }
    try {
      const source = typeof context.clone === 'function' ? context.clone() : context;
      const body = await source.json();
      return body && typeof body === 'object' ? body : null;
    } catch (err) {
      return null;
    }
  }

  // After an unexpected failure: true only if the server says this
  // account no longer exists (or its session is no longer valid there).
  // A network error is never treated as "gone".
  async function accountAppearsDeleted() {
    try {
      const { data, error } = await supabaseClient.auth.getUser();
      if (!error) {
        return !(data && data.user);
      }
      if (isAuthNetworkError(error)) {
        return false;
      }
      const status = error.status;
      const code = typeof error.code === 'string' ? error.code : '';
      const message = typeof error.message === 'string' ? error.message.toLowerCase() : '';
      return status === 403 || status === 404 ||
        code === 'user_not_found' || code === 'session_not_found' ||
        /user[^.]*(not found|does not exist|doesn't exist)/.test(message);
    } catch (err) {
      return false;
    }
  }

  // --- The deletion ---
  async function runAccountDeletion() {
    if (busy || !canConfirm()) {
      return;
    }
    // Read once; the input is cleared in finally below.
    const password = passwordField.input.value;
    setBusy(true);
    setMessage('Deleting…', false);

    // a. Stop every background process.
    accountDeletionInProgress = true;
    let succeeded = false;

    try {
      const email = await getSessionEmail();
      if (!email) {
        setMessage('You’re not signed in. Please log in again.', true);
        return;
      }

      // b. Re-authenticate. Same-user SIGNED_IN: ignored by the auth
      // listener, so no reload and no UI change.
      let reauthError = null;
      try {
        const result = await supabaseClient.auth.signInWithPassword({ email: email, password: password });
        reauthError = result.error;
      } catch (err) {
        reauthError = err || new Error('sign-in failed');
      }
      if (reauthError) {
        if (isAuthNetworkError(reauthError)) {
          setMessage('Couldn’t reach the server. Please check your connection and try again.', true);
        } else if (reauthError.status === 429) {
          setMessage('Too many attempts. Please wait a moment and try again.', true);
        } else {
          setMessage('Password is incorrect.', true);
        }
        return;
      }

      // c. The only place an account is ever deleted.
      let outcome = 'unknown';
      try {
        const result = await supabaseClient.functions.invoke('delete-account');
        if (!result.error) {
          const status = result.response ? result.response.status : 200;
          if (status === 200 && result.data && result.data.ok === true) {
            outcome = 'ok';
          }
        } else {
          const status = result.error.context && typeof result.error.context.status === 'number'
            ? result.error.context.status
            : 0;
          const body = await readFunctionErrorBody(result.error);
          const code = body && typeof body.error === 'string' ? body.error : '';
          if (status === 401 || code === 'reauth_required' || code === 'unauthorized') {
            outcome = 'reauth';
          } else if (status === 500 && code === 'storage_cleanup_failed') {
            outcome = 'storage';
          } else if (status === 500 && code === 'user_delete_failed') {
            outcome = 'user';
          }
        }
      } catch (err) {
        outcome = 'unknown';
      }

      // e. Anything unexpected (including network errors): the account
      // may already be gone. Only the server saying so counts.
      if (outcome === 'unknown' && (await accountAppearsDeleted())) {
        outcome = 'ok';
      }

      if (outcome === 'ok') {
        succeeded = true;
      } else if (outcome === 'reauth') {
        setMessage('Please try again. We couldn’t confirm it’s you.', true);
      } else if (outcome === 'storage') {
        setMessage('We couldn’t delete your images, so nothing was deleted. Please try again.', true);
      } else if (outcome === 'user') {
        setMessage('We couldn’t delete your account. Please try again.', true);
      } else {
        setMessage('Something went wrong and your account may not have been deleted. Please check your connection and try again.', true);
      }
    } catch (err) {
      // Deliberately not logged: keep anything near the password out of
      // the console.
      setMessage('Something went wrong and your account may not have been deleted. Please check your connection and try again.', true);
    } finally {
      clearPassword();
      if (!succeeded) {
        // Nothing local is touched on failure; background work resumes.
        accountDeletionInProgress = false;
        setBusy(false);
        if (isDialogOpen()) {
          passwordField.input.focus();
        }
      }
    }

    if (succeeded) {
      // d. -> step 4.
      await cleanUpDeviceAfterAccountDeletion();
    }
  }

  // --- Step 4: wipe this device ---
  function waitWithTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise).catch(function () {}),
      new Promise(function (resolve) { setTimeout(resolve, ms); })
    ]);
  }

  // Lets syncs that were already in flight before the flag was set
  // finish (they fail against the deleted account and, with the flag
  // set, queue nothing), so none of them writes after the wipe.
  async function drainInFlightWork() {
    const deadline = Date.now() + DRAIN_TIMEOUT_MS;
    await waitWithTimeout(Promise.all([
      retryPendingWritesPromise,
      imageRetryRunPromise
    ]), DRAIN_TIMEOUT_MS);
    while (Date.now() < deadline) {
      let anyInFlight = false;
      entrySyncStates.forEach(function (state) {
        if (state.inFlight) {
          anyInFlight = true;
        }
      });
      if (!anyInFlight) {
        break;
      }
      await new Promise(function (resolve) { setTimeout(resolve, 200); });
    }
  }

  function revokeAll(map) {
    map.forEach(function (url) {
      try {
        URL.revokeObjectURL(url);
      } catch (err) {
        // ignore
      }
    });
    map.clear();
  }

  function clearInMemoryData() {
    clearTimeout(notesAutosaveTimer);
    notesAutosaveTimer = null;
    clearTimeout(imageRetryTimer);
    imageRetryTimer = null;

    manhwaEntries.length = 0;
    manhwaEntriesOwnerId = null;
    clearUserLists();
    newComicTags.length = 0;
    detailEditTags = [];

    currentDetailEntry = null;
    detailNotesEntryId = null;
    detailNotesTextarea.value = '';
    entryBeingEdited = null;
    listBeingRenamedId = null;
    currentOpenListId = null;
    listPickerEntry = null;
    listPickerReturnFocus = null;
    editingQuickNoteEntry = null;
    editingCharacterId = null;
    if (pickedCharacterImagePreviewUrl) {
      URL.revokeObjectURL(pickedCharacterImagePreviewUrl);
      pickedCharacterImagePreviewUrl = null;
    }
    pickedCharacterImageBlob = null;
    pickedCharacterImageFile = null;
    characterImageWasRemoved = false;
    searchInput.value = '';
    currentSearchTerm = '';

    // Caches and per-item state.
    revokeAll(imageObjectUrlCache);
    revokeAll(characterImageObjectUrlCache);
    revokeListCollageUrls();
    listCollageRenderToken++;
    coverCloudStates.clear();
    characterImageCloudStates.clear();
    coverDownloadFailures.clear();
    coverDownloadsInFlight.clear();
    characterImageDownloadFailures.clear();
    characterImageDownloadsInFlight.clear();
    thumbnailLookupsInFlight.clear();
    resetThumbnailQueue();
    failedThumbnailUrls.clear();
    imageTasksInFlight.clear();
    // entrySyncStates is cleared after drainInFlightWork(), which reads it.
    // Per-page-session "once" flags start fresh for whoever logs in next.
    thumbnailBackfillStarted = false;
    imageCatchUpScanDone = false;
    imageNotSyncedMessageShown = false;
    setCoverSyncUser(null); // also discards any download still finishing
    libraryLoadState = 'idle';
    lastDataRefreshAt = 0;
    foregroundRefreshOwed = false;

    // Pending counter and badge.
    pendingIndicatorRequestId++;
    const badge = document.getElementById('pendingSyncBadge');
    if (badge) {
      badge.textContent = '';
      badge.hidden = true;
    }
    hideSyncErrorBanner();
  }

  // Closes a cached IndexedDB connection (if any), then deletes the
  // database. Resolves either way; "blocked" (another open tab) still
  // completes on its own once that tab lets go.
  async function deleteDatabase(name, connectionPromise) {
    if (connectionPromise) {
      try {
        (await connectionPromise).close();
      } catch (err) {
        // never opened / already closed
      }
    }
    await new Promise(function (resolve) {
      let request;
      try {
        request = indexedDB.deleteDatabase(name);
      } catch (err) {
        resolve();
        return;
      }
      request.onsuccess = function () { resolve(); };
      request.onerror = function () { resolve(); };
      request.onblocked = function () { resolve(); };
    });
  }

  function getAuthStorageKey() {
    const key = supabaseClient.auth && supabaseClient.auth.storageKey;
    return typeof key === 'string' && key
      ? key
      : 'sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
  }

  // Only this app's own keys: the legacy entries copy, Card Size, Cover
  // dimming, last-used entry type, thumbnail lookup records
  // ("thumbnailLookups:<user id>"), and Supabase's auth keys (the
  // session plus its "-code-verifier" / "-user" companions).
  function removeAppStorageKeys() {
    const authKey = getAuthStorageKey();
    const appKeys = [STORAGE_KEY, CARD_SIZE_STORAGE_KEY, COVER_DIMMING_STORAGE_KEY, LAST_ENTRY_TYPE_STORAGE_KEY];
    [window.localStorage, window.sessionStorage].forEach(function (storage) {
      try {
        appKeys.forEach(function (key) {
          storage.removeItem(key);
        });
        removeThumbnailLookupStorage(storage);
        const authKeys = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.indexOf(authKey) === 0) {
            authKeys.push(key);
          }
        }
        authKeys.forEach(function (key) {
          storage.removeItem(key);
        });
      } catch (err) {
        // Storage unavailable (private mode etc.): nothing to remove.
      }
    });
  }

  // Hides every popup/modal without running their save paths.
  function closeAllPopups() {
    closeLinkPopup();
    listPickerOverlay.style.display = 'none';
    if (quickNoteModalOverlay.style.display !== 'none') {
      quickNoteModalOverlay.style.display = 'none';
      unlockPageScrollForQuickNote();
    }
    addEntrySheetOverlay.classList.remove('sheet-open');
    privacyModalOverlay.style.display = 'none';
    closeDialog(true);
  }

  async function cleanUpDeviceAfterAccountDeletion() {
    // Everything here runs with accountDeletionInProgress still true.
    try {
      clearInMemoryData();
      await drainInFlightWork();
      entrySyncStates.clear();

      const queueConnection = pendingWritesDatabasePromise;
      pendingWritesDatabasePromise = null;
      const imageConnection = imageDatabasePromise;
      imageDatabasePromise = null;
      await deleteDatabase(PENDING_WRITES_DB_NAME, queueConnection);
      await deleteDatabase(IMAGE_DB_NAME, imageConnection);
      // A late open while deleting would have cached a new connection.
      pendingWritesDatabasePromise = null;
      imageDatabasePromise = null;

      removeAppStorageKeys();
      closeAllPopups();

      // Empty the shelf/detail page so nothing from this account stays
      // in the page.
      detailView.style.display = 'none';
      libraryView.style.display = 'block';
      try {
        renderList();
      } catch (err) {
        // The login screen covers it anyway.
      }
    } catch (err) {
      console.error('Account deleted, but cleaning up this device hit an error.');
    }

    // Local sign-out (the user no longer exists on the server). Fires
    // SIGNED_OUT, which shows the login screen and closes Settings.
    try {
      await supabaseClient.auth.signOut({ scope: 'local' });
    } catch (err) {
      // ignored
    }
    removeAppStorageKeys();

    // Make sure Settings is closed and the login screen is showing even
    // if no event fired.
    closeSettingsView();
    showAuthOrApp(null);
    if (zone) {
      zone.hidden = true;
    }
    if (accountEmailValue) {
      accountEmailValue.textContent = '';
    }
    showDeletedNotice();
    accountDeletionInProgress = false;
  }

  // One-time message on the login screen; cleared once the person starts
  // signing in or up again.
  function showDeletedNotice() {
    const notice = document.getElementById('authNotice');
    if (!notice) {
      return;
    }
    notice.textContent = DELETED_NOTICE;
    notice.hidden = false;
    const email = document.getElementById('authEmail');
    if (email) {
      email.value = '';
      email.focus();
    }
    const password = document.getElementById('authPassword');
    if (password) {
      password.value = '';
    }
  }

  function clearDeletedNotice() {
    const notice = document.getElementById('authNotice');
    if (notice && !notice.hidden) {
      notice.textContent = '';
      notice.hidden = true;
    }
  }
  signInBtn.addEventListener('click', clearDeletedNotice);
  signUpBtn.addEventListener('click', clearDeletedNotice);

  return {
    buildZone: buildZone,
    refreshZone: refreshZone,
    onLeave: onLeave
  };
})();

// --- Scroll to top ---
// The page itself (the window) is what scrolls in every tab, so this
// watches window.scrollY. The button fades in once you're about one
// screen down and scrolls back up smoothly (or jumps, if the system's
// "reduce motion" setting is on). While hidden it's taken out of the
// tab order and hidden from screen readers.
(function () {
  const button = document.getElementById('scrollTopButton');
  if (!button) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ticking = false;

  function update() {
    ticking = false;
    const show = window.scrollY > window.innerHeight;
    if (show === button.classList.contains('is-visible')) return;
    button.classList.toggle('is-visible', show);
    button.tabIndex = show ? 0 : -1;
    if (show) {
      button.removeAttribute('aria-hidden');
    } else {
      if (document.activeElement === button) button.blur();
      button.setAttribute('aria-hidden', 'true');
    }
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);

  button.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });

  update();
})();
