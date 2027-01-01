"""Summarize the validated daily observations by month, year and calendar month."""

import csv
import json
import math
from collections import defaultdict
from statistics import correlation, fmean, median, quantiles, stdev

from preprocess import OUTPUT, write_csv, write_json


ANALYSIS = OUTPUT.parent / "analysis"


def summarize(rows, threshold):
    rain = [row["precipitation_mm"] for row in rows]
    rainy_days = sum(value >= threshold for value in rain)
    return {
        "days": len(rows),
        "temperature_mean_c": round(fmean(row["temperature_mean_c"] for row in rows), 4),
        "precipitation_total_mm": round(math.fsum(rain), 2),
        "rainy_days": rainy_days,
        "rainy_days_percent": round(100 * rainy_days / len(rows), 4),
    }


def distribution(values):
    q1, _, q3 = quantiles(values, n=4, method="inclusive")
    return {
        "min": min(values),
        "q1": round(q1, 4),
        "median": median(values),
        "mean": round(fmean(values), 4),
        "q3": round(q3, 4),
        "max": max(values),
        "sample_standard_deviation": round(stdev(values), 4),
    }


def main():
    source = json.loads((OUTPUT / "quality.json").read_text(encoding="utf-8"))["source"]
    threshold = source["rainy_day_threshold_mm"]
    with (OUTPUT / "daily.csv").open(encoding="utf-8", newline="") as handle:
        rows = [
            {key: value if key == "time" else float(value) for key, value in row.items()}
            for row in csv.DictReader(handle)
        ]
    by_month, by_year, by_calendar_month = defaultdict(list), defaultdict(list), defaultdict(list)
    for row in rows:
        day = row["time"]
        by_month[day[:7]].append(row)
        by_year[day[:4]].append(row)
        by_calendar_month[day[5:7]].append(row)

    monthly = [{"month": month, **summarize(group, threshold)} for month, group in by_month.items()]
    yearly = [{"year": year, **summarize(group, threshold)} for year, group in by_year.items()]
    calendar = []
    for month, group in sorted(by_calendar_month.items()):
        summary = summarize(group, threshold)
        years = sum(key.endswith(f"-{month}") for key in by_month)
        calendar.append({
            "calendar_month": month,
            **summary,
            "years": years,
            "mean_monthly_precipitation_mm": round(summary["precipitation_total_mm"] / years, 2),
        })

    temperatures = [row["temperature_mean_c"] for row in rows]
    rain = [row["precipitation_mm"] for row in rows]
    wettest_day = max(rows, key=lambda row: row["precipitation_mm"])
    result = {
        "period": source["period"],
        "rainy_day_threshold_mm": threshold,
        "overall": summarize(rows, threshold),
        "daily_distribution": {
            "temperature_mean_c": distribution(temperatures),
            "precipitation_mm": distribution(rain),
        },
        "daily_temperature_rain_pearson_r": round(correlation(temperatures, rain), 4),
        "days_with_any_precipitation": sum(value > 0 for value in rain),
        "wettest_day": {"time": wettest_day["time"], "precipitation_mm": wettest_day["precipitation_mm"]},
        "wettest_month": max(monthly, key=lambda row: row["precipitation_total_mm"]),
        "driest_month": min(monthly, key=lambda row: row["precipitation_total_mm"]),
        "warmest_month": max(monthly, key=lambda row: row["temperature_mean_c"]),
        "coolest_month": min(monthly, key=lambda row: row["temperature_mean_c"]),
        "wettest_year": max(yearly, key=lambda row: row["precipitation_total_mm"]),
        "driest_year": min(yearly, key=lambda row: row["precipitation_total_mm"]),
        "wettest_calendar_month": max(calendar, key=lambda row: row["mean_monthly_precipitation_mm"]),
        "driest_calendar_month": min(calendar, key=lambda row: row["mean_monthly_precipitation_mm"]),
    }
    ANALYSIS.mkdir(parents=True, exist_ok=True)
    write_csv(ANALYSIS / "monthly.csv", monthly)
    write_csv(ANALYSIS / "yearly.csv", yearly)
    write_csv(ANALYSIS / "calendar_month.csv", calendar)
    write_json(ANALYSIS / "summary.json", result)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
