import {
  clearWorkoutLogs,
  deleteExercise,
  deleteExerciseTemplate,
  exportAppData,
  loadAppData,
  saveExercise,
  saveExerciseTemplate,
  saveWorkoutGroupSelectedTemplate,
} from "./data/storage.js";
import { TRACKING_TYPES } from "./data/seed.js";
import { isProtectedTemplate } from "./domain/templateRules.js";
import { render } from "./ui/render.js";

function createHomeOverviewView() {
  return {
    screen: "overview",
    workoutGroupId: null,
  };
}

function createPlanOverviewView() {
  return {
    screen: "overview",
    muscleGroupId: null,
  };
}

function createTemplateDraft(overrides = {}) {
  return {
    name: "",
    selectedExerciseIds: [],
    isDefault: false,
    error: null,
    ...overrides,
  };
}

function createExerciseDraft(overrides = {}) {
  return {
    name: "",
    error: null,
    ...overrides,
  };
}

const state = {
  activeTab: "home",
  canInstall: false,
  data: null,
  error: null,
  isLoading: true,
  isStandalone:
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true,
  notice: null,
  homeView: createHomeOverviewView(),
  planView: createPlanOverviewView(),
  exerciseDraft: createExerciseDraft(),
  templateSelector: null,
  templateDraft: createTemplateDraft(),
};

const HISTORY_STATE_ID = "gym-cycle-navigation";

let deferredInstallPrompt = null;
let isApplyingHistoryState = false;
const scrollPositionsByViewKey = new Map();
const preloadedWorkoutIllustrations = [];
const workoutIllustrationAssets = [
  "./src/assets/illustrations/gym1.svg",
  "./src/assets/illustrations/gym2.svg",
  "./src/assets/illustrations/gym3.svg",
];

function preloadWorkoutIllustrations() {
  for (const src of workoutIllustrationAssets) {
    const image = new Image();

    image.decoding = "async";
    image.loading = "eager";
    image.src = src;

    if (image.decode) {
      image.decode().catch(() => {});
    }

    preloadedWorkoutIllustrations.push(image);
  }
}

function setState(nextState) {
  Object.assign(state, nextState);
  render(state);
}

function normalizeHomeView(homeView) {
  if (homeView?.screen === "workout-preparation" && homeView.workoutGroupId) {
    return {
      screen: "workout-preparation",
      workoutGroupId: homeView.workoutGroupId,
    };
  }

  return createHomeOverviewView();
}

function normalizePlanView(planView) {
  if (planView?.screen === "muscle-templates" && planView.muscleGroupId) {
    return {
      screen: "muscle-templates",
      muscleGroupId: planView.muscleGroupId,
    };
  }

  if (planView?.screen === "create-template" && planView.muscleGroupId) {
    return {
      screen: "create-template",
      muscleGroupId: planView.muscleGroupId,
    };
  }

  if (planView?.screen === "edit-template" && planView.templateId && planView.muscleGroupId) {
    return {
      screen: "edit-template",
      muscleGroupId: planView.muscleGroupId,
      templateId: planView.templateId,
    };
  }

  if (planView?.screen === "muscle-exercises" && planView.muscleGroupId) {
    return {
      screen: "muscle-exercises",
      muscleGroupId: planView.muscleGroupId,
    };
  }

  if (planView?.screen === "create-exercise" && planView.muscleGroupId) {
    return {
      screen: "create-exercise",
      muscleGroupId: planView.muscleGroupId,
    };
  }

  if (planView?.screen === "edit-exercise" && planView.exerciseId && planView.muscleGroupId) {
    return {
      screen: "edit-exercise",
      muscleGroupId: planView.muscleGroupId,
      exerciseId: planView.exerciseId,
    };
  }

  return createPlanOverviewView();
}

function createHistoryState(backTarget = null) {
  return {
    id: HISTORY_STATE_ID,
    activeTab: state.activeTab,
    homeView: normalizeHomeView(state.homeView),
    planView: normalizePlanView(state.planView),
    backTarget,
  };
}

function isAppHistoryState(historyState) {
  return historyState?.id === HISTORY_STATE_ID;
}

function getPlanViewScrollKey(activeTab = state.activeTab, planView = state.planView) {
  if (activeTab !== "plan") {
    return null;
  }

  const normalizedPlanView = normalizePlanView(planView);

  if (normalizedPlanView.screen === "muscle-templates") {
    return `plan:muscle-templates:${normalizedPlanView.muscleGroupId}`;
  }

  if (normalizedPlanView.screen === "create-template") {
    return `plan:create-template:${normalizedPlanView.muscleGroupId}`;
  }

  if (normalizedPlanView.screen === "edit-template") {
    return `plan:edit-template:${normalizedPlanView.templateId}`;
  }

  if (normalizedPlanView.screen === "muscle-exercises") {
    return `plan:muscle-exercises:${normalizedPlanView.muscleGroupId}`;
  }

  if (normalizedPlanView.screen === "create-exercise") {
    return `plan:create-exercise:${normalizedPlanView.muscleGroupId}`;
  }

  if (normalizedPlanView.screen === "edit-exercise") {
    return `plan:edit-exercise:${normalizedPlanView.exerciseId}`;
  }

  return "plan:overview";
}

function saveCurrentScrollPosition() {
  const view = document.querySelector("#view");
  const scrollKey = getPlanViewScrollKey();

  if (view && scrollKey) {
    scrollPositionsByViewKey.set(scrollKey, view.scrollTop);
  }
}

function restoreScrollPosition(activeTab, planView) {
  const scrollKey = getPlanViewScrollKey(activeTab, planView);
  const scrollTop = scrollKey ? (scrollPositionsByViewKey.get(scrollKey) ?? 0) : 0;

  window.requestAnimationFrame(() => {
    document.querySelector("#view")?.scrollTo({ top: scrollTop, behavior: "auto" });
  });
}

function writeHistoryState(mode = "replace", backTarget = null) {
  if (!window.history?.pushState || isApplyingHistoryState) {
    return;
  }

  const historyState = createHistoryState(backTarget);

  if (mode === "push") {
    window.history.pushState(historyState, "", window.location.href);
    return;
  }

  window.history.replaceState(historyState, "", window.location.href);
}

function navigate(nextState, options = {}) {
  const { backTarget = null, historyMode = "replace", scroll = true } = options;
  const normalizedNextState = { ...nextState };

  if (nextState.planView) {
    normalizedNextState.planView = normalizePlanView(nextState.planView);
  }

  if (nextState.homeView) {
    normalizedNextState.homeView = normalizeHomeView(nextState.homeView);
  }

  const nextActiveTab = normalizedNextState.activeTab ?? state.activeTab;

  if (state.activeTab === "plan" && nextActiveTab === "plan" && historyMode === "push") {
    saveCurrentScrollPosition();
  }

  setState(normalizedNextState);

  if (scroll) {
    scrollViewToTop();
  }

  writeHistoryState(historyMode, backTarget);
}

function generateExerciseTemplateId(muscleGroupId) {
  return `tpl-${muscleGroupId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function generateExerciseId(muscleGroupId) {
  return `ex-${muscleGroupId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function readTemplateForm(form) {
  const name = form.elements.templateName?.value.trim() ?? "";
  const orderedExerciseIds = [...form.querySelectorAll("[data-selected-exercise-id]")].map(
    (item) => item.dataset.selectedExerciseId,
  );
  const selectedExerciseIds =
    orderedExerciseIds.length > 0
      ? orderedExerciseIds
      : [...form.querySelectorAll('input[name="exerciseIds"]:checked')].map((input) => input.value);
  const isDefault = Boolean(form.querySelector('input[name="isDefault"]:checked'));

  return {
    name,
    selectedExerciseIds,
    isDefault,
  };
}

function readExerciseForm(form) {
  return {
    name: form.elements.exerciseName?.value.trim() ?? "",
  };
}

function setTemplateDraftError(formValues, error) {
  setState({
    templateDraft: createTemplateDraft({
      ...formValues,
      error: null,
    }),
  });
  showNotice("error", error);
}

function setExerciseDraftError(formValues, error) {
  setState({
    exerciseDraft: createExerciseDraft({
      ...formValues,
      error: null,
    }),
  });
  showNotice("error", error);
}

function syncTemplateDraftFromForm(form) {
  Object.assign(state.templateDraft, readTemplateForm(form));
}

function updateTemplateDraftFromForm(form, overrides = {}) {
  setState({
    templateDraft: createTemplateDraft({
      ...readTemplateForm(form),
      error: null,
      ...overrides,
    }),
  });
}

function syncExerciseDraftFromForm(form) {
  Object.assign(state.exerciseDraft, readExerciseForm(form));
}

function showNotice(type, text) {
  setState({ notice: { type, text } });
  window.setTimeout(() => {
    if (state.notice?.text === text) {
      setState({ notice: null });
    }
  }, 2600);
}

function scrollViewToTop() {
  document.querySelector("#view")?.scrollTo({ top: 0, behavior: "auto" });
}

let templateDragState = null;

function updateSelectedExerciseNumbers(list) {
  list.querySelectorAll("[data-selected-exercise-number]").forEach((numberElement, index) => {
    numberElement.textContent = String(index + 1);
  });
}

function getTemplateDragAfterElement(list, clientY) {
  const items = [...list.querySelectorAll("[data-selected-exercise-id]:not(.is-dragging)")];

  return items.reduce(
    (closest, item) => {
      const rect = item.getBoundingClientRect();
      const offset = clientY - rect.top - rect.height / 2;

      if (offset < 0 && offset > closest.offset) {
        return {
          offset,
          item,
        };
      }

      return closest;
    },
    { offset: Number.NEGATIVE_INFINITY, item: null },
  ).item;
}

function finishTemplateDrag() {
  if (!templateDragState) {
    return;
  }

  const { form, handle, item, list, pointerId } = templateDragState;

  item.classList.remove("is-dragging");
  list.classList.remove("is-dragging");
  updateSelectedExerciseNumbers(list);
  Object.assign(state.templateDraft, createTemplateDraft({
    ...readTemplateForm(form),
    error: null,
  }));

  try {
    handle.releasePointerCapture(pointerId);
  } catch {}

  templateDragState = null;
}

function downloadJson(data) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `gym-cycle-data-${date}.json`;
  link.click();

  URL.revokeObjectURL(url);
}

async function refreshData() {
  const data = await loadAppData();
  setState({ data, error: null, isLoading: false });
}

async function handleExportData() {
  try {
    const data = await exportAppData();
    downloadJson(data);
    showNotice("success", "Данные экспортированы");
  } catch (error) {
    showNotice("error", "Не удалось экспортировать данные");
    console.error(error);
  }
}

async function handleClearWorkoutLogs() {
  const shouldClear = window.confirm(
    "Очистить все завершённые тренировки? Шаблоны и упражнения останутся.",
  );

  if (!shouldClear) {
    return;
  }

  try {
    await clearWorkoutLogs();
    await refreshData();
    showNotice("success", "Тренировки очищены");
  } catch (error) {
    showNotice("error", "Не удалось очистить тренировки");
    console.error(error);
  }
}

async function handleInstallApp() {
  if (!deferredInstallPrompt) {
    showNotice(
      "success",
      "Если кнопка установки недоступна, открой меню браузера и выбери «Добавить на главный экран».",
    );
    return;
  }

  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  setState({ canInstall: false });
}

async function handleSaveTemplate(form) {
  const isCreateMode = state.planView?.screen === "create-template";
  const isEditMode = state.planView?.screen === "edit-template";

  if ((!isCreateMode && !isEditMode) || !state.planView.muscleGroupId) {
    return;
  }

  const formValues = readTemplateForm(form);

  if (!formValues.name) {
    setTemplateDraftError(formValues, "Введите название шаблона");
    return;
  }

  if (formValues.selectedExerciseIds.length === 0) {
    setTemplateDraftError(formValues, "Выберите хотя бы одно упражнение");
    return;
  }

  const muscleGroupId = state.planView.muscleGroupId;
  const templateId = isEditMode
    ? state.planView.templateId
    : generateExerciseTemplateId(muscleGroupId);
  const existingTemplate = isEditMode
    ? state.data?.exerciseTemplates.find((item) => item.id === templateId)
    : null;

  try {
    await saveExerciseTemplate({
      id: templateId,
      muscleGroupId,
      name: formValues.name,
      exerciseIds: formValues.selectedExerciseIds,
      isDefault: formValues.isDefault,
      isArchived: existingTemplate?.isArchived ?? false,
      isSystem: existingTemplate?.isSystem ?? isProtectedTemplate({ id: templateId, muscleGroupId }),
      usageCount: existingTemplate?.usageCount ?? 0,
      ...(existingTemplate?.archivedAt ? { archivedAt: existingTemplate.archivedAt } : {}),
    });

    const data = await loadAppData();

    setState({
      data,
      templateDraft: createTemplateDraft(),
    });

    if (
      isAppHistoryState(window.history.state) &&
      window.history.state.backTarget === `muscle-templates:${muscleGroupId}`
    ) {
      window.history.back();
    } else {
      navigate({
        activeTab: "plan",
        planView: {
          screen: "muscle-templates",
          muscleGroupId,
        },
        templateDraft: createTemplateDraft(),
      });
    }

    showNotice("success", "Шаблон сохранён");
  } catch (error) {
    console.error(error);
    setTemplateDraftError(formValues, "Не удалось сохранить шаблон");
  }
}

async function handleSaveExercise(form) {
  const isCreateMode = state.planView?.screen === "create-exercise";
  const isEditMode = state.planView?.screen === "edit-exercise";

  if ((!isCreateMode && !isEditMode) || !state.planView.muscleGroupId) {
    return;
  }

  const formValues = readExerciseForm(form);

  if (!formValues.name) {
    setExerciseDraftError(formValues, "Введите название упражнения");
    return;
  }

  const muscleGroupId = state.planView.muscleGroupId;
  const exerciseId = isEditMode ? state.planView.exerciseId : generateExerciseId(muscleGroupId);
  const existingExercise = isEditMode
    ? state.data?.exercises.find((item) => item.id === exerciseId)
    : null;

  try {
    await saveExercise({
      id: exerciseId,
      name: formValues.name,
      muscleGroupId,
      trackingType: existingExercise?.trackingType ?? TRACKING_TYPES.WEIGHT_REPS,
      isArchived: existingExercise?.isArchived ?? false,
      usageCount: existingExercise?.usageCount ?? 0,
      ...(existingExercise?.archivedAt ? { archivedAt: existingExercise.archivedAt } : {}),
    });

    const data = await loadAppData();

    setState({
      data,
      exerciseDraft: createExerciseDraft(),
    });

    if (
      isAppHistoryState(window.history.state) &&
      window.history.state.backTarget === `muscle-exercises:${muscleGroupId}`
    ) {
      saveCurrentScrollPosition();
      window.history.back();
    } else {
      navigate({
        activeTab: "plan",
        planView: {
          screen: "muscle-exercises",
          muscleGroupId,
        },
        exerciseDraft: createExerciseDraft(),
      });
    }

    showNotice("success", "Упражнение сохранено");
  } catch (error) {
    console.error(error);
    setExerciseDraftError(formValues, "Не удалось сохранить упражнение");
  }
}

async function handleDeleteExercise(exerciseId) {
  const exercise = state.data?.exercises.find((item) => item.id === exerciseId);

  if (!exercise) {
    showNotice("error", "Упражнение не найдено");
    return;
  }

  const shouldDelete = window.confirm(
    "Удалить упражнение? Если оно используется в шаблонах или истории, оно будет скрыто и убрано из активных шаблонов.",
  );

  if (!shouldDelete) {
    return;
  }

  try {
    const result = await deleteExercise(exercise.id);

    if (result.status === "missing") {
      showNotice("error", "Упражнение не найдено");
      return;
    }

    const data = await loadAppData();

    setState({
      data,
      exerciseDraft: createExerciseDraft(),
    });

    if (
      isAppHistoryState(window.history.state) &&
      window.history.state.backTarget === `muscle-exercises:${exercise.muscleGroupId}`
    ) {
      window.history.back();
    } else {
      navigate({
        activeTab: "plan",
        planView: {
          screen: "muscle-exercises",
          muscleGroupId: exercise.muscleGroupId,
        },
        exerciseDraft: createExerciseDraft(),
      });
    }

    if (result.status === "archived" && result.removedFromTemplateCount > 0) {
      showNotice("success", "Упр скрыто и убрано из шаблонов");
      return;
    }

    showNotice("success", result.status === "archived" ? "Упражнение скрыто" : "Упражнение удалено");
  } catch (error) {
    console.error(error);
    showNotice("error", "Не удалось удалить упражнение");
  }
}

async function handleDeleteTemplate(templateId) {
  const template = state.data?.exerciseTemplates.find((item) => item.id === templateId);

  if (!template) {
    showNotice("error", "Шаблон не найден");
    return;
  }

  if (isProtectedTemplate(template)) {
    showNotice("error", "Шаблон Стандарт нельзя удалить");
    return;
  }

  const shouldDelete = window.confirm("Удалить шаблон?");

  if (!shouldDelete) {
    return;
  }

  try {
    const result = await deleteExerciseTemplate(template.id);

    if (result.status === "missing") {
      showNotice("error", "Шаблон не найден");
      return;
    }

    if (result.status === "protected") {
      showNotice("error", "Шаблон Стандарт нельзя удалить");
      return;
    }

    const data = await loadAppData();

    setState({
      data,
      templateDraft: createTemplateDraft(),
    });

    if (
      isAppHistoryState(window.history.state) &&
      window.history.state.backTarget === `muscle-templates:${template.muscleGroupId}`
    ) {
      window.history.back();
    } else {
      navigate({
        activeTab: "plan",
        planView: {
          screen: "muscle-templates",
          muscleGroupId: template.muscleGroupId,
        },
        templateDraft: createTemplateDraft(),
      });
    }

    showNotice("success", result.status === "archived" ? "Шаблон скрыт" : "Шаблон удалён");
  } catch (error) {
    console.error(error);
    showNotice("error", "Не удалось удалить шаблон");
  }
}

async function handleSelectPreparationTemplate(workoutGroupId, muscleGroupId, templateId) {
  if (!workoutGroupId || !muscleGroupId || !templateId) {
    showNotice("error", "Шаблон не найден");
    return;
  }

  try {
    const result = await saveWorkoutGroupSelectedTemplate(workoutGroupId, muscleGroupId, templateId);

    if (result.status === "missing-workout-group") {
      showNotice("error", "Тренировка не найдена");
      return;
    }

    if (result.status === "missing-template") {
      showNotice("error", "Шаблон не найден");
      return;
    }

    const data = await loadAppData();

    setState({
      data,
      templateSelector: null,
    });
    showNotice("success", "Шаблон выбран");
  } catch (error) {
    console.error(error);
    showNotice("error", "Не удалось выбрать шаблон");
  }
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
}

writeHistoryState("replace");
preloadWorkoutIllustrations();

window.addEventListener("popstate", (event) => {
  if (!isAppHistoryState(event.state)) {
    return;
  }

  isApplyingHistoryState = true;
  saveCurrentScrollPosition();

  try {
    const homeView = normalizeHomeView(event.state.homeView);
    const planView = normalizePlanView(event.state.planView);
    const activeTab = event.state.activeTab ?? "home";

    setState({
      activeTab,
      homeView,
      planView,
      templateSelector: null,
      templateDraft:
        planView.screen === "create-template" || planView.screen === "edit-template"
          ? state.templateDraft
          : createTemplateDraft(),
      exerciseDraft:
        planView.screen === "create-exercise" || planView.screen === "edit-exercise"
          ? state.exerciseDraft
          : createExerciseDraft(),
    });
    restoreScrollPosition(activeTab, planView);
  } finally {
    isApplyingHistoryState = false;
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  setState({ canInstall: true });
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  setState({ canInstall: false });
  showNotice("success", "Приложение установлено");
});

document.addEventListener("click", async (event) => {
  const tabButton = event.target.closest("[data-tab]");
  const actionButton = event.target.closest("[data-action]");

  if (tabButton) {
    navigate({ activeTab: tabButton.dataset.tab, templateSelector: null });
    return;
  }

  if (!actionButton || actionButton.disabled) {
    return;
  }

  if (actionButton.dataset.action === "install-app") {
    await handleInstallApp();
    return;
  }

  if (actionButton.dataset.action === "open-workout-preparation") {
    const workoutGroupId = actionButton.dataset.workoutGroupId;

    if (workoutGroupId) {
      navigate(
        {
          activeTab: "home",
          homeView: {
            screen: "workout-preparation",
            workoutGroupId,
          },
        },
        {
          backTarget: "home-overview",
          historyMode: "push",
        },
      );
    }

    return;
  }

  if (actionButton.dataset.action === "start-workout") {
    showNotice("success", "Экран активной тренировки будет добавлен позже");
    return;
  }

  if (actionButton.dataset.action === "open-template-selector") {
    const { workoutGroupId, muscleGroupId } = actionButton.dataset;

    if (workoutGroupId && muscleGroupId) {
      setState({
        templateSelector: {
          workoutGroupId,
          muscleGroupId,
        },
      });
    }

    return;
  }

  if (actionButton.dataset.action === "close-template-selector") {
    setState({ templateSelector: null });
    return;
  }

  if (actionButton.dataset.action === "select-prep-template") {
    const { workoutGroupId, muscleGroupId, templateId } = actionButton.dataset;

    await handleSelectPreparationTemplate(workoutGroupId, muscleGroupId, templateId);
    return;
  }

  if (actionButton.dataset.action === "open-full-workout-log") {
    showNotice("success", "Подробная запись будет добавлена позже");
    return;
  }

  if (actionButton.dataset.action === "add-template-exercise") {
    const form = actionButton.closest("[data-template-form]");
    const exerciseId = actionButton.dataset.exerciseId;

    if (form && exerciseId) {
      const formValues = readTemplateForm(form);

      if (!formValues.selectedExerciseIds.includes(exerciseId)) {
        updateTemplateDraftFromForm(form, {
          selectedExerciseIds: [...formValues.selectedExerciseIds, exerciseId],
        });
      }
    }

    return;
  }

  if (actionButton.dataset.action === "remove-template-exercise") {
    const form = actionButton.closest("[data-template-form]");
    const exerciseId = actionButton.dataset.exerciseId;

    if (form && exerciseId) {
      const formValues = readTemplateForm(form);

      updateTemplateDraftFromForm(form, {
        selectedExerciseIds: formValues.selectedExerciseIds.filter((selectedExerciseId) => selectedExerciseId !== exerciseId),
      });
    }

    return;
  }

  if (actionButton.dataset.action === "open-template-muscle-group") {
    const muscleGroupId = actionButton.dataset.muscleGroupId;

    if (muscleGroupId) {
      navigate(
        {
          activeTab: "plan",
          planView: {
            screen: "muscle-templates",
            muscleGroupId,
          },
        },
        {
          backTarget: "plan-overview",
          historyMode: "push",
        },
      );
    }

    return;
  }

  if (actionButton.dataset.action === "open-create-template") {
    const muscleGroupId = actionButton.dataset.muscleGroupId;

    if (muscleGroupId) {
      navigate(
        {
          activeTab: "plan",
          planView: {
            screen: "create-template",
            muscleGroupId,
          },
          templateDraft: createTemplateDraft(),
        },
        {
          backTarget: `muscle-templates:${muscleGroupId}`,
          historyMode: "push",
        },
      );
    }

    return;
  }

  if (actionButton.dataset.action === "edit-template") {
    const templateId = actionButton.dataset.templateId;
    const template = state.data?.exerciseTemplates.find((item) => item.id === templateId);

    if (!template) {
      showNotice("error", "Шаблон не найден");
      return;
    }

    navigate(
      {
        activeTab: "plan",
        planView: {
          screen: "edit-template",
          muscleGroupId: template.muscleGroupId,
          templateId: template.id,
        },
        templateDraft: createTemplateDraft({
          name: template.name,
          selectedExerciseIds: [...template.exerciseIds],
          isDefault: Boolean(template.isDefault),
        }),
      },
      {
        backTarget: `muscle-templates:${template.muscleGroupId}`,
        historyMode: "push",
      },
    );
    return;
  }

  if (actionButton.dataset.action === "open-exercise-muscle-group") {
    const muscleGroupId = actionButton.dataset.muscleGroupId;

    if (muscleGroupId) {
      navigate(
        {
          activeTab: "plan",
          planView: {
            screen: "muscle-exercises",
            muscleGroupId,
          },
        },
        {
          backTarget: "plan-overview",
          historyMode: "push",
        },
      );
    }

    return;
  }

  if (actionButton.dataset.action === "open-create-exercise") {
    const muscleGroupId = actionButton.dataset.muscleGroupId;

    if (muscleGroupId) {
      navigate(
        {
          activeTab: "plan",
          planView: {
            screen: "create-exercise",
            muscleGroupId,
          },
          exerciseDraft: createExerciseDraft(),
        },
        {
          backTarget: `muscle-exercises:${muscleGroupId}`,
          historyMode: "push",
        },
      );
    }

    return;
  }

  if (actionButton.dataset.action === "edit-exercise") {
    const exerciseId = actionButton.dataset.exerciseId;
    const exercise = state.data?.exercises.find((item) => item.id === exerciseId);

    if (!exercise) {
      showNotice("error", "Упражнение не найдено");
      return;
    }

    navigate(
      {
        activeTab: "plan",
        planView: {
          screen: "edit-exercise",
          muscleGroupId: exercise.muscleGroupId,
          exerciseId: exercise.id,
        },
        exerciseDraft: createExerciseDraft({
          name: exercise.name,
        }),
      },
      {
        backTarget: `muscle-exercises:${exercise.muscleGroupId}`,
        historyMode: "push",
      },
    );
    return;
  }

  if (actionButton.dataset.action === "delete-template") {
    await handleDeleteTemplate(actionButton.dataset.templateId);
    return;
  }

  if (actionButton.dataset.action === "delete-exercise") {
    await handleDeleteExercise(actionButton.dataset.exerciseId);
    return;
  }

  if (actionButton.dataset.action === "go-back" || actionButton.dataset.action === "back-to-plan") {
    if (isAppHistoryState(window.history.state) && window.history.state.backTarget) {
      saveCurrentScrollPosition();
      window.history.back();
    } else {
      if (state.activeTab === "home" && state.homeView?.screen === "workout-preparation") {
        navigate({
          activeTab: "home",
          homeView: createHomeOverviewView(),
        });
        return;
      }

      let fallbackPlanView = createPlanOverviewView();

      if (
        (state.planView?.screen === "create-template" || state.planView?.screen === "edit-template") &&
        state.planView.muscleGroupId
      ) {
        fallbackPlanView = {
          screen: "muscle-templates",
          muscleGroupId: state.planView.muscleGroupId,
        };
      }

      if (
        (state.planView?.screen === "create-exercise" || state.planView?.screen === "edit-exercise") &&
        state.planView.muscleGroupId
      ) {
        fallbackPlanView = {
          screen: "muscle-exercises",
          muscleGroupId: state.planView.muscleGroupId,
        };
      }

      navigate({
        activeTab: "plan",
        planView: fallbackPlanView,
        exerciseDraft: createExerciseDraft(),
        templateDraft: createTemplateDraft(),
      });
    }

    return;
  }

  if (actionButton.dataset.action === "export-data") {
    await handleExportData();
    return;
  }

  if (actionButton.dataset.action === "clear-workouts") {
    await handleClearWorkoutLogs();
  }
});

document.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-template-drag-handle]");

  if (!handle || event.button > 0) {
    return;
  }

  const item = handle.closest("[data-selected-exercise-id]");
  const list = item?.closest("[data-selected-exercise-list]");
  const form = item?.closest("[data-template-form]");

  if (!item || !list || !form) {
    return;
  }

  event.preventDefault();

  templateDragState = {
    form,
    handle,
    item,
    list,
    pointerId: event.pointerId,
  };

  item.classList.add("is-dragging");
  list.classList.add("is-dragging");

  try {
    handle.setPointerCapture(event.pointerId);
  } catch {}
});

document.addEventListener("pointermove", (event) => {
  if (!templateDragState || event.pointerId !== templateDragState.pointerId) {
    return;
  }

  event.preventDefault();

  const { item, list } = templateDragState;
  const afterElement = getTemplateDragAfterElement(list, event.clientY);

  if (afterElement) {
    list.insertBefore(item, afterElement);
  } else {
    list.appendChild(item);
  }

  updateSelectedExerciseNumbers(list);
});

document.addEventListener("pointerup", (event) => {
  if (templateDragState && event.pointerId === templateDragState.pointerId) {
    finishTemplateDrag();
  }
});

document.addEventListener("pointercancel", (event) => {
  if (templateDragState && event.pointerId === templateDragState.pointerId) {
    finishTemplateDrag();
  }
});

document.addEventListener("submit", async (event) => {
  const templateForm = event.target.closest("[data-template-form]");
  const exerciseForm = event.target.closest("[data-exercise-form]");

  if (!templateForm && !exerciseForm) {
    return;
  }

  event.preventDefault();

  if (templateForm) {
    await handleSaveTemplate(templateForm);
    return;
  }

  await handleSaveExercise(exerciseForm);
});

document.addEventListener("input", (event) => {
  const templateForm = event.target.closest("[data-template-form]");
  const exerciseForm = event.target.closest("[data-exercise-form]");

  if (templateForm) {
    syncTemplateDraftFromForm(templateForm);
  }

  if (exerciseForm) {
    syncExerciseDraftFromForm(exerciseForm);
  }
});

document.addEventListener("change", (event) => {
  const templateForm = event.target.closest("[data-template-form]");
  const exerciseForm = event.target.closest("[data-exercise-form]");

  if (templateForm) {
    syncTemplateDraftFromForm(templateForm);
  }

  if (exerciseForm) {
    syncExerciseDraftFromForm(exerciseForm);
  }
});

render(state);
refreshData().catch((error) => {
  console.error(error);
  setState({ error, isLoading: false });
});
