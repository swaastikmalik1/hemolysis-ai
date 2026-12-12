
import pandas as pd

# Load datasets
data = pd.read_csv("dataset/hemolysis_index_results.csv")
thresholds = pd.read_csv("dataset/redraw_thresholds.csv")

# Remove records without hemolysis index
data = data.dropna(subset=["HEMOLYSIS_INDEX"])

# Merge test-specific redraw thresholds
data = data.merge(
    thresholds,
    on="ORDERABLE",
    how="left"
)

# Check if thresholds were matched
print("Missing thresholds:", data["HI_REDRAW_THRESHOLD"].isna().sum())

# Keep rows with available thresholds
data = data.dropna(subset=["HI_REDRAW_THRESHOLD"])

# Create target label
data["HEMOLYSIS_FLAG"] = (
    data["HEMOLYSIS_INDEX"] > data["HI_REDRAW_THRESHOLD"]
).astype(int)

# Save prepared dataset
data.to_csv("dataset/prepared_data.csv", index=False)

print("\nPrepared dataset shape:", data.shape)
print("\nTarget distribution:")
print(data["HEMOLYSIS_FLAG"].value_counts())

print("\nTarget percentage:")
print(data["HEMOLYSIS_FLAG"].value_counts(normalize=True) * 100)

print("\nSaved dataset/prepared_data.csv")
