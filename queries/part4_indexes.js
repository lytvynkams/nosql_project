// queries/part4_indexes.js
// Аналіз запитів та індексація
// Запуск: mongosh "YOUR_MONGO_URI" --file queries/part4_indexes.js

const db = db.getSiblingDB("spotify");

// ─────────────────────────────────────────────────────────────
// Завдання 1: Аналіз запиту та індексація
// Запит: track_genre = "pop", danceability >= 0.7, sort by popularity desc
// ─────────────────────────────────────────────────────────────
print("=== Завдання 1: Аналіз запиту ===");

// КРОК 1: explain() БЕЗ індексу
print("\n--- explain() ДО створення індексу ---");
const explainBefore = db.tracks.find(
  {
    track_genre: "pop",
    "audio_features.danceability": { $gte: 0.7 }
  }
).sort({ popularity: -1 }).explain("executionStats");

print("Стадія виконання:", explainBefore.executionStats.executionStages.stage);
print("Документів проскановано:", explainBefore.executionStats.totalDocsExamined);
print("Документів повернуто:", explainBefore.executionStats.nReturned);
print("Час виконання (мс):", explainBefore.executionStats.executionTimeMillis);
print("Тип плану:", explainBefore.queryPlanner.winningPlan.stage);
// Повний план (для README)
// printjson(explainBefore.queryPlanner.winningPlan);

// КРОК 2: Створюємо складений індекс
// Порядок полів: точний збіг → діапазон → сортування
print("\n--- Створення індексу: { track_genre, audio_features.danceability, popularity } ---");
db.tracks.createIndex(
  {
    track_genre: 1,
    "audio_features.danceability": 1,
    popularity: -1
  },
  { name: "idx_genre_danceability_popularity" }
);
print("Індекс створено.");

// КРОК 3: explain() ПІСЛЯ індексу
print("\n--- explain() ПІСЛЯ створення індексу ---");
const explainAfter = db.tracks.find(
  {
    track_genre: "pop",
    "audio_features.danceability": { $gte: 0.7 }
  }
).sort({ popularity: -1 }).explain("executionStats");

print("Стадія виконання:", explainAfter.executionStats.executionStages.stage);
print("Документів проскановано:", explainAfter.executionStats.totalDocsExamined);
print("Документів повернуто:", explainAfter.executionStats.nReturned);
print("Час виконання (мс):", explainAfter.executionStats.executionTimeMillis);
print("Тип плану:", explainAfter.queryPlanner.winningPlan.stage);
print("Назва індексу, що використовується:");
// Знаходимо стадію IXSCAN у плані
const winningPlan = explainAfter.queryPlanner.winningPlan;
if (winningPlan.inputStage) {
  print(winningPlan.inputStage.indexName || winningPlan.inputStage.stage);
}
// Повний план після (для README)
// printjson(explainAfter.queryPlanner.winningPlan);

print("\nПорівняння до/після:");
print(`  Docs examined ДО:  ${explainBefore.executionStats.totalDocsExamined}`);
print(`  Docs examined ПІСЛЯ: ${explainAfter.executionStats.totalDocsExamined}`);
print(`  Час ДО (мс):  ${explainBefore.executionStats.executionTimeMillis}`);
print(`  Час ПІСЛЯ (мс): ${explainAfter.executionStats.executionTimeMillis}`);


// ─────────────────────────────────────────────────────────────
// Завдання 2: Складений індекс для пошуку музики до роботи
// Поля: instrumentalness, speechiness, explicit
// ─────────────────────────────────────────────────────────────
print("\n\n=== Завдання 2: Індекс для полів instrumentalness, speechiness, explicit ===");

// explain() ДО індексу
print("\n--- explain() ДО створення індексу ---");
const workQueryBefore = db.tracks.find({
  "audio_features.instrumentalness": { $gt: 0.5 },
  "audio_features.speechiness": { $lt: 0.1 },
  explicit: false
}).explain("executionStats");

print("Тип плану ДО:", workQueryBefore.queryPlanner.winningPlan.stage);
print("Документів проскановано ДО:", workQueryBefore.executionStats.totalDocsExamined);
print("Час виконання ДО (мс):", workQueryBefore.executionStats.executionTimeMillis);

// Створюємо складений індекс
print("\n--- Створення складеного індексу ---");
db.tracks.createIndex(
  {
    "audio_features.instrumentalness": 1,
    "audio_features.speechiness": 1,
    explicit: 1
  },
  { name: "idx_work_music" }
);
print("Індекс idx_work_music створено.");

// explain() ПІСЛЯ індексу
print("\n--- explain() ПІСЛЯ створення індексу ---");
const workQueryAfter = db.tracks.find({
  "audio_features.instrumentalness": { $gt: 0.5 },
  "audio_features.speechiness": { $lt: 0.1 },
  explicit: false
}).explain("executionStats");

print("Тип плану ПІСЛЯ:", workQueryAfter.queryPlanner.winningPlan.stage);
print("Документів проскановано ПІСЛЯ:", workQueryAfter.executionStats.totalDocsExamined);
print("Час виконання ПІСЛЯ (мс):", workQueryAfter.executionStats.executionTimeMillis);

// Перевіряємо, що індекс використовується (IXSCAN)
const afterPlan = workQueryAfter.queryPlanner.winningPlan;
const indexUsed = afterPlan.inputStage
  ? afterPlan.inputStage.indexName
  : (afterPlan.stage === "IXSCAN" ? afterPlan.indexName : "невизначено");
print("Використаний індекс:", indexUsed);

print("\nПорівняння до/після:");
print(`  Docs examined ДО:  ${workQueryBefore.executionStats.totalDocsExamined}`);
print(`  Docs examined ПІСЛЯ: ${workQueryAfter.executionStats.totalDocsExamined}`);


// ─────────────────────────────────────────────────────────────
// Завдання 3: Перевірка covered query
// Запит: { track_genre: "pop", popularity: { $gte: 70 } }
// Індекс з завдання 1: { track_genre, audio_features.danceability, popularity }
// ─────────────────────────────────────────────────────────────
print("\n\n=== Завдання 3: Covered query — аналіз ===");

// Запит БЕЗ проєкції (повертає всі поля → не є covered)
print("\n--- Запит без проєкції (не covered) ---");
const coveredTest1 = db.tracks.find(
  {
    track_genre: "pop",
    popularity: { $gte: 70 }
  }
).explain("executionStats");

const stage1 = coveredTest1.queryPlanner.winningPlan;
print("Стадія:", stage1.stage);
// Якщо є FETCH — документи підтягуються з диску → не covered
print("Наявність FETCH:", JSON.stringify(stage1).includes("FETCH") ? "ТАК (не covered)" : "НІ");

// Запит З проєкцією тільки полів індексу (спроба covered)
print("\n--- Запит з проєкцією полів індексу ---");
const coveredTest2 = db.tracks.find(
  {
    track_genre: "pop",
    popularity: { $gte: 70 }
  },
  {
    _id: 0,
    track_genre: 1,
    "audio_features.danceability": 1,
    popularity: 1
  }
).explain("executionStats");

const stage2 = coveredTest2.queryPlanner.winningPlan;
print("Стадія:", stage2.stage);
print("Наявність FETCH:", JSON.stringify(stage2).includes("FETCH") ? "ТАК (не covered)" : "НІ (covered!)");

print("\nВисновок про covered query збережено в README.md");

// Список усіх індексів колекції
print("\n\n=== Всі індекси колекції tracks ===");
printjson(db.tracks.getIndexes());
