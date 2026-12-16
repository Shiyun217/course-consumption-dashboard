"""Build the public, aggregate-only first-payment cohort data."""
import argparse
import csv
import json
import math
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils.datetime import from_excel

START = date(2025, 1, 1)
HONG_KONG_MACAU = {"中国香港", "中国澳门", "香港", "澳门"}


def student_id(value):
    if value is None:
        return ""
    return str(value).strip().removesuffix(".0")


def first_date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, (int, float)):
        converted = from_excel(value)
        return converted.date() if isinstance(converted, datetime) else None
    try:
        return date.fromisoformat(str(value).strip()[:10].replace("/", "-"))
    except ValueError:
        return None


def number(value):
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def month_index(value):
    return (value.year - START.year) * 12 + value.month - 1


def month_key(index):
    year, month = divmod(index, 12)
    return f"{START.year + year}-{month + 1:02d}"


def sheet_rows(sheet):
    sheet.reset_dimensions()
    rows = iter(sheet.values)
    columns = [str(value or "").strip().lower() for value in next(rows)]
    for row in rows:
        yield dict(zip(columns, row))


def read_payments(path):
    if path.suffix.lower() == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as stream:
            yield from csv.DictReader(stream)
    else:
        book = load_workbook(path, read_only=True, data_only=True)
        try:
            yield from sheet_rows(book.active)
        finally:
            book.close()


def cohort_dates(paths):
    dates = {}
    for path in paths:
        for row in read_payments(path):
            sid = student_id(row["stdt_id"])
            paid = first_date(row["first_1v1_nml_pay_date"])
            if sid and paid:
                dates[sid] = min(dates.get(sid, paid), paid)
    return dates


def historical_rows(sheet):
    rows = iter(sheet.values)
    next(rows)
    for row in rows:
        sid, paid, high, completed = row[:4]
        high = number(high)
        yield sid, paid, high if high in (0, 1) else None, number(completed), True


def settlement_rows(sheet, month):
    for row in sheet_rows(sheet):
        if not row.get("学员id"):
            continue
        if str(row["月份"])[:7] != month:
            raise ValueError(f"结算月份与参数不一致 {row['月份']} / {month}")
        minimum = number(row["当前套餐低消次数要求"]) or 12
        balance = number(row.get("月初剩余课时量", row.get("月初次卡量")))
        completed = number(row["当月完课量"])
        assessed = balance is not None and balance >= minimum
        high = int(completed >= minimum) if assessed and completed is not None else None
        yield row["学员id"], row["首付时间"], high, completed, assessed


def add_observations(rows, observed, dates, cohorts, monthly_totals):
    records = {}
    audit = Counter()
    for sid, native, high, completed, assessed in rows:
        sid = student_id(sid)
        if not sid:
            audit["no_id"] += 1
            continue
        paid = dates.get(sid)
        native_paid = first_date(native)
        if not paid:
            audit["no_payment_match"] += 1
        first = paid or native_paid
        if not first:
            audit["no_first_date"] += 1
            continue
        cohort = month_index(first)
        age = observed - cohort
        if age <= 0:
            if age < 0:
                audit["after_observed_month"] += 1
            continue
        if paid and native_paid and month_index(native_paid) != cohort:
            audit["payment_month_conflict"] += 1
        if sid in records:
            audit["duplicate"] += 1
        record = records.setdefault(sid, [cohort, None, None, None])
        if completed is not None:
            record[1] = (record[1] or 0) + completed
        if cohorts is not None and assessed and paid and cohort >= 0:
            if completed is not None:
                record[2] = (record[2] or 0) + completed
            if high is not None:
                record[3] = max(record[3] or 0, high)

    for cohort, completed, assessed_completed, high in records.values():
        age = observed - cohort
        if completed is not None:
            total = monthly_totals[min(age, 13)]
            total[0] += completed
            total[1] += 1
        if assessed_completed is not None or high is not None:
            totals = cohorts[cohort][age]
            if assessed_completed is not None:
                totals[0] += assessed_completed
                totals[1] += 1
            if high is not None:
                totals[2] += high
                totals[3] += 1
    return dict(audit)


def snapshot(path, dates, snapshot_date):
    observed = month_index(snapshot_date)
    totals = defaultdict(lambda: [0, 0, 0, 0])
    seen = set()
    for row in read_payments(path):
        sid = student_id(row["stdt_id"])
        paid = dates.get(sid)
        completed = number(row["cur_mth_class_end_num"])
        if row["area_name"] not in HONG_KONG_MACAU or paid is None or completed is None:
            continue
        if not (START <= paid <= snapshot_date):
            continue
        if sid in seen:
            raise ValueError("过程快照有重复学员")
        seen.add(sid)
        age = observed - month_index(paid)
        totals[age][0] += completed
        totals[age][1] += 1
    return {"date": snapshot_date.isoformat(), "stages": dict(sorted(totals.items()))}


def first_order_sizes(path, dates, snapshot_date):
    sizes = Counter()
    for row in read_payments(path):
        paid = dates.get(student_id(row["stdt_id"]))
        if row["area_name"] in HONG_KONG_MACAU and paid and START <= paid <= snapshot_date:
            sizes[paid.isoformat()[:7]] += 1
    return dict(sorted(sizes.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--history", type=Path, required=True)
    parser.add_argument("--payments", type=Path, nargs="+", required=True)
    parser.add_argument("--snapshot", type=Path, required=True)
    parser.add_argument("--snapshot-date", type=date.fromisoformat, required=True)
    parser.add_argument("--settlement", action="append", nargs=2, metavar=("YYYY-MM", "XLSX"), required=True)
    parser.add_argument("--monthly-source", action="append", nargs=3, metavar=("YYYY-MM", "XLSX", "SHEET"), default=[])
    args = parser.parse_args()

    dates = cohort_dates([*args.payments, args.snapshot])
    cohorts = defaultdict(lambda: defaultdict(lambda: [0, 0, 0, 0]))
    monthly = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    audit = {}
    book = load_workbook(args.history, read_only=True, data_only=True)
    try:
        for sheet in book:
            month = datetime.strptime(sheet.title, "%y%m").date()
            index = month_index(month)
            key = month_key(index)
            audit[key] = add_observations(historical_rows(sheet), index, dates, cohorts, monthly[key])
    finally:
        book.close()

    for month, path in sorted(args.settlement):
        if month in audit:
            raise ValueError(f"同一月份提供了多个来源 {month}")
        index = month_index(date.fromisoformat(f"{month}-01"))
        book = load_workbook(path, read_only=True, data_only=True)
        try:
            audit[month] = add_observations(settlement_rows(book.active, month), index, dates, cohorts, monthly[month])
        finally:
            book.close()

    monthly_source_audit = {}
    for month, path, sheet in args.monthly_source:
        if month not in audit or month in monthly_source_audit:
            raise ValueError(f"月度替换来源缺少对应月份或重复 {month}")
        index = month_index(date.fromisoformat(f"{month}-01"))
        book = load_workbook(path, read_only=True, data_only=True)
        try:
            monthly[month].clear()
            monthly_source_audit[month] = add_observations(
                settlement_rows(book[sheet], month), index, dates, None, monthly[month]
            )
        finally:
            book.close()

    through = max(audit)
    if sorted(audit) != [month_key(i) for i in range(len(audit))]:
        raise ValueError("月度数据有缺口")
    data = {
        "through": through,
        "monthlyCourseVolume": {month: dict(sorted(stages.items())) for month, stages in sorted(monthly.items())},
        "cohorts": {month_key(i): dict(sorted(cohorts[i].items())) for i in range(len(audit))},
        "snapshot": snapshot(args.snapshot, dates, args.snapshot_date),
        "firstOrderSizes": first_order_sizes(args.snapshot, dates, args.snapshot_date),
    }
    output = Path(__file__).with_name("course-lifecycle-data.js")
    output.write_text(
        "window.COURSE_LIFECYCLE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(json.dumps({"through": through, "payment_ids": len(dates), "monthly_audit": audit, "monthly_source_audit": monthly_source_audit}, ensure_ascii=False))


if __name__ == "__main__":
    main()
