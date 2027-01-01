"""Validate the Open-Meteo export and build the dashboard's daily dataset."""

import argparse
import csv
import hashlib
import json
import math
from datetime import date, datetime, time, timedelta
from pathlib import Path
from statistics import fmean


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "open-meteo-7.28S112.79E10m.csv"
OUTPUT = ROOT / "data" / "processed"
DASHBOARD_DATA = ROOT / "public" / "data" / "weather.json"
START, END = date(2021, 1, 1), date(2025, 12, 31)
RAIN_THRESHOLD = 1.0
SOURCE_URL = "https://open-meteo.com/en/docs/historical-weather-api"
METADATA_HEADER = ("latitude", "longitude", "elevation", "utc_offset_seconds", "timezone", "timezone_abbreviation")
HOURLY_FIELDS = {"temperature_2m (°C)": "temperature_c", "rain (mm)": "rain_mm"}
DAILY_FIELDS = {
    "precipitation_sum (mm)": "precipitation_mm",
    "precipitation_hours (h)": "precipitation_hours",
    "wind_speed_10m_max (km/h)": "wind_max_kmh",
    "temperature_2m_mean (°C)": "temperature_mean_c",
    "temperature_2m_max (°C)": "temperature_max_c",
    "temperature_2m_min (°C)": "temperature_min_c",
    "weather_code (wmo code)": "weather_code",
}
WMO_CODES = {0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99}


def read_export(path):
    blocks = []
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as source:
        for columns in csv.reader(source):
            if any(value.strip() for value in columns):
                rows.append(columns)
            elif rows:
                blocks.append(rows)
                rows = []
    if rows:
        blocks.append(rows)
    if len(blocks) != 3:
        raise ValueError(f"Expected metadata, hourly and daily blocks, found {len(blocks)}")
    return blocks


def parse_metadata(block):
    if len(block) != 2 or tuple(block[0]) != METADATA_HEADER or len(block[1]) != len(METADATA_HEADER):
        raise ValueError("Unexpected metadata format")
    metadata = dict(zip(METADATA_HEADER, block[1], strict=True))
    for name in ("latitude", "longitude", "elevation"):
        metadata[name] = float(metadata[name])
    if not all(math.isfinite(metadata[name]) for name in ("latitude", "longitude", "elevation")):
        raise ValueError("Non-finite location metadata")
    metadata["utc_offset_seconds"] = int(metadata["utc_offset_seconds"])
    if metadata["timezone"] != "Asia/Jakarta" or metadata["utc_offset_seconds"] != 25200:
        raise ValueError("Expected Jakarta local time (UTC+7)")
    return metadata


def parse_block(block, mapping, expected_times, name):
    header, *rows = block
    if header != ["time", *mapping]:
        raise ValueError(f"Unexpected {name} header: {header}")
    if len(rows) != len(expected_times):
        raise ValueError(f"{name}: expected {len(expected_times)} records, found {len(rows)}")
    clean = []
    for columns, expected in zip(rows, expected_times, strict=True):
        if len(columns) != len(header) or columns[0] != expected:
            raise ValueError(f"{name}: expected a complete row at {expected}, found {columns}")
        try:
            values = [float(value) for value in columns[1:]]
        except ValueError as error:
            raise ValueError(f"{name}: missing or invalid number at {expected}") from error
        if not all(map(math.isfinite, values)):
            raise ValueError(f"{name}: non-finite number at {expected}")
        clean.append(dict(zip(["time", *mapping.values()], [expected, *values], strict=True)))
    return clean


def write_csv(path, rows):
    with path.open("w", encoding="utf-8", newline="") as target:
        writer = csv.DictWriter(target, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def preprocess(source, output, dashboard):
    metadata_block, hourly_block, daily_block = read_export(source)
    metadata = parse_metadata(metadata_block)
    dates = [START + timedelta(days=offset) for offset in range((END - START).days + 1)]
    daily = parse_block(daily_block, DAILY_FIELDS, [day.isoformat() for day in dates], "daily")
    hours = [datetime.combine(day, time(hour)).isoformat(timespec="minutes") for day in dates for hour in range(24)]
    hourly = parse_block(hourly_block, HOURLY_FIELDS, hours, "hourly")

    precipitation_differences = []
    temperature_differences = []
    for index, row in enumerate(daily):
        day = row["time"]
        if not row["temperature_min_c"] <= row["temperature_mean_c"] <= row["temperature_max_c"]:
            raise ValueError(f"Inconsistent daily temperature at {day}")
        if row["precipitation_mm"] < 0 or row["wind_max_kmh"] < 0 or not 0 <= row["precipitation_hours"] <= 24:
            raise ValueError(f"Invalid daily weather measurement at {day}")
        if row["weather_code"] not in WMO_CODES:
            raise ValueError(f"Unexpected WMO code at {day}")
        row["weather_code"] = int(row["weather_code"])
        row["rainy_day"] = int(row["precipitation_mm"] >= RAIN_THRESHOLD)
        day_hours = hourly[index * 24 : (index + 1) * 24]
        if any(hour["rain_mm"] < 0 for hour in day_hours):
            raise ValueError(f"Negative hourly rain at {day}")
        precipitation_differences.append(abs(math.fsum(hour["rain_mm"] for hour in day_hours) - row["precipitation_mm"]))
        temperature_differences.append(abs(fmean(hour["temperature_c"] for hour in day_hours) - row["temperature_mean_c"]))

    quality = {
        "daily_rows": len(daily),
        "hourly_rows": len(hourly),
        "removed_rows": 0,
        "checks": {
            "complete_expected_timestamps": True,
            "duplicate_timestamps": 0,
            "missing_measurements": 0,
            "invalid_measurements": 0,
        },
        "comparison_daily_vs_hourly": {
            "max_abs_temperature_mean_difference_c": round(max(temperature_differences), 4),
            "max_abs_precipitation_minus_rain_difference_mm": round(max(precipitation_differences), 4),
            "days_with_precipitation_minus_rain_difference_over_0_01_mm": sum(value > 0.010000001 for value in precipitation_differences),
        },
    }
    provenance = {
        "provider": "Open-Meteo",
        "url": SOURCE_URL,
        "license": "CC BY 4.0",
        "file": source.name,
        "sha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "model": None,
        "model_status": "CSV tidak menyertakan model atau parameter permintaan asli.",
        "location": metadata,
        "period": {"start": START.isoformat(), "end": END.isoformat()},
        "rainy_day_threshold_mm": RAIN_THRESHOLD,
    }

    output.mkdir(parents=True, exist_ok=True)
    write_csv(output / "daily.csv", daily)
    write_csv(output / "hourly.csv", hourly)
    write_json(output / "quality.json", {"source": provenance, **quality})
    dashboard_rows = [
        [row["time"], row["temperature_mean_c"], row["precipitation_mm"]] for row in daily
    ]
    # Keep one record per line to make the dashboard payload compact and auditable.
    dashboard.parent.mkdir(parents=True, exist_ok=True)
    with dashboard.open("w", encoding="utf-8", newline="\n") as target:
        target.write('{"source":' + json.dumps(provenance, ensure_ascii=False) + ',\n')
        target.write('"daily_columns":["date","temperature_mean_c","precipitation_mm"],\n"daily":[\n')
        target.write(",\n".join(json.dumps(row, separators=(",", ":")) for row in dashboard_rows))
        target.write("\n]}\n")
    return quality


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=SOURCE)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--dashboard", type=Path, default=DASHBOARD_DATA)
    args = parser.parse_args()
    try:
        print(json.dumps(preprocess(args.input, args.output, args.dashboard), indent=2))
    except (OSError, ValueError) as error:
        parser.exit(1, f"Preprocessing failed: {error}\n")
