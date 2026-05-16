# scripts/01_load_data.py
# Завантаження датасету Spotify з CSV у колекцію tracks_raw в MongoDB
# Запуск: python scripts/01_load_data.py

import os
import pandas as pd
from pymongo import MongoClient
from tqdm import tqdm
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.environ["MONGO_URI"]
DB_NAME = "spotify"
CSV_PATH = "dataset.csv"     # шлях до завантаженого файлу з Kaggle
BATCH_SIZE = 1000

client = MongoClient(MONGO_URI)
db = client[DB_NAME]

# Видаляємо колекцію якщо існує — для ідемпотентного повторного запуску
db["tracks_raw"].drop()
print("Стару колекцію tracks_raw видалено (якщо існувала).")

df = pd.read_csv(CSV_PATH)
print(f"Завантажуємо {len(df)} треків...")

# Приводимо типи
df["explicit"] = df["explicit"].astype(bool)

# Цілі числа
int_cols = ["popularity", "duration_ms", "key", "mode", "time_signature"]
for col in int_cols:
    df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).astype(int)

# Числа з плаваючою точкою
float_cols = [
    "danceability", "energy", "loudness", "speechiness",
    "acousticness", "instrumentalness", "liveness",
    "valence", "tempo"
]
for col in float_cols:
    df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0).astype(float)

# Прибираємо записи, в яких немає виконавця або назви треку
query = df["artists"].isna() | df["track_name"].isna()
records = df[~query].to_dict("records")

print(f"Після очищення залишилось {len(records)} треків.")

# Завантажуємо батчами — вставка 114k документів однією операцією може впасти по пам'яті
for i in tqdm(range(0, len(records), BATCH_SIZE), desc="Завантаження батчів"):
    db["tracks_raw"].insert_many(records[i : i + BATCH_SIZE])

print(f"\nЗавантажено документів: {db['tracks_raw'].count_documents({})}")
print("\nПриклад документа:")
import pprint
pprint.pprint(db["tracks_raw"].find_one())

client.close()
