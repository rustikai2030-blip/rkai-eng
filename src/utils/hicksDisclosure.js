// src/utils/hicksDisclosure.js
// Модуль прогрессивного раскрытия UI по закону Хика (снижение когнитивного шума на старте)

const FIRST_ENTRY_CATEGORY_THRESHOLD = 3;
const FIRST_ENTRY_TEST_THRESHOLD = 5;
const FIRST_ENTRY_SHARE_THRESHOLD = 10;

export function computeFirstEntryVisibility({
  elementLevel = 1,
  maxElementLevel = 7,
  isTestMode = false,
  currentLevel = 1,
  availableCategoryCount = 1,
  sessionAnsweredCount = 0,
  totalCorrectAnswers = 0,
  hasUpdateBanner = false
}) {
  const safeElementLevel = Number(elementLevel) || 1;
  const safeTotalCorrect = Math.max(0, Number(totalCorrectAnswers) || 0);
  const safeSessionAnswered = Math.max(0, Number(sessionAnsweredCount) || 0);
  const hasStartedFlow = safeSessionAnswered >= 1 || safeTotalCorrect >= 1;

  const showFeedback = safeElementLevel >= 1;
  const showCounters = safeElementLevel >= 2 && !isTestMode && hasStartedFlow;

  const showCategoryFilters =
    !isTestMode &&
    availableCategoryCount > 1 &&
    (Number(currentLevel) >= 2 || safeSessionAnswered >= FIRST_ENTRY_CATEGORY_THRESHOLD || safeTotalCorrect >= FIRST_ENTRY_TEST_THRESHOLD);

  const showTestButton =
    safeElementLevel >= 4 &&
    !isTestMode &&
    safeTotalCorrect >= FIRST_ENTRY_TEST_THRESHOLD;

  const showReadiness = showTestButton && !isTestMode;

  const showShareButton =
    !isTestMode &&
    safeElementLevel >= 5 &&
    safeTotalCorrect >= FIRST_ENTRY_SHARE_THRESHOLD;

  const showSoundToggle = safeElementLevel >= 5 && (hasStartedFlow || isTestMode);
  const showTimer = safeElementLevel >= 3 && !isTestMode && safeTotalCorrect >= FIRST_ENTRY_CATEGORY_THRESHOLD;
  const showSettingsButton = safeElementLevel >= 7 && (hasStartedFlow || isTestMode);
  const showPreviousTaskButton = safeElementLevel >= maxElementLevel && !isTestMode;
  const showSoftUpdateBanner = Boolean(hasUpdateBanner) && !isTestMode && hasStartedFlow;

  return {
    showFeedback,
    showCounters,
    showCategoryFilters,
    showTestButton,
    showReadiness,
    showShareButton,
    showSoundToggle,
    showTimer,
    showSettingsButton,
    showPreviousTaskButton,
    showSoftUpdateBanner
  };
}