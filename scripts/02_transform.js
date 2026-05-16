// scripts/02_transform.js
// Трансформація tracks_raw → tracks через Aggregation Pipeline
// Запуск: mongosh "YOUR_MONGO_URI" --file scripts/02_transform.js

const dbName = "spotify";
const db = db.getSiblingDB(dbName);

// Крок 1: Видалити стару колекцію tracks якщо існує
print("Видаляємо стару колекцію tracks (якщо існує)...");
db.tracks.drop();

// Крок 2-7: Aggregation Pipeline tracks_raw → tracks
print("Запускаємо Aggregation Pipeline...");

db.tracks_raw.aggregate([
  // Крок 2: Проєкція — залишаємо лише потрібні поля
  {
    $project: {
      _id: 0,
      track_id: 1,
      track_name: 1,
      album_name: 1,
      explicit: 1,
      popularity: 1,
      duration_ms: 1,
      track_genre: 1,
      artists_raw: "$artists",
      // Аудіохарактеристики — для подальшого вкладення
      danceability: 1,
      energy: 1,
      loudness: 1,
      speechiness: 1,
      acousticness: 1,
      instrumentalness: 1,
      liveness: 1,
      valence: 1,
      tempo: 1,
      key: 1,
      mode: 1,
      time_signature: 1
    }
  },

  // Крок 3: Перетворення рядка артистів на масив
  // Вхідний рядок виглядає як: "['Artist1', 'Artist2']"
  // Спочатку прибираємо дужки та лапки, потім ділимо по ;
  {
    $addFields: {
      // Розбиваємо рядок артистів: прибираємо ['  '] та ділимо по ", "
      artists: {
        $map: {
          input: {
            $split: [
              {
                $trim: {
                  input: {
                    $replaceAll: {
                      input: {
                        $replaceAll: {
                          input: {
                            $replaceAll: {
                              input: {
                                $replaceAll: {
                                  input: "$artists_raw",
                                  find: "[",
                                  replacement: ""
                                }
                              },
                              find: "]",
                              replacement: ""
                            }
                          },
                          find: "'",
                          replacement: ""
                        }
                      },
                      find: "\"",
                      replacement: ""
                    }
                  }
                }
              },
              ", "
            ]
          },
          as: "artist",
          in: { $trim: { input: "$$artist" } }
        }
      }
    }
  },

  // Крок 4: Формування audio_features, duration_sec та popularity_tier
  {
    $addFields: {
      // Вкладений об'єкт з аудіохарактеристиками
      audio_features: {
        danceability: "$danceability",
        energy: "$energy",
        loudness: "$loudness",
        speechiness: "$speechiness",
        acousticness: "$acousticness",
        instrumentalness: "$instrumentalness",
        liveness: "$liveness",
        valence: "$valence",
        tempo: "$tempo",
        key: "$key",
        mode: "$mode",
        time_signature: "$time_signature"
      },

      // Тривалість у секундах, округлена до 1 знака
      duration_sec: {
        $round: [{ $divide: ["$duration_ms", 1000] }, 1]
      },

      // Рівень популярності
      popularity_tier: {
        $switch: {
          branches: [
            {
              case: { $gte: ["$popularity", 70] },
              then: "high"
            },
            {
              case: {
                $and: [
                  { $gte: ["$popularity", 40] },
                  { $lt: ["$popularity", 70] }
                ]
              },
              then: "medium"
            }
          ],
          default: "low"
        }
      }
    }
  },

  // Крок 5: Прибираємо зайві «плоскі» поля аудіохарактеристик та artists_raw
  {
    $unset: [
      "artists_raw",
      "danceability",
      "energy",
      "loudness",
      "speechiness",
      "acousticness",
      "instrumentalness",
      "liveness",
      "valence",
      "tempo",
      "key",
      "mode",
      "time_signature"
    ]
  },

  // Крок 6: Зберігаємо результат у колекцію tracks
  {
    $out: "tracks"
  }
]);

// Крок 7: Перевірка результату
const count = db.tracks.countDocuments();
print(`\nГотово! Документів у колекції tracks: ${count}`);

print("\nПриклад документа:");
printjson(db.tracks.findOne());
