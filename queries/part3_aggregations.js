// queries/part3_aggregations.js
// Аналітичні пайплайни
// Запуск: mongosh "YOUR_MONGO_URI" --file queries/part3_aggregations.js

const db = db.getSiblingDB("spotify");

// ─────────────────────────────────────────────────────────────
// Завдання 1: Топ-10 виконавців за середньою популярністю
// Умова: мінімум 5 треків
// ─────────────────────────────────────────────────────────────
print("=== Завдання 1: Топ-10 виконавців за середньою популярністю ===");

const top10Artists = db.tracks.aggregate([
  // Розгортаємо масив artists
  { $unwind: "$artists" },

  // Групуємо по виконавцю
  {
    $group: {
      _id: "$artists",
      track_count: { $sum: 1 },
      avg_popularity: { $avg: "$popularity" }
    }
  },

  // Фільтруємо: мінімум 5 треків
  {
    $match: {
      track_count: { $gte: 5 }
    }
  },

  // Округлюємо
  {
    $addFields: {
      avg_popularity: { $round: ["$avg_popularity", 1] }
    }
  },

  // Сортуємо за спаданням
  { $sort: { avg_popularity: -1 } },

  // Топ-10
  { $limit: 10 },

  // Форматуємо вивід
  {
    $project: {
      _id: 0,
      artist: "$_id",
      track_count: 1,
      avg_popularity: 1
    }
  }
]).toArray();

print(`Результат (топ-10):`);
printjson(top10Artists);


// ─────────────────────────────────────────────────────────────
// Завдання 2: Розподіл треків за настроєм
// happy: valence >= 0.5 AND energy >= 0.5
// angry: valence < 0.5  AND energy >= 0.5
// calm:  valence >= 0.5 AND energy < 0.5
// sad:   valence < 0.5  AND energy < 0.5
// ─────────────────────────────────────────────────────────────
print("\n=== Завдання 2: Розподіл треків за настроєм ===");

const moodDistribution = db.tracks.aggregate([
  // Визначаємо настрій для кожного треку
  {
    $addFields: {
      mood: {
        $switch: {
          branches: [
            {
              // happy: високий valence + висока energy
              case: {
                $and: [
                  { $gte: ["$audio_features.valence", 0.5] },
                  { $gte: ["$audio_features.energy", 0.5] }
                ]
              },
              then: "happy"
            },
            {
              // angry: низький valence + висока energy
              case: {
                $and: [
                  { $lt: ["$audio_features.valence", 0.5] },
                  { $gte: ["$audio_features.energy", 0.5] }
                ]
              },
              then: "angry"
            },
            {
              // calm: високий valence + низька energy
              case: {
                $and: [
                  { $gte: ["$audio_features.valence", 0.5] },
                  { $lt: ["$audio_features.energy", 0.5] }
                ]
              },
              then: "calm"
            }
          ],
          // sad: низький valence + низька energy
          default: "sad"
        }
      }
    }
  },

  // Групуємо по настрою
  {
    $group: {
      _id: "$mood",
      track_count: { $sum: 1 }
    }
  },

  // Сортуємо за кількістю треків за спаданням
  { $sort: { track_count: -1 } },

  // Форматуємо вивід
  {
    $project: {
      _id: 0,
      mood: "$_id",
      track_count: 1
    }
  }
]).toArray();

print("Розподіл за настроєм:");
printjson(moodDistribution);


// ─────────────────────────────────────────────────────────────
// Завдання 3: Найбільш «танцювальний» жанр
// Умова: мінімум 100 треків у жанрі
// Вивід: avg_danceability, avg_energy, avg_valence, track_count
// ─────────────────────────────────────────────────────────────
print("\n=== Завдання 3: Найбільш танцювальний жанр ===");

const dancingGenres = db.tracks.aggregate([
  // Групуємо по жанру
  {
    $group: {
      _id: "$track_genre",
      avg_danceability: { $avg: "$audio_features.danceability" },
      avg_energy: { $avg: "$audio_features.energy" },
      avg_valence: { $avg: "$audio_features.valence" },
      track_count: { $sum: 1 }
    }
  },

  // Фільтруємо жанри з менш ніж 100 треками
  {
    $match: {
      track_count: { $gte: 100 }
    }
  },

  // Округлюємо значення до 3 знаків
  {
    $addFields: {
      avg_danceability: { $round: ["$avg_danceability", 3] },
      avg_energy: { $round: ["$avg_energy", 3] },
      avg_valence: { $round: ["$avg_valence", 3] }
    }
  },

  // Сортуємо за танцювальністю за спаданням
  { $sort: { avg_danceability: -1 } },

  // Форматуємо вивід
  {
    $project: {
      _id: 0,
      genre: "$_id",
      avg_danceability: 1,
      avg_energy: 1,
      avg_valence: 1,
      track_count: 1
    }
  }
]).toArray();

print(`Жанрів із 100+ треками: ${dancingGenres.length}`);
print("\nТоп-10 найтанцювальніших жанрів:");
printjson(dancingGenres.slice(0, 10));
print(`\nНайтанцювальніший жанр: ${dancingGenres[0].genre} (avg_danceability = ${dancingGenres[0].avg_danceability})`);
