// queries/part2_queries.js
// Запити до колекції tracks
// Запуск: mongosh "YOUR_MONGO_URI" --file queries/part2_queries.js

const db = db.getSiblingDB("spotify");

// ─────────────────────────────────────────────────────────────
// Завдання 1: Треки для вечірки
// Умови: danceability > 0.7, energy > 0.7, тривалість 3–5 хв
// ─────────────────────────────────────────────────────────────
print("=== Завдання 1: Треки для вечірки ===");

const partyTracks = db.tracks.find(
  {
    "audio_features.danceability": { $gte: 0.7 },
    "audio_features.energy": { $gte: 0.7 },
    duration_ms: { $gte: 180000, $lte: 300000 }
  },
  {
    _id: 0,
    track_name: 1,
    artists: 1,
    "audio_features.danceability": 1,
    "audio_features.energy": 1,
    duration_ms: 1,
    popularity: 1
  }
).limit(20).toArray();

print(`Знайдено треків для вечірки (показуємо перші 20): ${partyTracks.length}`);
printjson(partyTracks);

// Загальна кількість
const partyCount = db.tracks.countDocuments({
  "audio_features.danceability": { $gte: 0.7 },
  "audio_features.energy": { $gte: 0.7 },
  duration_ms: { $gte: 180000, $lte: 300000 }
});
print(`Загальна кількість треків для вечірки: ${partyCount}`);


// ─────────────────────────────────────────────────────────────
// Завдання 2: Виконавці, у яких усі треки популярні
// Умови: мінімум 3 треки, мінімальна popularity >= 60
// Топ-20 артистів
// ─────────────────────────────────────────────────────────────
print("\n=== Завдання 2: Топ-20 артистів із постійно популярними треками ===");

const popularArtists = db.tracks.aggregate([
  // Розгортаємо масив artists — один документ на кожного артиста
  { $unwind: "$artists" },

  // Групуємо по артисту
  {
    $group: {
      _id: "$artists",
      track_count: { $sum: 1 },
      min_popularity: { $min: "$popularity" },
      avg_popularity: { $avg: "$popularity" }
    }
  },

  // Фільтруємо: мінімум 3 треки та мінімальна popularity >= 60
  {
    $match: {
      track_count: { $gte: 3 },
      min_popularity: { $gte: 60 }
    }
  },

  // Округлюємо avg_popularity до 1 знака
  {
    $addFields: {
      avg_popularity: { $round: ["$avg_popularity", 1] }
    }
  },

  // Сортуємо за середньою популярністю за спаданням
  { $sort: { avg_popularity: -1 } },

  // Топ-20
  { $limit: 20 },

  // Перейменовуємо _id → artist
  {
    $project: {
      _id: 0,
      artist: "$_id",
      track_count: 1,
      min_popularity: 1,
      avg_popularity: 1
    }
  }
]).toArray();

print(`Знайдено артистів: ${popularArtists.length}`);
printjson(popularArtists);


// ─────────────────────────────────────────────────────────────
// Завдання 3: Нетипові треки (аномально високий темп для жанру)
// Алгоритм: tempo > mean_genre + 2 * stdDev_genre
// ─────────────────────────────────────────────────────────────
print("\n=== Завдання 3: Нетипові треки з аномальним темпом ===");

const outlierTracks = db.tracks.aggregate([
  // Крок 1: Розрахунок середнього та стандартного відхилення по кожному жанру
  {
    $group: {
      _id: "$track_genre",
      avg_tempo: { $avg: "$audio_features.tempo" },
      std_tempo: { $stdDevPop: "$audio_features.tempo" },
      // Зберігаємо всі треки жанру для подальшої фільтрації
      tracks: {
        $push: {
          _id: "$$ROOT._id",
          track_name: "$track_name",
          popularity: "$popularity",
          artists: "$artists",
          audio_features: { tempo: "$audio_features.tempo" }
        }
      }
    }
  },

  // Крок 2: Обчислюємо поріг для аномалій
  {
    $addFields: {
      outlier_threshold: {
        $add: [
          "$avg_tempo",
          { $multiply: ["$std_tempo", 2] }
        ]
      }
    }
  },

  // Крок 3: Фільтруємо треки, що перевищують поріг
  {
    $addFields: {
      outlier_tracks: {
        $filter: {
          input: "$tracks",
          as: "track",
          cond: {
            $gt: ["$$track.audio_features.tempo", "$outlier_threshold"]
          }
        }
      }
    }
  },

  // Крок 4: Залишаємо лише жанри, де є аномалії
  {
    $match: {
      "outlier_tracks.0": { $exists: true }
    }
  },

  // Крок 5: Формуємо фінальний вивід
  {
    $project: {
      _id: 0,
      genre: "$_id",
      avg_tempo: { $round: ["$avg_tempo", 1] },
      outlier_threshold: { $round: ["$outlier_threshold", 1] },
      outlier_tracks: 1
    }
  },

  // Сортуємо за жанром
  { $sort: { genre: 1 } }
]).toArray();

print(`Знайдено жанрів з аномальними треками: ${outlierTracks.length}`);
// Виводимо перші 5 для стислості
printjson(outlierTracks.slice(0, 5));


// ─────────────────────────────────────────────────────────────
// Завдання 4: Треки для фонової роботи
// Умови: loudness < -10, speechiness < 0.1, instrumentalness > 0.5, explicit = false
// ─────────────────────────────────────────────────────────────
print("\n=== Завдання 4: Треки для фонової роботи ===");

const workTracks = db.tracks.find(
  {
    "audio_features.loudness": { $lt: -10 },
    "audio_features.speechiness": { $lt: 0.1 },
    "audio_features.instrumentalness": { $gt: 0.5 },
    explicit: false
  },
  {
    _id: 0,
    track_name: 1,
    artists: 1,
    track_genre: 1,
    "audio_features.loudness": 1,
    "audio_features.speechiness": 1,
    "audio_features.instrumentalness": 1,
    popularity: 1
  }
).sort({ "audio_features.instrumentalness": -1 }).limit(20).toArray();

const workCount = db.tracks.countDocuments({
  "audio_features.loudness": { $lt: -10 },
  "audio_features.speechiness": { $lt: 0.1 },
  "audio_features.instrumentalness": { $gt: 0.5 },
  explicit: false
});

print(`Загальна кількість треків для роботи: ${workCount}`);
print(`Показуємо топ-20 за instrumentalness:`);
printjson(workTracks);
