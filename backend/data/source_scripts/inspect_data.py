
import pandas as pd
import os

folder = "dataset"

for file in os.listdir(folder):

    if file.endswith(".csv"):

        path = os.path.join(folder, file)

        df = pd.read_csv(path)

        print("\n==============================")
        print("FILE:", file)
        print("Shape:", df.shape)

        print("\nColumns:")
        print(df.columns.tolist())

        print("\nMissing values:")
        print(df.isnull().sum())

        print("\nFirst 5 rows:")
        print(df.head())
