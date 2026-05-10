import {
  buildCycleItems,
  buildExerciseCreationData,
  buildExerciseEditingData,
  buildExerciseSummariesByMuscleGroup,
  buildExercisesForMuscleGroup,
  buildTemplateCreationData,
  buildTemplateEditingData,
  buildTemplateSummariesByMuscleGroup,
  buildTemplatesForMuscleGroup,
  buildWorkoutGroupCards,
  buildWorkoutPreparationData,
  getCycleProgress,
} from "../domain/selectors.js";
import { icon } from "./icons.js";

const tabs = [
  { id: "home", label: "Главная", iconName: "home" },
  { id: "plan", label: "План", iconName: "plan" },
  { id: "journal", label: "Журнал", iconName: "journal" },
];

const workoutIllustrations = [
  "./src/assets/illustrations/gym1.svg",
  "./src/assets/illustrations/gym2.svg",
  "./src/assets/illustrations/gym3.svg",
];

const editIconSrc = "./src/assets/icons/edit.svg";

const tabIds = tabs.map((tab) => tab.id);

let mountedViewMode = null;
let renderedDataRef = null;
let renderedHomeViewKey = null;
let renderedPlanViewKey = null;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function pluralRu(count, forms) {
  const absoluteCount = Math.abs(count) % 100;
  const lastDigit = absoluteCount % 10;

  if (absoluteCount > 10 && absoluteCount < 20) return forms[2];
  if (lastDigit > 1 && lastDigit < 5) return forms[1];
  if (lastDigit === 1) return forms[0];
  return forms[2];
}

function startOfLocalDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatRelativeWorkoutDate(dateValue, emptyLabel = "ещё не было") {
  if (!dateValue) {
    return emptyLabel;
  }

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return emptyLabel;
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const today = startOfLocalDay(new Date());
  const workoutDay = startOfLocalDay(date);
  const diffDays = Math.max(0, Math.round((today.getTime() - workoutDay.getTime()) / dayMs));

  if (diffDays === 0) {
    return "сегодня";
  }

  if (diffDays === 1) {
    return "вчера";
  }

  if (diffDays <= 30) {
    return `${diffDays} ${pluralRu(diffDays, ["день", "дня", "дней"])} назад`;
  }

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });
}

function formatLastWorkoutLabel(dateValue) {
  if (!dateValue) {
    return "Ещё не было";
  }

  return `Было: ${formatRelativeWorkoutDate(dateValue)}`;
}

function formatWorkoutDate(dateValue) {
  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
  });
}

function formatWeightValue(weightKg) {
  const weight = Number(weightKg);

  if (Number.isNaN(weight)) {
    return String(weightKg);
  }

  return Number.isInteger(weight) ? String(weight) : String(weight).replace(".", ",");
}

function formatLastSetResult(lastSet) {
  if (!lastSet) {
    return "последний: ещё не было";
  }

  return `последний: ${formatWeightValue(lastSet.weightKg)}×${lastSet.reps}`;
}

function renderNotice(notice) {
  if (!notice) return "";

  return `
    <div class="notice notice-${escapeHtml(notice.type)}" role="status">
      ${escapeHtml(notice.text)}
    </div>
  `;
}

function renderInstallButton(state) {
  if (state.isStandalone || state.activeTab !== "home") {
    return "";
  }

  return `
    <button class="install-app-button ${state.canInstall ? "is-ready" : ""}" type="button" data-action="install-app" aria-label="Установить приложение" title="Установить приложение">
      ${icon("install")}
    </button>
  `;
}

function renderClickIndicator() {
  return `
    <svg class="click-indicator" viewBox="0 0 26 22" width="26" height="22" aria-hidden="true" focusable="false">
      <line x1="4" y1="5" x2="24" y2="5"></line>
      <line x1="4" y1="11" x2="24" y2="11"></line>
      <line x1="4" y1="17" x2="24" y2="17"></line>
    </svg>
  `;
}

function renderWorkoutName(name) {
  const nameParts = name
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);

  return `
    <h2 class="workout-name-stack ${nameParts.length <= 1 ? "is-single-name" : ""}" aria-label="${escapeHtml(name)}">
      ${nameParts
        .map((part) => `<span class="workout-name-line">${escapeHtml(part)}</span>`)
        .join("")}
    </h2>
  `;
}

function renderWorkoutCard(card) {
  const illustrationIndex = card.workoutGroup.orderIndex + 1;
  const illustrationSrc = workoutIllustrations[card.workoutGroup.orderIndex];
  const lastWorkoutLabel = formatLastWorkoutLabel(card.lastWorkoutDate);

  return `
    <button class="workout-card workout-card-button" type="button" data-action="open-workout-preparation" data-workout-group-id="${escapeHtml(card.workoutGroup.id)}" data-illustration="${illustrationIndex}">
      <div class="workout-card-content">
        <div class="workout-card-copy">
          ${renderWorkoutName(card.workoutGroup.name)}
        </div>
        <span class="workout-last-label ${card.lastWorkoutDate ? "" : "is-empty"}">
          ${escapeHtml(lastWorkoutLabel)}
        </span>
      </div>
      ${
        illustrationSrc
          ? `<img class="workout-card-image" src="${illustrationSrc}" alt="" aria-hidden="true" />`
          : ""
      }
    </button>
  `;
}

function renderHome(data, homeView) {
  if (homeView?.screen === "workout-preparation") {
    return renderWorkoutPreparation(data, homeView.workoutGroupId);
  }

  const workoutCards = buildWorkoutGroupCards(data);
  const cycleProgress = getCycleProgress(data);
  const completedPercent =
    cycleProgress.totalCount > 0
      ? Math.round((cycleProgress.completedCount / cycleProgress.totalCount) * 100)
      : 0;

  return `
    <section class="screen home-screen">
      <header class="screen-header">
        <h1>Главная</h1>
      </header>

      <section class="cycle-summary">
        <div class="cycle-summary-main">
          <div>
            <span class="summary-label">Тренировочный цикл</span>
            <strong>${cycleProgress.completedCount} из ${cycleProgress.totalCount} выполнено</strong>
          </div>
        </div>
        <div class="progress-track" role="progressbar" aria-label="Прогресс тренировочного цикла" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${completedPercent}">
          <span style="width: ${completedPercent}%"></span>
        </div>
      </section>

      <div class="home-section-title">
        <span>Выбери тренировку для старта</span>
      </div>

      <div class="workout-list home-workout-list">
        ${workoutCards.map(renderWorkoutCard).join("")}
      </div>
    </section>
  `;
}

function renderSelectChevron() {
  return `<span class="select-chevron" aria-hidden="true"></span>`;
}

function renderPreparationTemplateRow(row, workoutGroupId) {
  return `
    <button class="plan-row prep-template-row prep-template-select" type="button" data-action="open-template-selector" data-workout-group-id="${escapeHtml(workoutGroupId)}" data-muscle-group-id="${escapeHtml(row.muscleGroup.id)}">
      <span class="prep-template-title">
        <strong>${escapeHtml(row.muscleGroup.name)}:</strong>
        <span class="${row.template.isMissing ? "is-missing" : ""}">${escapeHtml(row.template.name)}</span>
      </span>
      ${renderSelectChevron()}
    </button>
  `;
}

function renderPreparationExercise(exercise) {
  return `
    <li class="prep-exercise-row ${exercise.isMissing ? "is-missing" : ""}">
      <strong>${escapeHtml(exercise.name)}</strong>
      <span>${escapeHtml(formatLastSetResult(exercise.lastSet))}</span>
    </li>
  `;
}

function renderPreparationPlanSection(section) {
  return `
    <div class="prep-plan-group">
      <div class="prep-group-title">
        <strong>${escapeHtml(section.muscleGroup.name)}</strong>
      </div>
      ${
        section.exercises.length > 0
          ? `
            <ol class="prep-exercise-list">
              ${section.exercises.map(renderPreparationExercise).join("")}
            </ol>
          `
          : `
            <div class="empty-state compact-empty-state">
              <h2>В шаблоне нет упражнений</h2>
            </div>
          `
      }
    </div>
  `;
}

function renderPreviousWorkoutSection(section) {
  const exerciseNames =
    section.exerciseNames.length > 0 ? section.exerciseNames.join(", ") : "Нет списка упражнений";

  return `
    <div class="previous-workout-group">
      <strong>${escapeHtml(section.muscleGroup.name)} ${escapeHtml(section.templateName)}</strong>
      <p>${escapeHtml(exerciseNames)}</p>
    </div>
  `;
}

function renderPreviousWorkoutBlock(previousWorkout) {
  if (!previousWorkout) {
    return `
      <section class="panel plan-section">
        <div class="section-title">
          <span>Прошлая тренировка</span>
        </div>
        <div class="empty-state compact-empty-state">
          <h2>Прошлых тренировок ещё нет</h2>
        </div>
      </section>
    `;
  }

  return `
    <section class="panel plan-section">
      <div class="section-title">
        <span>Прошлая тренировка</span>
      </div>
      <div class="previous-workout-card">
        <strong class="previous-workout-date">${escapeHtml(formatWorkoutDate(previousWorkout.date))}</strong>
        <span class="previous-workout-label">Шаблоны</span>
        <div class="previous-workout-list">
          ${previousWorkout.sections.map(renderPreviousWorkoutSection).join("")}
        </div>
      </div>
      <button class="action-button" type="button" data-action="open-full-workout-log" data-workout-log-id="${escapeHtml(previousWorkout.id ?? "")}">
        <span>Открыть полностью</span>
      </button>
    </section>
  `;
}

function renderTemplateSelectOption(template, selector) {
  return `
    <button class="template-select-option ${template.isSelected ? "is-selected" : ""}" type="button" data-action="select-prep-template" data-workout-group-id="${escapeHtml(selector.workoutGroupId)}" data-muscle-group-id="${escapeHtml(selector.muscleGroupId)}" data-template-id="${escapeHtml(template.id)}">
      <span>${escapeHtml(template.name)}</span>
      ${template.isSelected ? `<span class="template-select-check" aria-hidden="true">✓</span>` : ""}
    </button>
  `;
}

function renderTemplateSelectorSheet(state) {
  const selector = state.templateSelector;

  if (!selector || !state.data) {
    return "";
  }

  const details = buildWorkoutPreparationData(state.data, selector.workoutGroupId);
  const row = details.templateRows.find(
    (item) => item.muscleGroup.id === selector.muscleGroupId,
  );

  if (!details.workoutGroup || !row) {
    return "";
  }

  return `
    <div class="template-select-layer" role="presentation">
      <button class="template-select-backdrop" type="button" data-action="close-template-selector" aria-label="Закрыть выбор шаблона"></button>
      <section class="template-select-sheet" role="dialog" aria-modal="true" aria-label="Выбор шаблона">
        <div class="template-select-handle" aria-hidden="true"></div>
        <div class="template-select-list">
          ${
            row.availableTemplates.length > 0
              ? row.availableTemplates.map((template) => renderTemplateSelectOption(template, selector)).join("")
              : `<div class="empty-state compact-empty-state"><h2>Шаблонов ещё нет</h2></div>`
          }
        </div>
      </section>
    </div>
  `;
}

function renderWorkoutPreparation(data, workoutGroupId) {
  const details = buildWorkoutPreparationData(data, workoutGroupId);

  if (!details.workoutGroup) {
    return `
      <section class="screen workout-prep-screen">
        <button class="back-button" type="button" data-action="go-back">Назад</button>
        <div class="empty-state error-state">
          <h1>Тренировка не найдена</h1>
          <p>Вернись на главную и выбери тренировку ещё раз.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen workout-prep-screen">
      <button class="back-button" type="button" data-action="go-back">Назад</button>

      <header class="screen-header">
        <h1>${escapeHtml(details.workoutGroup.name)}</h1>
        <p class="screen-subtitle">Последний раз: ${escapeHtml(formatRelativeWorkoutDate(details.lastWorkoutDate))}</p>
      </header>

      <section class="panel plan-section">
        <div class="section-title">
          <span>Шаблоны</span>
        </div>
        <div class="plan-list">
          ${details.templateRows
            .map((row) => renderPreparationTemplateRow(row, details.workoutGroup.id))
            .join("")}
        </div>
      </section>

      <button class="action-button" type="button" data-action="start-workout" data-workout-group-id="${escapeHtml(details.workoutGroup.id)}">
        <span>Начать тренировку</span>
      </button>

      <section class="panel plan-section">
        <div class="section-title">
          <span>План тренировки</span>
        </div>
        <div class="prep-plan-list">
          ${details.planSections.map(renderPreparationPlanSection).join("")}
        </div>
      </section>

      ${renderPreviousWorkoutBlock(details.previousWorkout)}
    </section>
  `;
}

function renderCycleSection(data) {
  const cycleItems = buildCycleItems(data);

  return `
    <section class="panel plan-section">
      <div class="section-title">
        <span>Тренировочный цикл</span>
        <small>${cycleItems.length} тренировки</small>
      </div>
      <div class="plan-list">
        ${cycleItems
          .map(
            (item) => `
              <div class="plan-row plan-cycle-row">
                <strong>${escapeHtml(item.workoutGroup.name)}</strong>
                ${renderClickIndicator()}
              </div>
            `,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderTemplatesSection(data) {
  const templateGroups = buildTemplateSummariesByMuscleGroup(data);

  return `
    <section class="panel plan-section">
      <div class="section-title">
        <span>Шаблоны упражнений</span>
      </div>
      <div class="plan-summary-grid">
        ${templateGroups
          .map(
            (group) => `
              <button class="plan-summary-card plan-summary-button" type="button" data-action="open-template-muscle-group" data-muscle-group-id="${escapeHtml(group.muscleGroup.id)}">
                <div class="plan-summary-card-copy">
                  <strong>${escapeHtml(group.muscleGroup.name)}</strong>
                  <span>${group.templateCount} ${pluralRu(group.templateCount, ["шаблон", "шаблона", "шаблонов"])}</span>
                </div>
                ${renderClickIndicator()}
              </button>
            `,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderTemplateExercise(exercise) {
  return `
    <li class="plan-row template-exercise-item ${exercise.isMissing ? "is-missing" : ""}">
      ${escapeHtml(exercise.name)}
    </li>
  `;
}

function renderTemplateCard(template) {
  return `
    <article class="template-card">
      <div class="template-card-topline">
        <h2>${escapeHtml(template.name)}</h2>
        <button class="template-edit-button" type="button" data-action="edit-template" data-template-id="${escapeHtml(template.id)}" aria-label="Редактировать шаблон ${escapeHtml(template.name)}">
          <img src="${editIconSrc}" alt="" aria-hidden="true" />
        </button>
      </div>
      <div class="template-exercise-block">
        <ol class="template-exercise-list">
          ${template.exercises.map(renderTemplateExercise).join("")}
        </ol>
      </div>
    </article>
  `;
}

function renderMuscleTemplatesScreen(data, muscleGroupId) {
  const details = buildTemplatesForMuscleGroup(data, muscleGroupId);

  if (!details.muscleGroup) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">Назад</button>
        <div class="empty-state error-state">
          <h1>Мышечная группа не найдена</h1>
          <p>Вернись в план и выбери группу ещё раз.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">Назад</button>

      <header class="screen-header">
        <h1>Шаблоны: ${escapeHtml(details.muscleGroup.name)}</h1>
      </header>

      <div class="template-list">
        ${
          details.templates.length > 0
            ? details.templates.map(renderTemplateCard).join("")
            : `<div class="empty-state"><h2>Пока нет шаблонов</h2></div>`
        }
      </div>

      <button class="action-button create-template-button" type="button" data-action="open-create-template" data-muscle-group-id="${escapeHtml(details.muscleGroup.id)}">
        <span>Создать шаблон</span>
      </button>
    </section>
  `;
}

function renderDragGrip() {
  return `
    <span class="template-drag-grip" aria-hidden="true">
      <span></span>
      <span></span>
      <span></span>
      <span></span>
    </span>
  `;
}

function getTemplateSelectedExercises(details, draft) {
  const exercisesById = new Map(details.exercises.map((exercise) => [exercise.id, exercise]));

  return draft.selectedExerciseIds.map(
    (exerciseId) =>
      exercisesById.get(exerciseId) ?? {
        id: exerciseId,
        name: "Упражнение не найдено",
        isMissing: true,
      },
  );
}

function renderSelectedTemplateExercise(exercise, index) {
  return `
    <div class="plan-row template-selected-item ${exercise.isMissing ? "is-missing" : ""}" data-selected-exercise-id="${escapeHtml(exercise.id)}">
      <input type="hidden" name="exerciseIds" value="${escapeHtml(exercise.id)}" data-selected-exercise-input />
      <button class="template-drag-handle" type="button" data-template-drag-handle aria-label="Перетащить упражнение ${escapeHtml(exercise.name)}">
        ${renderDragGrip()}
      </button>
      <span class="template-selected-number" data-selected-exercise-number>${index + 1}</span>
      <span class="template-selected-name">${escapeHtml(exercise.name)}</span>
      <button class="template-remove-button" type="button" data-action="remove-template-exercise" data-exercise-id="${escapeHtml(exercise.id)}" aria-label="Убрать упражнение ${escapeHtml(exercise.name)}"></button>
    </div>
  `;
}

function renderBaseTemplateExercise(exercise, draft) {
  const isSelected = draft.selectedExerciseIds.includes(exercise.id);

  return `
    <button class="plan-row template-base-exercise-button ${isSelected ? "is-selected" : ""}" type="button" data-action="add-template-exercise" data-exercise-id="${escapeHtml(exercise.id)}" ${isSelected ? "disabled" : ""}>
      <span class="template-choice-name">${escapeHtml(exercise.name)}</span>
      ${isSelected ? `<span class="template-base-status">Добавлено</span>` : ""}
    </button>
  `;
}

function renderDefaultTemplateChoice(draft) {
  return `
    <label class="plan-row template-choice-row default-template-row">
      <input class="template-choice-input" type="checkbox" name="isDefault" value="true" ${draft.isDefault ? "checked" : ""} />
      <span class="template-choice-box" aria-hidden="true"></span>
      <span class="template-choice-name">По умолчанию</span>
    </label>
  `;
}

function renderTemplateExerciseBuilder(details, draft) {
  const selectedExercises = getTemplateSelectedExercises(details, draft);

  return `
    <section class="panel plan-section template-builder-section">
      <div class="section-title">
        <span>Выбранные упражнения</span>
      </div>
      <div class="template-builder-scroll" data-selected-exercise-list>
        ${
          selectedExercises.length > 0
            ? selectedExercises.map(renderSelectedTemplateExercise).join("")
            : `<div class="template-builder-empty">Выбери упражнения ниже</div>`
        }
      </div>
    </section>

    <section class="panel plan-section template-builder-section">
      <div class="section-title">
        <span>База упражнений</span>
      </div>
      <div class="template-builder-scroll">
        <div class="template-base-list">
          ${
            details.exercises.length > 0
              ? details.exercises.map((exercise) => renderBaseTemplateExercise(exercise, draft)).join("")
              : `<div class="template-builder-empty">В базе пока нет упражнений</div>`
          }
        </div>
      </div>
    </section>
  `;
}

function renderCreateTemplateScreen(data, muscleGroupId, draft) {
  const details = buildTemplateCreationData(data, muscleGroupId);

  if (!details.muscleGroup) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">\u041d\u0430\u0437\u0430\u0434</button>
        <div class="empty-state error-state">
          <h1>\u041c\u044b\u0448\u0435\u0447\u043d\u0430\u044f \u0433\u0440\u0443\u043f\u043f\u0430 \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d\u0430</h1>
          <p>\u0412\u0435\u0440\u043d\u0438\u0441\u044c \u043d\u0430\u0437\u0430\u0434 \u0438 \u0432\u044b\u0431\u0435\u0440\u0438 \u0433\u0440\u0443\u043f\u043f\u0443 \u0435\u0449\u0451 \u0440\u0430\u0437.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">\u041d\u0430\u0437\u0430\u0434</button>

      <header class="screen-header">
        <h1>\u0428\u0430\u0431\u043b\u043e\u043d: ${escapeHtml(details.muscleGroup.name)}</h1>
      </header>

      <form class="template-form" data-template-form>
        <label class="form-field">
          <input class="form-input" type="text" name="templateName" placeholder="\u041d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u0448\u0430\u0431\u043b\u043e\u043d\u0430" value="${escapeHtml(draft.name)}" autocomplete="off" />
        </label>

        <div class="template-choice-list">
          ${renderDefaultTemplateChoice(draft)}
        </div>

        ${renderTemplateExerciseBuilder(details, draft)}

        <button class="action-button" type="submit">
          <span>\u0421\u043e\u0445\u0440\u0430\u043d\u0438\u0442\u044c \u0448\u0430\u0431\u043b\u043e\u043d</span>
        </button>
      </form>
    </section>
  `;
}

function renderEditTemplateScreen(data, templateId, draft) {
  const details = buildTemplateEditingData(data, templateId);

  if (!details.muscleGroup || !details.template) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">\u041d\u0430\u0437\u0430\u0434</button>
        <div class="empty-state error-state">
          <h1>\u0428\u0430\u0431\u043b\u043e\u043d \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d</h1>
          <p>\u0412\u0435\u0440\u043d\u0438\u0441\u044c \u043d\u0430\u0437\u0430\u0434 \u0438 \u0432\u044b\u0431\u0435\u0440\u0438 \u0448\u0430\u0431\u043b\u043e\u043d \u0435\u0449\u0451 \u0440\u0430\u0437.</p>
        </div>
      </section>
    `;
  }

  const templateNameInput = details.template.isProtected
    ? `<input class="form-input" type="text" name="templateName" placeholder="\u041d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u0448\u0430\u0431\u043b\u043e\u043d\u0430" value="${escapeHtml(details.template.name)}" autocomplete="off" readonly aria-readonly="true" />`
    : `<input class="form-input" type="text" name="templateName" placeholder="\u041d\u0430\u0437\u0432\u0430\u043d\u0438\u0435 \u0448\u0430\u0431\u043b\u043e\u043d\u0430" value="${escapeHtml(draft.name)}" autocomplete="off" />`;

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">\u041d\u0430\u0437\u0430\u0434</button>

      <header class="screen-header">
        <h1>\u0428\u0430\u0431\u043b\u043e\u043d: ${escapeHtml(details.muscleGroup.name)}</h1>
      </header>

      <form class="template-form" data-template-form>
        <label class="form-field">
          ${templateNameInput}
        </label>

        <div class="template-choice-list">
          ${renderDefaultTemplateChoice(draft)}
        </div>

        ${renderTemplateExerciseBuilder(details, draft)}

        <button class="action-button" type="submit">
          <span>\u0421\u043e\u0445\u0440\u0430\u043d\u0438\u0442\u044c \u0448\u0430\u0431\u043b\u043e\u043d</span>
        </button>
        ${
          details.template.isProtected
            ? ""
            : `
              <button class="action-button danger-action" type="button" data-action="delete-template" data-template-id="${escapeHtml(details.template.id)}">
                <span>\u0423\u0434\u0430\u043b\u0438\u0442\u044c \u0448\u0430\u0431\u043b\u043e\u043d</span>
              </button>
            `
        }
      </form>
    </section>
  `;
}

function renderExerciseCard(exercise) {
  return `
    <article class="template-card">
      <div class="template-card-topline">
        <h2>${escapeHtml(exercise.name)}</h2>
        <button class="template-edit-button" type="button" data-action="edit-exercise" data-exercise-id="${escapeHtml(exercise.id)}" aria-label="Редактировать упражнение ${escapeHtml(exercise.name)}">
          <img src="${editIconSrc}" alt="" aria-hidden="true" />
        </button>
      </div>
    </article>
  `;
}

function renderMuscleExercisesScreen(data, muscleGroupId) {
  const details = buildExercisesForMuscleGroup(data, muscleGroupId);

  if (!details.muscleGroup) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">Назад</button>
        <div class="empty-state error-state">
          <h1>Мышечная группа не найдена</h1>
          <p>Вернись в план и выбери группу ещё раз.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">Назад</button>

      <header class="screen-header">
        <h1>База: ${escapeHtml(details.muscleGroup.name)}</h1>
      </header>

      <div class="template-list">
        ${
          details.exercises.length > 0
            ? details.exercises.map(renderExerciseCard).join("")
            : `<div class="empty-state"><h2>Пока нет упражнений</h2></div>`
        }
      </div>

      <button class="action-button create-template-button" type="button" data-action="open-create-exercise" data-muscle-group-id="${escapeHtml(details.muscleGroup.id)}">
        <span>Добавить упражнение</span>
      </button>
    </section>
  `;
}

function renderCreateExerciseScreen(data, muscleGroupId, draft) {
  const details = buildExerciseCreationData(data, muscleGroupId);

  if (!details.muscleGroup) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">Назад</button>
        <div class="empty-state error-state">
          <h1>Мышечная группа не найдена</h1>
          <p>Вернись назад и выбери группу ещё раз.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">Назад</button>

      <header class="screen-header">
        <h1>Новая запись: ${escapeHtml(details.muscleGroup.name)}</h1>
      </header>

      <form class="template-form" data-exercise-form>
        <label class="form-field">
          <input class="form-input" type="text" name="exerciseName" placeholder="Название упражнения" value="${escapeHtml(draft.name)}" autocomplete="off" />
        </label>

        <button class="action-button" type="submit">
          <span>Сохранить упражнение</span>
        </button>
      </form>
    </section>
  `;
}

function renderEditExerciseScreen(data, exerciseId, draft) {
  const details = buildExerciseEditingData(data, exerciseId);

  if (!details.muscleGroup || !details.exercise) {
    return `
      <section class="screen plan-screen">
        <button class="back-button" type="button" data-action="go-back">Назад</button>
        <div class="empty-state error-state">
          <h1>Упражнение не найдено</h1>
          <p>Вернись назад и выбери упражнение ещё раз.</p>
        </div>
      </section>
    `;
  }

  return `
    <section class="screen plan-screen">
      <button class="back-button" type="button" data-action="go-back">Назад</button>

      <header class="screen-header">
        <h1>Редактировать упражнение</h1>
      </header>

      <form class="template-form" data-exercise-form>
        <label class="form-field">
          <input class="form-input" type="text" name="exerciseName" placeholder="Название упражнения" value="${escapeHtml(draft.name)}" autocomplete="off" />
        </label>

        <button class="action-button" type="submit">
          <span>Сохранить упражнение</span>
        </button>
        <button class="action-button danger-action" type="button" data-action="delete-exercise" data-exercise-id="${escapeHtml(details.exercise.id)}">
          <span>Удалить упражнение</span>
        </button>
      </form>
    </section>
  `;
}

function renderExercisesSection(data) {
  const exerciseGroups = buildExerciseSummariesByMuscleGroup(data);

  return `
    <section class="panel plan-section">
      <div class="section-title">
        <span>База упражнений</span>
      </div>
      <div class="plan-summary-grid">
        ${exerciseGroups
          .map(
            (group) => `
              <button class="plan-summary-card plan-summary-button" type="button" data-action="open-exercise-muscle-group" data-muscle-group-id="${escapeHtml(group.muscleGroup.id)}">
                <div class="plan-summary-card-copy">
                  <strong>${escapeHtml(group.muscleGroup.name)}</strong>
                  <span>${group.exerciseCount} упр.</span>
                </div>
                ${renderClickIndicator()}
              </button>
            `,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderDataSection() {
  return `
    <section class="panel plan-section data-section">
      <div class="section-title">
        <span>Данные</span>
      </div>
      <div class="action-grid">
        <button class="action-button" type="button" data-action="export-data">
          ${icon("download")}
          <span>Экспорт данных</span>
        </button>
        <button class="action-button" type="button" disabled title="Будет добавлено позже">
          ${icon("upload")}
          <span>Импорт данных</span>
        </button>
        <button class="action-button danger-action" type="button" data-action="clear-workouts">
          ${icon("trash")}
          <span>Очистить тренировки</span>
        </button>
      </div>
    </section>
  `;
}

function renderPlan(data, planView, templateDraft, exerciseDraft) {
  if (planView?.screen === "muscle-templates") {
    return renderMuscleTemplatesScreen(data, planView.muscleGroupId);
  }

  if (planView?.screen === "create-template") {
    return renderCreateTemplateScreen(data, planView.muscleGroupId, templateDraft);
  }

  if (planView?.screen === "edit-template") {
    return renderEditTemplateScreen(data, planView.templateId, templateDraft);
  }

  if (planView?.screen === "muscle-exercises") {
    return renderMuscleExercisesScreen(data, planView.muscleGroupId);
  }

  if (planView?.screen === "create-exercise") {
    return renderCreateExerciseScreen(data, planView.muscleGroupId, exerciseDraft);
  }

  if (planView?.screen === "edit-exercise") {
    return renderEditExerciseScreen(data, planView.exerciseId, exerciseDraft);
  }

  return `
    <section class="screen plan-screen">
      <header class="screen-header">
        <h1>План</h1>
        <p class="screen-subtitle">Настройка тренировок, шаблонов и упражнений</p>
      </header>

      ${renderCycleSection(data)}
      ${renderTemplatesSection(data)}
      ${renderExercisesSection(data)}
      ${renderDataSection()}
    </section>
  `;
}

function renderJournal(data) {
  const logs = [...data.workoutLogs].sort((a, b) => new Date(b.date) - new Date(a.date));

  return `
    <section class="screen">
      <header class="screen-header">
        <h1>Журнал</h1>
      </header>

      ${
        logs.length === 0
          ? `
            <div class="empty-state">
              ${icon("journal")}
              <h2>Пока нет завершённых тренировок</h2>
            </div>
          `
          : `
            <div class="workout-list">
              ${logs
                .map(
                  (log) => `
                    <article class="workout-card">
                      <div class="card-topline">
                        <h2>${escapeHtml(log.workoutGroupSnapshot?.name ?? "Тренировка")}</h2>
                        <span class="muted">${escapeHtml(new Date(log.date).toLocaleDateString("ru-RU"))}</span>
                      </div>
                    </article>
                  `,
                )
                .join("")}
            </div>
          `
      }
    </section>
  `;
}

function renderLoading() {
  return `
    <section class="screen loading-screen">
      <div class="loader"></div>
      <p>Загружаю данные</p>
    </section>
  `;
}

function renderError(error) {
  return `
    <section class="screen">
      <div class="empty-state error-state">
        <h1>Не удалось загрузить приложение</h1>
        <p>${escapeHtml(error?.message ?? "Неизвестная ошибка")}</p>
      </div>
    </section>
  `;
}

function renderView(state) {
  if (state.isLoading) return renderLoading();
  if (state.error) return renderError(state.error);
  if (state.activeTab === "plan") {
    return renderPlan(state.data, state.planView, state.templateDraft, state.exerciseDraft);
  }
  if (state.activeTab === "journal") return renderJournal(state.data);
  return renderHome(state.data, state.homeView);
}

function getHomeViewKey(homeView) {
  return [homeView?.screen ?? "overview", homeView?.workoutGroupId ?? ""].join(":");
}

function getPlanViewKey(planView, templateDraft, exerciseDraft) {
  return [
    planView?.screen ?? "overview",
    planView?.muscleGroupId ?? "",
    planView?.templateId ?? "",
    planView?.exerciseId ?? "",
    templateDraft?.name ?? "",
    templateDraft?.isDefault ? "default" : "",
    templateDraft?.error ?? "",
    ...(templateDraft?.selectedExerciseIds ?? []),
    exerciseDraft?.name ?? "",
    exerciseDraft?.error ?? "",
  ].join(":");
}

function renderTabViewShell() {
  return `
    <div data-view-chrome></div>
    ${tabIds.map((tabId) => `<div class="tab-view" data-view-tab="${tabId}"></div>`).join("")}
  `;
}

function updateTabPanelContent(view, state) {
  const data = state.data;

  view.querySelector('[data-view-tab="home"]').innerHTML = renderHome(data, state.homeView);
  view.querySelector('[data-view-tab="plan"]').innerHTML = renderPlan(
    data,
    state.planView,
    state.templateDraft,
    state.exerciseDraft,
  );
  view.querySelector('[data-view-tab="journal"]').innerHTML = renderJournal(data);
}

function updateHomePanelContent(view, state) {
  view.querySelector('[data-view-tab="home"]').innerHTML = renderHome(state.data, state.homeView);
}

function updatePlanPanelContent(view, state) {
  view.querySelector('[data-view-tab="plan"]').innerHTML = renderPlan(
    state.data,
    state.planView,
    state.templateDraft,
    state.exerciseDraft,
  );
}

function updateTabPanelVisibility(view, activeTab) {
  for (const tabId of tabIds) {
    const panel = view.querySelector(`[data-view-tab="${tabId}"]`);

    if (panel) {
      panel.hidden = tabId !== activeTab;
    }
  }
}

function renderNav(activeTab) {
  return tabs
    .map(
      (tab) => `
        <button
          class="nav-button ${tab.id === activeTab ? "is-active" : ""}"
          type="button"
          data-tab="${tab.id}"
          aria-label="${tab.label}"
          title="${tab.label}"
          aria-current="${tab.id === activeTab ? "page" : "false"}"
        >
          ${icon(tab.iconName)}
        </button>
      `,
    )
    .join("");
}

export function render(state) {
  const view = document.querySelector("#view");
  const bottomNav = document.querySelector("#bottomNav");

  if (state.isLoading || state.error) {
    mountedViewMode = state.isLoading ? "loading" : "error";
    renderedDataRef = null;
    renderedHomeViewKey = null;
    renderedPlanViewKey = null;
    view.innerHTML = `${renderInstallButton(state)}${renderNotice(state.notice)}${renderTemplateSelectorSheet(state)}${renderView(state)}`;
    bottomNav.innerHTML = renderNav(state.activeTab);
    return;
  }

  if (mountedViewMode !== "tabs") {
    mountedViewMode = "tabs";
    renderedDataRef = null;
    renderedHomeViewKey = null;
    renderedPlanViewKey = null;
    view.innerHTML = renderTabViewShell();
  }

  view.querySelector("[data-view-chrome]").innerHTML = `${renderInstallButton(state)}${renderNotice(state.notice)}${renderTemplateSelectorSheet(state)}`;

  const homeViewKey = getHomeViewKey(state.homeView);
  const planViewKey = getPlanViewKey(state.planView, state.templateDraft, state.exerciseDraft);

  if (renderedDataRef !== state.data) {
    updateTabPanelContent(view, state);
    renderedDataRef = state.data;
    renderedHomeViewKey = homeViewKey;
    renderedPlanViewKey = planViewKey;
  } else {
    if (renderedHomeViewKey !== homeViewKey) {
      updateHomePanelContent(view, state);
      renderedHomeViewKey = homeViewKey;
    }

    if (renderedPlanViewKey !== planViewKey) {
      updatePlanPanelContent(view, state);
      renderedPlanViewKey = planViewKey;
    }
  }

  updateTabPanelVisibility(view, state.activeTab);
  bottomNav.innerHTML = renderNav(state.activeTab);
}
